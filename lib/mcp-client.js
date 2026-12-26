import {spawn} from 'node:child_process';

export class McpStdioClient {
  constructor({command, args = [], cwd, env, timeoutMs = 60_000}) {
    this.command = command;
    this.args = args;
    this.cwd = cwd;
    this.env = env;
    this.timeoutMs = timeoutMs;
    this.child = null;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = '';
    this.stderr = '';
    this.closed = false;
  }

  async connect() {
    this.child = spawn(this.command, this.args, {
      cwd: this.cwd,
      env: this.env,
      shell: false,
      stdio: ['pipe', 'pipe', 'pipe'],
    });

    this.child.stdout.setEncoding('utf8');
    this.child.stdout.on('data', chunk => this._onStdout(chunk));
    this.child.stderr.setEncoding('utf8');
    this.child.stderr.on('data', chunk => {
      this.stderr += chunk;
      if (this.stderr.length > 16_384) {
        this.stderr = this.stderr.slice(-16_384);
      }
    });

    this.child.on('error', err => this._rejectAll(err));
    this.child.on('close', (code, signal) => {
      this.closed = true;
      const tail = this.stderr.trim().slice(-800);
      const err = new Error(
        `MCP server exited (code=${code}, signal=${signal})${tail ? `: ${tail}` : ''}`,
      );
      this._rejectAll(err);
    });

    const initResult = await this.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: {
        name: 'dsh-video-editor-mcp',
        version: '0.1.0',
      },
    });

    this.notify('notifications/initialized', {});
    return initResult;
  }

  _onStdout(chunk) {
    this.buffer += chunk;

    while (this.buffer.length > 0) {
      // Support both LSP/Content-Length framing and standard MCP newline-delimited JSON
      if (this.buffer.startsWith('Content-Length:')) {
        const headerEnd = this.buffer.indexOf('\r\n\r\n');
        if (headerEnd === -1) return;
        const header = this.buffer.slice(0, headerEnd);
        const match = /Content-Length:\s*(\d+)/i.exec(header);
        if (!match) {
          this.buffer = this.buffer.slice(headerEnd + 4);
          continue;
        }
        const byteLen = Number(match[1]);
        const bodyStart = headerEnd + 4;
        if (Buffer.byteLength(this.buffer.slice(bodyStart), 'utf8') < byteLen) return;
        const bodyBuf = Buffer.from(this.buffer.slice(bodyStart), 'utf8');
        const msgStr = bodyBuf.subarray(0, byteLen).toString('utf8');
        this.buffer = bodyBuf.subarray(byteLen).toString('utf8');
        this._handleMessage(msgStr);
        continue;
      }

      const newlineIdx = this.buffer.indexOf('\n');
      if (newlineIdx === -1) return;
      const line = this.buffer.slice(0, newlineIdx).trim();
      this.buffer = this.buffer.slice(newlineIdx + 1);
      if (!line) continue;
      this._handleMessage(line);
    }
  }

  _handleMessage(raw) {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      // Ignore non-JSON log lines emitted to stdout
      return;
    }

    if (msg && Object.prototype.hasOwnProperty.call(msg, 'id') && this.pending.has(msg.id)) {
      const entry = this.pending.get(msg.id);
      this.pending.delete(msg.id);
      clearTimeout(entry.timer);
      if (msg.error) {
        const error = new Error(msg.error.message || JSON.stringify(msg.error));
        error.code = msg.error.code;
        error.data = msg.error.data;
        entry.reject(error);
      } else {
        entry.resolve(msg.result);
      }
    }
  }

  _rejectAll(err) {
    for (const [id, entry] of this.pending.entries()) {
      this.pending.delete(id);
      clearTimeout(entry.timer);
      entry.reject(err);
    }
  }

  request(method, params = {}) {
    if (!this.child || this.closed) {
      return Promise.reject(new Error('MCP client is not connected.'));
    }
    const id = this.nextId++;
    const payload = JSON.stringify({jsonrpc: '2.0', id, method, params}) + '\n';

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`MCP request timed out after ${this.timeoutMs}ms: ${method}`));
      }, this.timeoutMs);
      timer.unref();

      this.pending.set(id, {resolve, reject, timer});
      this.child.stdin.write(payload, err => {
        if (err) {
          this.pending.delete(id);
          clearTimeout(timer);
          reject(err);
        }
      });
    });
  }

  notify(method, params = {}) {
    if (!this.child || this.closed) return;
    const payload = JSON.stringify({jsonrpc: '2.0', method, params}) + '\n';
    this.child.stdin.write(payload);
  }

  async listTools() {
    const tools = [];
    let cursor;
    for (let page = 0; page < 50; page++) {
      const params = cursor ? {cursor} : {};
      const result = await this.request('tools/list', params);
      if (Array.isArray(result?.tools)) {
        tools.push(...result.tools);
      }
      if (!result?.nextCursor) break;
      cursor = result.nextCursor;
    }
    return tools;
  }

  async callTool(name, args = {}) {
    return this.request('tools/call', {name, arguments: args});
  }

  async close() {
    if (!this.child) return;
    const child = this.child;
    this.child = null;
    this.closed = true;
    try {
      child.stdin.end();
    } catch {
      // ignore
    }
    await new Promise(resolve => {
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        resolve();
      };
      child.once('close', finish);
      child.kill('SIGTERM');
      const force = setTimeout(() => {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
        finish();
      }, 2000);
      force.unref();
    });
  }
}

export function filterTools(tools, {search = '', limit = 0} = {}) {
  const query = String(search || '').trim().toLowerCase();
  let matched = Array.isArray(tools) ? tools : [];

  if (query) {
    const tokens = query.split(/\s+/).filter(Boolean);
    matched = matched
      .map(tool => {
        const name = String(tool.name || '').toLowerCase();
        const desc = String(tool.description || '').toLowerCase();
        const haystack = `${name} ${desc}`;
        let score = 0;
        for (const token of tokens) {
          if (name === token) score += 10;
          else if (name.includes(token)) score += 5;
          else if (haystack.includes(token)) score += 2;
          else return null;
        }
        return {tool, score};
      })
      .filter(Boolean)
      .sort((a, b) => b.score - a.score || String(a.tool.name).localeCompare(String(b.tool.name)))
      .map(item => item.tool);
  }

  const max = Number(limit);
  if (Number.isInteger(max) && max > 0) {
    return matched.slice(0, max);
  }
  return matched;
}
