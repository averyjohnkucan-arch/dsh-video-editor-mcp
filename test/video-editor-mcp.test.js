import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {chmod, mkdtemp, readFile, rm, stat, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';

import {McpStdioClient, filterTools} from '../lib/mcp-client.js';
import {
  BRIDGE_PATH,
  SKILL_NAME,
  buildChildEnv,
  detectBinaries,
  getInstallStatus,
  getSkillManagerFile,
  getStateFile,
  getUpstreamEntry,
} from '../lib/paths.js';
import {DEFAULT_SETTINGS, PluginSettings, normalizeSettings} from '../lib/settings.js';
import {SKILL_DESCRIPTION, buildSkillContent} from '../lib/skill-content.js';
import {seedSkillHiddenOnce} from '../lib/skill-visibility.js';

const execFileAsync = promisify(execFile);

test('normalizeSettings and PluginSettings defaults & atomic persistence', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dvem-settings-'));
  try {
    assert.equal(DEFAULT_SETTINGS.exposureMode, 'skill-bridge');
    assert.equal(DEFAULT_SETTINGS.defaultDryRun, true);
    assert.equal(DEFAULT_SETTINGS.blenderHost, '127.0.0.1');
    assert.equal(DEFAULT_SETTINGS.blenderPort, 9876);

    const normalized = normalizeSettings({
      exposureMode: 'invalid-mode',
      blenderPort: 999999,
      blenderBin: '  /usr/bin/blender  ',
      defaultDryRun: false,
    });
    assert.equal(normalized.exposureMode, 'skill-bridge');
    assert.equal(normalized.blenderPort, 9876);
    assert.equal(normalized.blenderBin, '/usr/bin/blender');
    assert.equal(normalized.defaultDryRun, false);

    const store = new PluginSettings(dir);
    await store.init();
    assert.equal(store.get().exposureMode, 'skill-bridge');

    await store.update({exposureMode: 'mcp-on-demand', blenderPort: 9900, defaultDryRun: false});
    const reloaded = new PluginSettings(dir);
    await reloaded.init();
    assert.equal(reloaded.get().exposureMode, 'mcp-on-demand');
    assert.equal(reloaded.get().blenderPort, 9900);
    assert.equal(reloaded.get().defaultDryRun, false);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

test('seedSkillHiddenOnce hides skill once with 0600/0700 perms and never re-hides', async () => {
  const fakeDshHome = await mkdtemp(join(tmpdir(), 'dvem-home-'));
  const env = {...process.env, DSH_HOME: fakeDshHome, DSH_PROFILE: 'testprofile'};
  try {
    // Pre-seed an existing hidden skill to verify merge behavior
    const skillsFile = getSkillManagerFile(env);
    const first = await seedSkillHiddenOnce({env});
    assert.equal(first.seeded, true);
    assert.equal(first.alreadySeeded, false);

    const saved = JSON.parse(await readFile(skillsFile, 'utf8'));
    assert.deepEqual(saved, {version: 1, hidden: [SKILL_NAME]});

    const fileMode = (await stat(skillsFile)).mode & 0o777;
    const dirMode = (await stat(dirname(skillsFile))).mode & 0o777;
    assert.equal(fileMode, 0o600);
    assert.equal(dirMode, 0o700);

    const state = JSON.parse(await readFile(getStateFile(undefined, env), 'utf8'));
    assert.equal(state.seededSkillHidden, true);

    // User manually un-hides the skill in Skill Manager
    await writeFile(skillsFile, JSON.stringify({version: 1, hidden: ['other-skill']}, null, 2) + '\n', {mode: 0o600});

    // Running seedSkillHiddenOnce again MUST NOT re-hide video-editor-mcp
    const second = await seedSkillHiddenOnce({env});
    assert.equal(second.seeded, false);
    assert.equal(second.alreadySeeded, true);

    const after = JSON.parse(await readFile(skillsFile, 'utf8'));
    assert.deepEqual(after, {version: 1, hidden: ['other-skill']});
  } finally {
    await rm(fakeDshHome, {recursive: true, force: true});
  }
});

test('skill description and content include BM25 keywords, exact bridge path, and dryRun safety', () => {
  for (const kw of [
    'video editor',
    'timeline',
    'CapCut',
    'OpenCut',
    'Blender VSE',
    'clips',
    'tracks',
    'captions',
    'subtitles',
    'transitions',
    'effects',
    'audio fade',
    'denoise',
    'render video',
    'Remotion',
    'FFmpeg',
    'explainer video',
    'shorts',
    'MCP video editor',
  ]) {
    assert.ok(
      SKILL_DESCRIPTION.toLowerCase().includes(kw.toLowerCase()),
      `Missing BM25 keyword in description: ${kw}`,
    );
  }

  const content = buildSkillContent({bridgePath: BRIDGE_PATH, defaultDryRun: true});
  assert.ok(content.includes(BRIDGE_PATH), 'Skill content must contain exact absolute bridge path');
  assert.ok(content.includes('"dryRun": true'), 'Skill content must emphasize dryRun: true');
  assert.ok(content.includes('list-tools --search'), 'Skill content must document list-tools --search');
  assert.ok(content.includes('describe '), 'Skill content must document describe');
  assert.ok(content.includes('call '), 'Skill content must document call');
});

test('filterTools ranks exact & partial name matches above description matches and respects limit', () => {
  const sample = [
    {name: 'render_video', description: 'Render timeline to mp4'},
    {name: 'timeline', description: 'Timeline root tool'},
    {name: 'add_timeline_clip', description: 'Insert clip onto timeline track'},
    {name: 'audio_fade', description: 'Apply audio fade in or out'},
  ];

  const timelineMatches = filterTools(sample, {search: 'timeline'});
  assert.deepEqual(
    timelineMatches.map(t => t.name),
    ['timeline', 'add_timeline_clip', 'render_video'],
  );

  const limited = filterTools(sample, {search: 'timeline', limit: 2});
  assert.equal(limited.length, 2);

  const multi = filterTools(sample, {search: 'clip track'});
  assert.deepEqual(multi.map(t => t.name), ['add_timeline_clip']);
});

test('detectBinaries and buildChildEnv wire Blender and media binaries into child env', () => {
  const detected = detectBinaries();
  const childEnv = buildChildEnv({blenderHost: '127.0.0.1', blenderPort: 9876});
  assert.equal(childEnv.BLENDER_HOST, '127.0.0.1');
  assert.equal(childEnv.BLENDER_PORT, '9876');
  if (detected.blenderBin) {
    assert.equal(childEnv.MCP_VIDEO_BLENDER_BIN, detected.blenderBin);
  }
  if (detected.ffmpegBin) {
    assert.ok(childEnv.PATH.includes(dirname(detected.ffmpegBin)));
  }
  if (detected.ffprobeBin) {
    assert.ok(childEnv.PATH.includes(dirname(detected.ffprobeBin)));
  }
});

test('McpStdioClient connects, lists tools, and calls a tool against a mock stdio server', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'dvem-mock-mcp-'));
  const mockServer = join(dir, 'mock-server.mjs');
  await writeFile(
    mockServer,
    `
import readline from 'node:readline';
const rl = readline.createInterface({input: process.stdin});
rl.on('line', line => {
  if (!line.trim()) return;
  const msg = JSON.parse(line);
  if (msg.method === 'initialize') {
    process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: msg.id, result: {protocolVersion: '2024-11-05', capabilities: {tools: {}}, serverInfo: {name: 'mock', version: '1.0.0'}}}) + '\\n');
  } else if (msg.method === 'tools/list') {
    process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: msg.id, result: {tools: [{name: 'mock_ping', description: 'Ping test', inputSchema: {type: 'object'}}]}}) + '\\n');
  } else if (msg.method === 'tools/call') {
    process.stdout.write(JSON.stringify({jsonrpc: '2.0', id: msg.id, result: {content: [{type: 'text', text: JSON.stringify({echo: msg.params.arguments})}]}}) + '\\n');
  }
});
`,
    'utf8',
  );

  const client = new McpStdioClient({
    command: process.execPath,
    args: [mockServer],
  });
  try {
    const init = await client.connect();
    assert.equal(init.serverInfo.name, 'mock');
    const tools = await client.listTools();
    assert.equal(tools.length, 1);
    assert.equal(tools[0].name, 'mock_ping');

    const res = await client.callTool('mock_ping', {dryRun: true, hello: 'world'});
    const parsed = JSON.parse(res.content[0].text);
    assert.deepEqual(parsed, {echo: {dryRun: true, hello: 'world'}});
  } finally {
    await client.close();
    await rm(dir, {recursive: true, force: true});
  }
});

