#!/usr/bin/env node
import {existsSync} from 'node:fs';
import {mkdir, readFile, writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {McpStdioClient, filterTools} from '../lib/mcp-client.js';
import {buildChildEnv, getInstallStatus, getUpstreamDir, getUpstreamEntry} from '../lib/paths.js';
import {PluginSettings} from '../lib/settings.js';
import {setupUpstream} from '../lib/setup.js';

function printUsage() {
  console.log(`Usage: video-editor-bridge <command> [options]

Commands:
  status                                  Show upstream install status and detected binaries
  setup                                   Clone/update and build AISEO-VirtualabDigital/mcp-video-editor
  list-tools [--search <q>] [--limit <n>] List available MCP tools (optionally filtered)
  describe <tool>                         Show full description and JSON inputSchema for a tool
  call <tool> [jsonArgs] [options]        Invoke an MCP tool
    --args-file <path>                    Read JSON arguments from a file
    --out-dir <dir>                       Save raw JSON result and any text/blob outputs to <dir>
`);
}

function parseFlags(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--search' || arg === '--limit' || arg === '--args-file' || arg === '--out-dir' || arg === '--data-dir') {
      flags[arg.slice(2)] = argv[++i];
    } else if (arg === '--help' || arg === '-h') {
      flags.help = true;
    } else {
      positionals.push(arg);
    }
  }
  return {positionals, flags};
}

async function withMcpClient(settings, dataDir, fn) {
  const distEntry = getUpstreamEntry(dataDir);
  if (!existsSync(distEntry)) {
    throw new Error(
      `Upstream mcp-video-editor is not built yet (${distEntry}). Run: node "${process.argv[1]}" setup`,
    );
  }
  const client = new McpStdioClient({
    command: process.execPath,
    args: [distEntry],
    cwd: getUpstreamDir(dataDir),
    env: buildChildEnv(settings),
  });
  try {
    await client.connect();
    return await fn(client);
  } finally {
    await client.close();
  }
}

async function main() {
  const [command, ...rest] = process.argv.slice(2);
  if (!command || command === '--help' || command === '-h') {
    printUsage();
    process.exit(0);
  }

  const {positionals, flags} = parseFlags(rest);
  if (flags.help) {
    printUsage();
    process.exit(0);
  }

  const dataDir = flags['data-dir'] || undefined;
  const store = new PluginSettings(dataDir);
  const settings = await store.init();

  if (command === 'status') {
    const status = getInstallStatus(dataDir, settings);
    console.log(JSON.stringify({...status, settings}, null, 2));
    return;
  }

  if (command === 'setup') {
    const result = await setupUpstream({
      dataDir,
      settings,
      onLog: text => process.stderr.write(text),
    });
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  if (command === 'list-tools') {
    const tools = await withMcpClient(settings, dataDir, client => client.listTools());
    const filtered = filterTools(tools, {
      search: flags.search,
      limit: flags.limit ? Number(flags.limit) : 0,
    });
    console.log(
      JSON.stringify(
        {
          total: tools.length,
          matched: filtered.length,
          tools: filtered.map(tool => ({
            name: tool.name,
            description: tool.description || '',
          })),
        },
        null,
        2,
      ),
    );
    return;
  }

  if (command === 'describe') {
    const toolName = positionals[0];
    if (!toolName) {
      throw new Error('Missing <tool> argument. Usage: describe <tool>');
    }
    const tools = await withMcpClient(settings, dataDir, client => client.listTools());
    const tool = tools.find(item => item.name === toolName);
    if (!tool) {
      const suggestions = filterTools(tools, {search: toolName, limit: 5}).map(t => t.name);
      throw new Error(
        `Tool not found: ${toolName}${suggestions.length ? `. Did you mean: ${suggestions.join(', ')}` : ''}`,
      );
    }
    console.log(JSON.stringify(tool, null, 2));
    return;
  }

  if (command === 'call') {
    const toolName = positionals[0];
    if (!toolName) {
      throw new Error('Missing <tool> argument. Usage: call <tool> [jsonArgs]');
    }

    let rawArgs = positionals[1];
    if (flags['args-file']) {
      rawArgs = await readFile(flags['args-file'], 'utf8');
    }

    let parsedArgs = {};
    if (rawArgs && rawArgs.trim()) {
      try {
        parsedArgs = JSON.parse(rawArgs);
      } catch (err) {
        throw new Error(`Invalid JSON arguments: ${err.message}`);
      }
      if (!parsedArgs || typeof parsedArgs !== 'object' || Array.isArray(parsedArgs)) {
        throw new Error('Tool arguments must be a JSON object.');
      }
    }

    const result = await withMcpClient(settings, dataDir, client => client.callTool(toolName, parsedArgs));

    if (flags['out-dir']) {
      await mkdir(flags['out-dir'], {recursive: true});
      const safeName = toolName.replace(/[^a-zA-Z0-9_-]/g, '-');
      const resultFile = join(flags['out-dir'], `${safeName}-result.json`);
      await writeFile(resultFile, JSON.stringify(result, null, 2) + '\n', 'utf8');
    }

    console.log(JSON.stringify(result, null, 2));
    if (result?.isError) {
      process.exitCode = 1;
    }
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}

main().catch(err => {
  console.error(err?.message || String(err));
  process.exit(1);
});
