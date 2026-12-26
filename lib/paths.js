import {accessSync, constants, existsSync} from 'node:fs';
import {homedir} from 'node:os';
import {delimiter, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';

export const UPSTREAM_REPO = 'https://github.com/AISEO-VirtualabDigital/mcp-video-editor.git';
export const SKILL_NAME = 'video-editor-mcp';
export const PLUGIN_DIR_NAME = 'dsh-video-editor-mcp';

export const PACKAGE_ROOT = fileURLToPath(new URL('..', import.meta.url));
export const BRIDGE_PATH = join(PACKAGE_ROOT, 'bin', 'video-editor-bridge.mjs');

export function getDshHome(env = process.env) {
  return env.DSH_HOME || join(homedir(), '.dsh');
}

export function getDshProfile(env = process.env) {
  return env.DSH_PROFILE || 'web';
}

export function getDataDir(customDir, env = process.env) {
  return customDir || join(getDshHome(env), PLUGIN_DIR_NAME);
}

export function getUpstreamDir(customDir, env = process.env) {
  return join(getDataDir(customDir, env), 'upstream');
}

export function getUpstreamEntry(customDir, env = process.env) {
  return join(getUpstreamDir(customDir, env), 'dist', 'index.js');
}

export function getSettingsFile(customDir, env = process.env) {
  return join(getDataDir(customDir, env), 'settings.json');
}

export function getStateFile(customDir, env = process.env) {
  return join(getDataDir(customDir, env), 'state.json');
}

export function getSkillManagerFile(env = process.env) {
  return join(getDshHome(env), 'dsh-skill-manager', getDshProfile(env), 'skills.json');
}

function isExecutable(filePath) {
  if (!filePath) return false;
  try {
    accessSync(filePath, process.platform === 'win32' ? constants.F_OK : constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function findInPath(binaryName, env = process.env) {
  const pathEnv = env.PATH || '';
  const exts = process.platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];
  for (const dir of pathEnv.split(delimiter).filter(Boolean)) {
    for (const ext of exts) {
      const candidate = join(dir, binaryName + ext);
      if (isExecutable(candidate)) return candidate;
    }
  }
  return null;
}

export function detectBlenderBin(configuredBin = '', env = process.env) {
  const candidates = [
    configuredBin?.trim(),
    env.MCP_VIDEO_BLENDER_BIN?.trim(),
    findInPath('blender', env),
    '/usr/bin/blender',
    '/usr/local/bin/blender',
    '/snap/bin/blender',
    '/Applications/Blender.app/Contents/MacOS/Blender',
  ].filter(Boolean);

  for (const candidate of candidates) {
    if (isExecutable(candidate)) return candidate;
  }
  return null;
}

export function detectMediaBinaries(env = process.env) {
  const dshHome = getDshHome(env);
  const profile = getDshProfile(env);
  const profileNodeModules = join(dshHome, 'profiles', profile, 'node_modules');
  const webNodeModules = join(dshHome, 'profiles', 'web', 'node_modules');
  const nmDirs = [...new Set([profileNodeModules, webNodeModules])];

  const platform = process.platform;
  const arch = process.arch;
  const exe = platform === 'win32' ? '.exe' : '';

  const ffmpegCandidates = [
    env.FFMPEG_PATH?.trim(),
    findInPath('ffmpeg', env),
    ...nmDirs.flatMap(nm => [
      join(nm, 'ffmpeg-static', `ffmpeg${exe}`),
      join(nm, '@ffmpeg-installer', `${platform}-${arch}`, `ffmpeg${exe}`),
    ]),
  ].filter(Boolean);

  const ffprobeCandidates = [
    env.FFPROBE_PATH?.trim(),
    findInPath('ffprobe', env),
    ...nmDirs.flatMap(nm => [
      join(nm, 'ffprobe-static', 'bin', platform, arch, `ffprobe${exe}`),
      join(nm, 'ffprobe-static', `ffprobe${exe}`),
      join(nm, '@ffprobe-installer', `${platform}-${arch}`, `ffprobe${exe}`),
    ]),
  ].filter(Boolean);

  const ffmpegBin = ffmpegCandidates.find(isExecutable) || null;
  const ffprobeBin = ffprobeCandidates.find(isExecutable) || null;

  return {ffmpegBin, ffprobeBin};
}

export function detectBinaries(settings = {}, env = process.env) {
  const blenderBin = detectBlenderBin(settings.blenderBin, env);
  const {ffmpegBin, ffprobeBin} = detectMediaBinaries(env);
  return {blenderBin, ffmpegBin, ffprobeBin};
}

export function buildChildEnv(settings = {}, baseEnv = process.env) {
  const env = {...baseEnv};
  const {blenderBin, ffmpegBin, ffprobeBin} = detectBinaries(settings, baseEnv);

  if (blenderBin) {
    env.MCP_VIDEO_BLENDER_BIN = blenderBin;
  }
  if (settings.blenderHost) {
    env.BLENDER_HOST = String(settings.blenderHost);
  }
  if (settings.blenderPort) {
    env.BLENDER_PORT = String(settings.blenderPort);
  }

  const extraPathDirs = [];
  if (ffmpegBin) {
    extraPathDirs.push(dirname(ffmpegBin));
    env.FFMPEG_PATH = ffmpegBin;
  }
  if (ffprobeBin) {
    extraPathDirs.push(dirname(ffprobeBin));
    env.FFPROBE_PATH = ffprobeBin;
  }

  const currentDirs = (env.PATH || '').split(delimiter).filter(Boolean);
  const prepend = [...new Set(extraPathDirs)].filter(dir => !currentDirs.includes(dir));
  if (prepend.length > 0) {
    env.PATH = [...prepend, ...currentDirs].join(delimiter);
  }

  return env;
}

export function getInstallStatus(customDir, settings = {}, env = process.env) {
  const dataDir = getDataDir(customDir, env);
  const upstreamDir = getUpstreamDir(customDir, env);
  const distEntry = getUpstreamEntry(customDir, env);
  const cloned = existsSync(join(upstreamDir, '.git'));
  const built = existsSync(distEntry);
  const binaries = detectBinaries(settings, env);
  return {
    dataDir,
    upstreamDir,
    distEntry,
    bridgePath: BRIDGE_PATH,
    cloned,
    built,
    ready: built,
    ...binaries,
  };
}