test('real upstream mcp-video-editor integration: 59 tools + timeline search + dryRun create_project', async t => {
  const distEntry = getUpstreamEntry();
  if (!existsSync(distEntry)) {
    t.skip(`Upstream not built at ${distEntry}; run "node bin/video-editor-bridge.mjs setup" first.`);
    return;
  }

  const status = getInstallStatus();
  assert.equal(status.ready, true);

  // 1. list-tools confirms 59 tools
  const {stdout: listOut} = await execFileAsync(process.execPath, [BRIDGE_PATH, 'list-tools'], {
    maxBuffer: 10 * 1024 * 1024,
  });
  const listData = JSON.parse(listOut);
  assert.equal(listData.total, 59, `Expected 59 upstream tools, got ${listData.total}`);

  // 2. list-tools --search timeline
  const {stdout: searchOut} = await execFileAsync(process.execPath, [
    BRIDGE_PATH,
    'list-tools',
    '--search',
    'timeline',
  ]);
  const searchData = JSON.parse(searchOut);
  assert.ok(searchData.matched > 0, 'Expected timeline search to match at least 1 tool');

  // 3. Real dryRun create_project call
  const {stdout: callOut} = await execFileAsync(process.execPath, [
    BRIDGE_PATH,
    'call',
    'create_project',
    JSON.stringify({editor: 'opencut', name: 'smoke_test', dryRun: true}),
  ]);
  const callData = JSON.parse(callOut);
  assert.notEqual(callData.isError, true, `Expected dryRun create_project to succeed, got: ${callOut}`);
  assert.ok(Array.isArray(callData.content) && callData.content.length > 0, 'Expected content array in tool result');
});
