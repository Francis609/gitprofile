#!/usr/bin/env node
/**
 * Print a concise repository status report for agents and maintainers.
 *
 * Usage:
 *   node scripts/repo-status.mjs
 */
import { execSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

const run = (command) => {
  try {
    return execSync(command, {
      cwd: ROOT,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  } catch (error) {
    const stdout = error.stdout?.toString().trim() ?? '';
    const stderr = error.stderr?.toString().trim() ?? '';
    return [stdout, stderr].filter(Boolean).join('\n').trim();
  }
};

const packageJson = JSON.parse(
  readFileSync(join(ROOT, 'package.json'), 'utf8'),
);
const scripts = packageJson.scripts ?? {};
const skillsDir = join(ROOT, '.agents', 'skills');
const skillPackages = existsSync(skillsDir)
  ? readdirSync(skillsDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => {
        const skillFile = join('.agents', 'skills', entry.name, 'SKILL.md');
        return existsSync(join(ROOT, skillFile))
          ? skillFile
          : `${skillFile} (missing SKILL.md)`;
      })
      .sort()
  : [];

console.log('# GitProfile status');
console.log('');
console.log(`Node: ${process.version}`);
console.log(
  `Package: ${packageJson.name ?? 'unknown'}@${packageJson.version ?? '0.0.0'}`,
);
console.log('');

console.log('## Git');
const branch = run('git branch --show-current');
const status = run('git status --short');
console.log(`Branch: ${branch || '(unknown)'}`);
console.log(status ? status : 'Working tree clean');
console.log('');

console.log('## Agent skills');
console.log(
  skillPackages.length > 0
    ? skillPackages.join('\n')
    : 'No skill packages found',
);
console.log('');

console.log('## Key scripts');
for (const name of [
  'skills:check',
  'skills:update',
  'status',
  'lint',
  'prettier',
  'test',
  'test:smoke',
  'test:browser',
  'test:e2e',
]) {
  console.log(`- ${name}: ${scripts[name] ? 'present' : 'missing'}`);
}
