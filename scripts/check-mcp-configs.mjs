#!/usr/bin/env node
/**
 * Check that every agent tool starts its MCP servers through
 * `.agents/mcp/launch.mjs` with a resolvable command.
 *
 * Usage:
 *   node scripts/check-mcp-configs.mjs
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { SERVERS } from '../.agents/mcp/launch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const LAUNCHER = '.agents/mcp/launch.mjs';
const LAUNCHER_ARGS = ['node', LAUNCHER];

/** Servers every agent tool must expose. */
const REQUIRED_SERVERS = ['docker-mcp', 'playwright', 'context7'];

const readJson = (file) => JSON.parse(readFileSync(join(ROOT, file), 'utf8'));

const parseTomlArgs = (value) => {
  try {
    return JSON.parse(value);
  } catch {
    return value
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map((entry) => entry.trim().replace(/^"|"$/g, ''))
      .filter(Boolean);
  }
};

const readTomlServers = (file) => {
  const servers = {};
  let current = null;

  for (const line of readFileSync(join(ROOT, file), 'utf8').split(/\r?\n/)) {
    const header = line.match(/^\[mcp_servers\.([A-Za-z0-9_-]+)\]\s*$/);

    if (header) {
      current = { command: undefined, args: [] };
      servers[header[1]] = current;
      continue;
    }

    if (/^\[/.test(line)) {
      current = null;
      continue;
    }

    if (!current) continue;

    const command = line.match(/^command\s*=\s*"([^"]+)"/);
    if (command) current.command = command[1];

    const args = line.match(/^args\s*=\s*(\[.*\])\s*$/);
    if (args) current.args = parseTomlArgs(args[1]);
  }

  return servers;
};

const CONFIGS = [
  { file: '.mcp.json', servers: (json) => json.mcpServers ?? {} },
  { file: '.vscode/mcp.json', servers: (json) => json.servers ?? {} },
  { file: '.gemini/settings.json', servers: (json) => json.mcpServers ?? {} },
  { file: '.roo/mcp.json', servers: (json) => json.mcpServers ?? {} },
  { file: '.kiro/settings/mcp.json', servers: (json) => json.mcpServers ?? {} },
  {
    file: '.opencode/opencode.json',
    servers: (json) =>
      Object.fromEntries(
        Object.entries(json.mcp?.servers ?? {}).map(([id, server]) => [
          id,
          Array.isArray(server.command)
            ? { command: server.command[0], args: server.command.slice(1) }
            : server,
        ]),
      ),
  },
  { file: '.codex/config.toml', toml: true },
];

const entryOf = (file, id, server) => {
  if (server.url) return null;

  const command = Array.isArray(server.command)
    ? server.command[0]
    : server.command;
  const args = Array.isArray(server.command)
    ? server.command.slice(1)
    : (server.args ?? []);

  return { file, id, command, args };
};

/**
 * Structural checks that do not need Docker or a network connection.
 *
 * @returns {{ configs: { file: string, ids: string[] }[], problems: string[] }}
 */
export const validate = () => {
  const problems = [];
  const configs = [];

  for (const config of CONFIGS) {
    const raw = config.toml
      ? readTomlServers(config.file)
      : config.servers(readJson(config.file));
    const ids = [];
    const targets = new Map();

    for (const [id, server] of Object.entries(raw)) {
      const entry = entryOf(config.file, id, server);
      if (!entry) continue;

      ids.push(id);

      const [first, second] = entry.args;

      if (entry.command !== LAUNCHER_ARGS[0] || first !== LAUNCHER) {
        problems.push(
          `${config.file}: "${id}" must start "${LAUNCHER_ARGS.join(' ')}"`,
        );
        continue;
      }

      if (!Object.hasOwn(SERVERS, second)) {
        problems.push(
          `${config.file}: "${id}" names unknown server "${second}"`,
        );
        continue;
      }

      targets.set(second, (targets.get(second) ?? 0) + 1);
    }

    for (const [target, count] of targets) {
      if (count > 1) {
        problems.push(
          `${config.file}: server "${target}" is configured ${count} times`,
        );
      }
    }

    for (const required of REQUIRED_SERVERS) {
      if (!ids.some((id) => id.replace(/_/g, '-') === required)) {
        problems.push(`${config.file}: missing required server "${required}"`);
      }
    }

    configs.push({ file: config.file, ids });
  }

  return { configs, problems };
};

const checkExecutables = () => {
  const output = execFileSync(
    process.execPath,
    [join(ROOT, LAUNCHER), '--check', '--json'],
    { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] },
  );

  return JSON.parse(output);
};

const main = () => {
  const { configs, problems } = validate();

  console.log('# MCP wiring');
  for (const { file, ids } of configs) {
    console.log(`- ${file}: ${ids.join(', ')}`);
  }

  let executableCheck = { ok: true, results: [] };

  try {
    executableCheck = checkExecutables();
  } catch (error) {
    const stdout = error.stdout?.toString().trim();

    if (stdout) {
      try {
        executableCheck = JSON.parse(stdout);
      } catch {
        problems.push(`launcher check failed: ${error.message}`);
      }
    } else {
      problems.push(`launcher check failed: ${error.message}`);
    }
  }

  console.log('');
  console.log('# Resolved commands');
  for (const result of executableCheck.results) {
    if (result.ok) {
      console.log(`- ${result.id}: ${result.command}`);
    } else {
      console.log(`- ${result.id}: ${result.error}`);
      problems.push(`launcher cannot start "${result.id}": ${result.error}`);
    }
  }

  if (problems.length > 0) {
    console.error(`\n${problems.length} problem(s):`);
    for (const problem of problems) console.error(`- ${problem}`);
    return 1;
  }

  console.log(
    `\n${configs.length} config(s) and ${executableCheck.results.length} server(s) wired.`,
  );
  return 0;
};

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  process.exitCode = main();
}
