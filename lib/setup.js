import {existsSync} from 'node:fs';
import {mkdir} from 'node:fs/promises';
import {spawn} from 'node:child_process';
import {join} from 'node:path';
import {
  UPSTREAM_REPO,
  buildChildEnv,
  getDataDir,
  getInstallStatus,
  getUpstreamDir,
  getUpstreamEntry,
} from './paths.js';

function runCommand(command, args, {cwd, env, timeoutMs = 300_000, onLog} = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      cwd,
      env,
      shell: false,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    let stdout = '';
    let stderr = '';
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGTERM');
      setTimeout(() => child.kill('SIGKILL'), 3000).unref();
      reject(new Error(`Command timed out after ${timeoutMs}ms: ${command} ${args.join(' ')}`));
    }, timeoutMs);
    timer.unref();

    child.stdout.on('data', chunk => {
      const text = chunk.toString('utf8');
      stdout += text;
      onLog?.(text);
    });
    child.stderr.on('data', chunk => {
      const text = chunk.toString('utf8');
      stderr += text;
      onLog?.(text);
    });

    child.on('error', err => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    child.on('close', code => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) {
        resolve({stdout, stderr, code});
      } else {
        const detail = (stderr || stdout).trim().slice(-1200);
        reject(new Error(`Command failed (${code}): ${command} ${args.join(' ')}${detail ? `\n${detail}` : ''}`));
      }
    });
  });
}

export async function setupUpstream({
  dataDir,
  repoUrl = UPSTREAM_REPO,
  settings = {},
  env = process.env,
  onLog,
} = {}) {
  const rootDir = getDataDir(dataDir, env);
  const upstreamDir = getUpstreamDir(dataDir, env);
  const distEntry = getUpstreamEntry(dataDir, env);
  const childEnv = buildChildEnv(settings, env);
  const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

  await mkdir(rootDir, {recursive: true, mode: 0o700});

  const steps = [];
  if (existsSync(join(upstreamDir, '.git'))) {
    steps.push('git pull --ff-only');
    await runCommand('git', ['pull', '--ff-only'], {cwd: upstreamDir, env: childEnv, onLog});
  } else {
    steps.push('git clone --depth 1');
    await runCommand('git', ['clone', '--depth', '1', repoUrl, upstreamDir], {
      cwd: rootDir,
      env: childEnv,
      onLog,
    });
  }

  steps.push('npm install');
  await runCommand(npmCmd, ['install'], {cwd: upstreamDir, env: childEnv, onLog});

  steps.push('npm run build');
  await runCommand(npmCmd, ['run', 'build'], {cwd: upstreamDir, env: childEnv, onLog});

  if (!existsSync(distEntry)) {
    throw new Error(`Upstream build completed but entry file was not found: ${distEntry}`);
  }

  let commit = null;
  try {
    const rev = await runCommand('git', ['rev-parse', '--short', 'HEAD'], {cwd: upstreamDir, env: childEnv});
    commit = rev.stdout.trim() || null;
  } catch {
    commit = null;
  }

  const status = getInstallStatus(dataDir, settings, env);
  return {
    ...status,
    commit,
    steps,
  };
}
