import {readFile} from 'node:fs/promises';
import {SKILL_NAME, getSkillManagerFile, getStateFile} from './paths.js';
import {writeJsonAtomic} from './settings.js';

async function readJsonOptional(filePath) {
  try {
    return JSON.parse(await readFile(filePath, 'utf8'));
  } catch (error) {
    if (error?.code === 'ENOENT') return undefined;
    throw error;
  }
}

/**
 * One-time seed that adds `video-editor-mcp` to dsh-skill-manager's hidden list
 * so the skill stays discoverable via `skill_search` without cluttering the base
 * system prompt. Once `seededSkillHidden: true` is recorded in state.json, user
 * visibility choices in Skill Manager are never overwritten.
 */
export async function seedSkillHiddenOnce({
  dataDir,
  skillName = SKILL_NAME,
  env = process.env,
} = {}) {
  const stateFile = getStateFile(dataDir, env);
  const state = (await readJsonOptional(stateFile)) || {};

  if (state.seededSkillHidden === true) {
    return {seeded: false, alreadySeeded: true, skillsFile: getSkillManagerFile(env)};
  }

  const skillsFile = getSkillManagerFile(env);
  let existing;
  try {
    existing = await readJsonOptional(skillsFile);
  } catch {
    return {seeded: false, alreadySeeded: false, skipped: true, skillsFile};
  }
  if (existing !== undefined && (existing?.version !== 1 || !Array.isArray(existing.hidden))) {
    return {seeded: false, alreadySeeded: false, skipped: true, skillsFile};
  }

  const hidden = new Set(
    Array.isArray(existing?.hidden)
      ? existing.hidden.filter(item => typeof item === 'string')
      : [],
  );
  hidden.add(skillName);

  await writeJsonAtomic(skillsFile, {
    version: 1,
    hidden: [...hidden].sort(),
  });

  await writeJsonAtomic(stateFile, {
    ...state,
    version: 1,
    seededSkillHidden: true,
    seededAt: new Date().toISOString(),
  });

  return {seeded: true, alreadySeeded: false, skillsFile};
}
