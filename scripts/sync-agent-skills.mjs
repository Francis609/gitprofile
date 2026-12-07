#!/usr/bin/env node
/**
 * Keep the local agent skills and generated tech-stack documentation in sync
 * with package.json.
 *
 * Usage:
 *   node scripts/sync-agent-skills.mjs --check   # fail on drift (CI)
 *   node scripts/sync-agent-skills.mjs --write   # regenerate the doc blocks
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SKILLS_DIR = join(ROOT, '.agents', 'skills');
const TECH_STACK_START = '<!-- tech-stack:start -->';
const TECH_STACK_END = '<!-- tech-stack:end -->';
const COMMANDS_START = '<!-- commands:start -->';
const COMMANDS_END = '<!-- commands:end -->';

const args = new Set(process.argv.slice(2));
const unknownArgs = [...args].filter(
  (arg) => arg !== '--check' && arg !== '--write',
);

if (unknownArgs.length > 0) {
  console.error(`Unknown argument(s): ${unknownArgs.join(', ')}`);
  console.error('Usage: node scripts/sync-agent-skills.mjs [--check|--write]');
  process.exit(2);
}

const write = args.has('--write');
const packageJson = JSON.parse(
  readFileSync(join(ROOT, 'package.json'), 'utf8'),
);
const scripts = packageJson.scripts ?? {};
const dependencies = {
  ...packageJson.dependencies,
  ...packageJson.devDependencies,
};
const errors = [];

const dockerfile = readFileSync(join(ROOT, 'Dockerfile'), 'utf8');
const nodeMajor = dockerfile.match(/FROM\s+node:(\d+)/i)?.[1] ?? '22';

const versionOf = (name) => dependencies[name] ?? null;

const stack = [
  { label: 'Runtime', text: `Node.js \`${nodeMajor}.x\`` },
  { label: 'UI', name: 'React + React DOM', pkgs: ['react', 'react-dom'] },
  { label: 'Language', name: 'TypeScript', pkgs: ['typescript'] },
  { label: 'Build', name: 'Vite (Rolldown)', pkgs: ['vite'] },
  {
    label: 'Styling',
    name: 'Tailwind CSS + daisyUI',
    pkgs: ['tailwindcss', 'daisyui'],
  },
  { label: 'Data fetching', name: 'Axios', pkgs: ['axios'] },
  { label: 'Dates', name: 'date-fns', pkgs: ['date-fns'] },
  { label: 'Icons', name: 'react-icons', pkgs: ['react-icons'] },
  { label: 'Sanitization', name: 'DOMPurify', pkgs: ['dompurify'] },
  {
    label: 'Monitoring',
    name: 'Sentry',
    pkgs: ['@sentry/react', '@sentry/node'],
  },
  {
    label: 'Sandbox execution',
    name: 'E2B',
    pkgs: ['@e2b/code-interpreter'],
  },
  { label: 'Blog posts', name: '@arifszn/blog-js', pkgs: ['@arifszn/blog-js'] },
  { label: 'Unit tests', name: 'Vitest', pkgs: ['vitest'] },
  { label: 'Browser tests', name: 'Playwright', pkgs: ['@playwright/test'] },
  {
    label: 'Lint and format',
    name: 'ESLint + Prettier',
    pkgs: ['eslint', 'prettier'],
  },
  { label: 'PWA', name: 'vite-plugin-pwa', pkgs: ['vite-plugin-pwa'] },
  {
    label: 'Deployment',
    text: 'GitHub Pages or Docker (multi-stage) + nginx',
  },
];

const techStackBlock = stack
  .map(({ label, name, text, pkgs = [] }) => {
    if (text) {
      return `- **${label}:** ${text}`;
    }

    const versions = [...new Set(pkgs.map(versionOf).filter(Boolean))];
    const suffix = versions.length > 0 ? ` \`${versions.join('` / `')}\`` : '';

    return `- **${label}:** ${name}${suffix}`;
  })
  .join('\n');

const missingStackPackages = stack
  .flatMap(({ pkgs = [] }) => pkgs)
  .filter((pkg) => !dependencies[pkg]);

if (missingStackPackages.length > 0) {
  errors.push(
    `package.json: stack references missing package(s): ${missingStackPackages.join(', ')}`,
  );
}

const commandOrder = [
  ['dev', 'start the Vite dev server'],
  ['dev:local', 'start the dev server on all interfaces'],
  ['build', 'type-check and build for production'],
  ['build:github-pages', 'build with the GitHub Pages base path'],
  ['lint', 'run ESLint with zero warnings allowed'],
  ['lint:fix', 'apply ESLint fixes'],
  ['prettier', 'check formatting'],
  ['prettier:fix', 'apply formatting'],
  ['test', 'build, then run the unit and config tests'],
  ['test:smoke', 'run smoke tests against running services'],
  ['test:browser', 'run Playwright browser tests'],
  ['test:e2e', 'run Playwright end-to-end tests'],
  ['skills:check', 'validate skills and generated doc blocks'],
  ['skills:update', 'regenerate the generated doc blocks'],
  ['status', 'show a concise repository/skills status report'],
];

const commandLines = commandOrder
  .filter(([script]) => scripts[script])
  .map(([script, description]) => [`npm run ${script}`, description]);
const commandWidth =
  Math.max(...commandLines.map(([command]) => command.length)) + 2;

const commandsBlock = [
  '```shell',
  ...commandLines.map(
    ([command, description]) =>
      `${command.padEnd(commandWidth)}# ${description}`,
  ),
  '```',
].join('\n');

const normalizeEol = (value) => value.replace(/\r\n/g, '\n');

const extractBlock = (content, start, end, file) => {
  const startIndex = content.indexOf(start);
  const endIndex = content.indexOf(end);

  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    errors.push(`${file}: missing ${start} / ${end} markers`);
    return null;
  }

  return normalizeEol(
    content.slice(startIndex + start.length, endIndex),
  ).trim();
};

const replaceBlock = (content, start, end, body, file) => {
  const startIndex = content.indexOf(start);
  const endIndex = content.indexOf(end);

  if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
    errors.push(`${file}: missing ${start} / ${end} markers`);
    return content;
  }

  const eol = content.includes('\r\n') ? '\r\n' : '\n';
  const normalizedBody = normalizeEol(body).replace(/\n/g, eol);
  const before = content.slice(0, startIndex + start.length);
  const after = content.slice(endIndex);

  return `${before}${eol}${eol}${normalizedBody}${eol}${eol}${after}`;
};

const syncBlock = (file, start, end, body, required) => {
  const path = join(ROOT, file);
  const content = readFileSync(path, 'utf8');
  const current = extractBlock(content, start, end, file);

  if (current === null) {
    return;
  }

  if (current === body.trim()) {
    return;
  }

  if (write) {
    writeFileSync(path, replaceBlock(content, start, end, body, file));
    console.log(`updated ${file}`);
    return;
  }

  if (required) {
    errors.push(`${file}: generated block is stale; run npm run skills:update`);
  }
};

syncBlock('AGENTS.md', TECH_STACK_START, TECH_STACK_END, techStackBlock, true);
syncBlock('README.md', TECH_STACK_START, TECH_STACK_END, techStackBlock, true);

const skillNames = existsSync(SKILLS_DIR)
  ? readdirSync(SKILLS_DIR, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort()
  : [];

if (skillNames.length === 0) {
  errors.push('.agents/skills: no skills found');
}

const parseFrontmatter = (content, file) => {
  if (!content.startsWith('---')) {
    errors.push(`${file}: must start with YAML frontmatter`);
    return null;
  }

  const endIndex = content.indexOf('\n---', 3);

  if (endIndex === -1) {
    errors.push(`${file}: frontmatter is not closed with ---`);
    return null;
  }

  const fields = {};

  for (const line of content.slice(3, endIndex).split(/\r?\n/)) {
    const match = line.match(/^([A-Za-z0-9_-]+):\s*(.*)$/);

    if (!match) {
      continue;
    }

    fields[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
  }

  return fields;
};

const scriptPattern = /\bnpm run ([A-Za-z0-9:_-]+)/g;
const pathExtensions =
  /\.(?:md|ts|tsx|js|mjs|cjs|json|ya?ml|css|html|conf|sh|ps1)$/i;
const knownDirectoryPrefixes = [
  'src/',
  'tests/',
  'scripts/',
  '.agents/',
  '.github/',
  'public/',
];

const isPathCandidate = (token) => {
  if (!token || token.length > 120) {
    return false;
  }

  if (/[\s<>*=$|`]/.test(token) || token.includes('://')) {
    return false;
  }

  const candidate = token.replace(/^\.\//, '');

  if (knownDirectoryPrefixes.some((prefix) => candidate.startsWith(prefix))) {
    return true;
  }

  return pathExtensions.test(candidate) && !candidate.includes('/');
};

const validateSkill = (name) => {
  const file = `.agents/skills/${name}/SKILL.md`;
  const path = join(ROOT, file);
  const content = readFileSync(path, 'utf8');
  const frontmatter = parseFrontmatter(content, file);

  if (!frontmatter) {
    return;
  }

  if (!frontmatter.name) {
    errors.push(`${file}: frontmatter is missing "name"`);
  } else if (frontmatter.name !== name) {
    errors.push(
      `${file}: frontmatter name "${frontmatter.name}" does not match directory "${name}"`,
    );
  } else if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(frontmatter.name)) {
    errors.push(`${file}: name must be lowercase kebab-case`);
  }

  if (!frontmatter.description) {
    errors.push(`${file}: frontmatter is missing "description"`);
  } else if (frontmatter.description.length > 1024) {
    errors.push(`${file}: description exceeds 1024 characters`);
  }

  for (const match of content.matchAll(scriptPattern)) {
    if (!scripts[match[1]]) {
      errors.push(`${file}: references missing npm script "${match[1]}"`);
    }
  }

  if (/\bnpm test\b/.test(content) && !scripts.test) {
    errors.push(
      `${file}: references "npm test" but package.json has no test script`,
    );
  }

  const prose = content.replace(/```[\s\S]*?```/g, '');

  for (const match of prose.matchAll(/`([^`\n]+)`/g)) {
    const token = match[1].trim();

    if (!isPathCandidate(token)) {
      continue;
    }

    const candidate = token.replace(/^\.\//, '');

    if (!existsSync(join(ROOT, candidate))) {
      errors.push(`${file}: references missing path "${candidate}"`);
    }
  }

  if (content.includes(COMMANDS_START) || content.includes(COMMANDS_END)) {
    syncBlock(file, COMMANDS_START, COMMANDS_END, commandsBlock, true);
  }
};

for (const name of skillNames) {
  validateSkill(name);
}

if (errors.length > 0) {
  console.error(`\n${errors.length} problem(s):`);

  for (const error of errors) {
    console.error(`- ${error}`);
  }

  process.exit(1);
}

console.log(
  `${write ? 'Updated' : 'Checked'} ${skillNames.length} skill(s) and 2 doc block(s).`,
);
