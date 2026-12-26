import {mkdir, readFile, rename, rm, writeFile} from 'node:fs/promises';
import {dirname, join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {getSettingsFile} from './paths.js';

export const DEFAULT_SETTINGS = Object.freeze({
  version: 1,
  exposureMode: 'skill-bridge',
  blenderBin: '',
  blenderHost: '127.0.0.1',
  blenderPort: 9876,
  defaultDryRun: true,
});

export function normalizeSettings(input = {}, base = DEFAULT_SETTINGS) {
  const merged = {...DEFAULT_SETTINGS, ...base, ...(input && typeof input === 'object' ? input : {})};
  const exposureMode = merged.exposureMode === 'mcp-on-demand' ? 'mcp-on-demand' : 'skill-bridge';
  const blenderBin = typeof merged.blenderBin === 'string' ? merged.blenderBin.trim() : '';
  const blenderHost = typeof merged.blenderHost === 'string' && merged.blenderHost.trim()
    ? merged.blenderHost.trim()
    : DEFAULT_SETTINGS.blenderHost;
  const parsedPort = Number(merged.blenderPort);
  const blenderPort = Number.isInteger(parsedPort) && parsedPort >= 1 && parsedPort <= 65535
    ? parsedPort
    : DEFAULT_SETTINGS.blenderPort;
  const defaultDryRun = typeof merged.defaultDryRun === 'boolean'
    ? merged.defaultDryRun
    : DEFAULT_SETTINGS.defaultDryRun;

  return {
    version: 1,
    exposureMode,
    blenderBin,
    blenderHost,
    blenderPort,
    defaultDryRun,
  };
}

async function readJsonOptional(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch (error) {
    if (error?.code === 'ENOENT') return undefined;
    throw error;
  }
}

export async function writeJsonAtomic(filePath, value) {
  const dir = dirname(filePath);
  await mkdir(dir, {recursive: true, mode: 0o700});
  const temp = join(dir, `${randomUUID()}.tmp`);
  try {
    await writeFile(temp, JSON.stringify(value, null, 2) + '\n', {mode: 0o600});
    await rename(temp, filePath);
  } finally {
    await rm(temp, {force: true});
  }
}

export class PluginSettings {
  constructor(customDataDir, defaults = {}, env = process.env) {
    this.file = getSettingsFile(customDataDir, env);
    this.defaults = normalizeSettings(defaults);
    this.value = {...this.defaults};
    this.pending = Promise.resolve();
  }

  async init() {
    try {
      const saved = await readJsonOptional(this.file);
      if (saved && typeof saved === 'object') {
        this.value = normalizeSettings(saved, this.defaults);
      }
    } catch {
      this.value = {...this.defaults};
    }
    return this.value;
  }

  get() {
    return {...this.value};
  }

  async update(patch) {
    const save = this.pending.then(async () => {
      const next = normalizeSettings(patch, this.value);
      await writeJsonAtomic(this.file, next);
      this.value = next;
      return {...next};
    });
    this.pending = save.catch(() => {});
    return save;
  }
}
