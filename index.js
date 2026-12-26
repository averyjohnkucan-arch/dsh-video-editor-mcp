import {existsSync} from 'node:fs';
import Schema from '@deepseek-ai/schemastery';
import {McpStdioClient} from './lib/mcp-client.js';
import {
  BRIDGE_PATH,
  SKILL_NAME,
  buildChildEnv,
  getInstallStatus,
  getUpstreamDir,
  getUpstreamEntry,
} from './lib/paths.js';
import {PluginSettings} from './lib/settings.js';
import {setupUpstream} from './lib/setup.js';
import {SKILL_DESCRIPTION, buildSkillContent} from './lib/skill-content.js';
import {seedSkillHiddenOnce} from './lib/skill-visibility.js';

export const inject = ['skills'];

export const Config = Schema.object({
  dataDir: Schema.string().default(''),
  exposureMode: Schema.union(['skill-bridge', 'mcp-on-demand']).default('skill-bridge'),
  blenderBin: Schema.string().default(''),
  blenderHost: Schema.string().default('127.0.0.1'),
  blenderPort: Schema.number().default(9876),
  defaultDryRun: Schema.boolean().default(true),
});

export async function apply(ctx, config = {}) {
  const settings = new PluginSettings(config.dataDir, config);
  await settings.init();

  try {
    await seedSkillHiddenOnce({dataDir: config.dataDir});
  } catch {
    // Non-fatal if Skill Manager directory is unavailable or read-only.
  }

  // Zero-bloat default: register 1 keyword-dense skill, 0 tools on ctx.tools, 0 eager MCP processes.
  let disposeSkill = null;
  function mountSkill() {
    if (disposeSkill) {
      try { disposeSkill(); } catch {}
      disposeSkill = null;
    }
    disposeSkill = ctx.skills.register({
      name: SKILL_NAME,
      description: SKILL_DESCRIPTION,
      provider: 'runtime',
      source: 'runtime',
      content: buildSkillContent({
        bridgePath: BRIDGE_PATH,
        defaultDryRun: settings.get().defaultDryRun,
      }),
    });
  }
  ctx.effect(() => {
    mountSkill();
    return () => {
      if (disposeSkill) {
        try { disposeSkill(); } catch {}
        disposeSkill = null;
      }
    };
  });

  let mcpHost = null;
  let disposeMcp = null;

  function syncMcpRegistration() {
    if (disposeMcp) {
      try {
        disposeMcp();
      } catch {
        // ignore dispose errors
      }
      disposeMcp = null;
    }

    const current = settings.get();
    if (current.exposureMode !== 'mcp-on-demand' || !mcpHost?.mcpManager?.register) {
      return;
    }

    const distEntry = getUpstreamEntry(config.dataDir);
    if (!existsSync(distEntry)) {
      return;
    }

    const childEnv = buildChildEnv(current);
    disposeMcp = mcpHost.effect(() => mcpHost.mcpManager.register('video-editor', {
      transport: 'stdio',
      command: process.execPath,
      args: [distEntry],
      env: childEnv,
      toolLoading: 'on-demand',
    }));
  }

  ctx.inject(['mcpManager'], host => {
    mcpHost = host;
    host.effect(() => {
      syncMcpRegistration();
      return () => {
        if (disposeMcp) {
          try {
            disposeMcp();
          } catch {
            // ignore
          }
          disposeMcp = null;
        }
        if (mcpHost === host) mcpHost = null;
      };
    });
  });

  // Owner-only Settings API (authenticated by DSH connection carrier).
  ctx.inject(['connection'], host => {
    host.effect(() => host.connection.fetch.register({
      path: '/api/dsh-video-editor-mcp/settings',
      methods: ['GET', 'POST'],
      requestBody: 'buffered',
      async fetch(request) {
        const reply = (body, status = 200) =>
          Response.json(body, {status, headers: {'Cache-Control': 'no-store'}});

        const snapshot = () => ({
          settings: settings.get(),
          status: getInstallStatus(config.dataDir, settings.get()),
        });

        if (request.method === 'GET') {
          return reply(snapshot());
        }

        if (!request.headers.get('content-type')?.startsWith('application/json')) {
          return reply({error: 'Expected application/json.'}, 415);
        }

        let body;
        try {
          body = await request.json();
        } catch {
          return reply({error: 'Invalid JSON body.'}, 400);
        }

        const action = body?.action;
        if (!['save', 'setup', 'probe'].includes(action)) {
          return reply({error: 'Expected action to be "save", "setup", or "probe".'}, 400);
        }

        if (action === 'save') {
          const patch = body.settings ?? body;
          if (patch.exposureMode !== undefined && !['skill-bridge', 'mcp-on-demand'].includes(patch.exposureMode)) {
            return reply({error: 'Invalid exposureMode. Expected "skill-bridge" or "mcp-on-demand".'}, 400);
          }
          if (patch.blenderPort !== undefined) {
            const p = Number(patch.blenderPort);
            if (!Number.isInteger(p) || p < 1 || p > 65535) {
              return reply({error: 'Invalid blenderPort. Expected integer 1..65535.'}, 400);
            }
          }
          for (const key of ['blenderBin', 'blenderHost']) {
            if (patch[key] !== undefined && (typeof patch[key] !== 'string' || patch[key].includes('\0'))) {
              return reply({error: `Invalid ${key}.`}, 400);
            }
          }
          await settings.update(patch);
          mountSkill();
          syncMcpRegistration();
          return reply({ok: true, action: 'save', ...snapshot()});
        }

        if (action === 'setup') {
          try {
            const setupResult = await setupUpstream({
              dataDir: config.dataDir,
              settings: settings.get(),
            });
            syncMcpRegistration();
            return reply({ok: true, action: 'setup', setupResult, ...snapshot()});
          } catch (err) {
            return reply({error: err?.message || String(err), ...snapshot()}, 500);
          }
        }

        // action === 'probe'
        const current = settings.get();
        const distEntry = getUpstreamEntry(config.dataDir);
        if (!existsSync(distEntry)) {
          return reply({error: 'Upstream mcp-video-editor is not built yet. Run Auto-Install / Build first.', ...snapshot()}, 409);
        }

        const client = new McpStdioClient({
          command: process.execPath,
          args: [distEntry],
          cwd: getUpstreamDir(config.dataDir),
          env: buildChildEnv(current),
        });

        try {
          await client.connect();
          const tools = await client.listTools();
          return reply({
            ok: true,
            action: 'probe',
            toolCount: tools.length,
            tools: tools.map(tool => ({name: tool.name, description: tool.description || ''})),
            ...snapshot(),
          });
        } catch (err) {
          return reply({error: err?.message || String(err), ...snapshot()}, 500);
        } finally {
          await client.close();
        }
      },
    }));
  });
}
