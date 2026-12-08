#!/usr/bin/env node
/**
 * Start a project MCP server with a resolved, deduplicated PATH.
 *
 * Every agent tool config in this repository points at this launcher instead of
 * spawning `docker` or `npx` directly, so a server starts the same way whether
 * the host inherited a full shell environment, a Visual Studio developer prompt,
 * or a GUI-launched process with a minimal PATH.
 *
 * Usage:
 *   node .agents/mcp/launch.mjs <server> [extra args...]
 *   node .agents/mcp/launch.mjs --list
 *   node .agents/mcp/launch.mjs --check [--json]
 */
import { spawn } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Repository root. Docker mounts and relative paths resolve from here. */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/**
 * Variables a Visual Studio developer shell leaves behind. Passing them on
 * makes child tools inherit a half-initialised x86/x64 toolchain, which is what
 * produces the "clean switch (avoid layering x86+x64 entries)" complaint.
 */
const STALE_TOOLCHAIN_VARIABLE = [
  /^VSCMD_/i,
  /^(?:VCINSTALLDIR|VCToolsInstallDir|VCToolsVersion|VSINSTALLDIR|VisualStudioVersion|DevEnvDir|FrameworkDir|FrameworkVersion|WindowsSdkDir|WindowsSdkVersion|WindowsSDKVersion|INCLUDE|LIB|LIBPATH)$/i,
];

const readOnlyWorkspaceMount = [
  '--mount',
  `type=bind,source=${ROOT},target=/workspace,readonly`,
];

const writableWorkspaceMount = ['--mount', `type=bind,source=${ROOT},target=/workspace`];

/**
 * Servers shared by the agent tool configs. Each entry names the runner that
 * needs to be on PATH and the arguments that runner receives.
 */
export const SERVERS = {
  'docker-mcp': {
    runner: 'docker',
    args: ['mcp', 'gateway', 'run', '--profile', 'gitprofile'],
  },
  playwright: {
    runner: 'npx',
    args: [
      '-y',
      '@playwright/mcp@latest',
      '--browser',
      'msedge',
      '--headless',
      '--ignore-https-errors',
    ],
  },
  context7: {
    runner: 'npx',
    args: ['-y', '@upstash/context7-mcp'],
  },
  'desktop-commander': {
    runner: 'npx',
    args: ['-y', '@wonderwhy-er/desktop-commander@latest'],
  },
  filesystem: {
    runner: 'docker',
    args: [
      'run',
      '--rm',
      '-i',
      '--network',
      'none',
      '--security-opt',
      'no-new-privileges',
      ...readOnlyWorkspaceMount,
      'mcp/filesystem@sha256:35fcf0217ca0d5bf7b0a5bd68fb3b89e08174676c0e0b4f431604512cf7b3f67',
      '/workspace',
    ],
  },
  git: {
    runner: 'docker',
    args: [
      'run',
      '--rm',
      '-i',
      '--network',
      'none',
      '--security-opt',
      'no-new-privileges',
      '--env',
      'GIT_CONFIG_COUNT=1',
      '--env',
      'GIT_CONFIG_KEY_0=safe.directory',
      '--env',
      'GIT_CONFIG_VALUE_0=/workspace',
      ...writableWorkspaceMount,
      'mcp/git@sha256:ad6af958e79466a14b895891e772fdda28fdc12c06fff4a70637b66773303a2c',
    ],
  },
  markdownify: {
    runner: 'docker',
    args: [
      'run',
      '--rm',
      '-i',
      '--security-opt',
      'no-new-privileges',
      ...readOnlyWorkspaceMount,
      'mcp/markdownify@sha256:afa1ab8e15633d8b6fc310166d6e6eaeab5c55e1906764832aa58fc071d557c6',
    ],
  },
  markitdown: {
    runner: 'docker',
    args: [
      'run',
      '--rm',
      '-i',
      '--security-opt',
      'no-new-privileges',
      ...readOnlyWorkspaceMount,
      'mcp/markitdown@sha256:9cb5f26d30b609a1d5560a090371cb9dba84fc32e7df10e5496aa22aa7b52658',
    ],
  },
};

const pathSeparator = (platform) => (platform === 'win32' ? ';' : ':');

const pathKey = (entry, platform) =>
  platform === 'win32'
    ? entry.replace(/\//g, '\\').replace(/\\+$/, '').toLowerCase()
    : entry.replace(/\/+$/, '') || '/';

const directoryFor = (env, platform) => {
  const candidates = [];

  const add = (base, ...segments) => {
    if (base) candidates.push(join(base, ...segments));
  };

  if (platform === 'win32') {
    add(env.SystemRoot, 'System32');
    add(env.SystemRoot);
    add(env.ProgramFiles, 'nodejs');
    add(env.APPDATA, 'npm');
    add(
      env.LOCALAPPDATA,
      'Programs',
      'DockerDesktop',
      'resources',
      'bin',
    );
    add(env.ProgramFiles, 'Docker', 'Docker', 'resources', 'bin');
    add(env.LOCALAPPDATA, 'Microsoft', 'WindowsApps');
    add(env.USERPROFILE, '.local', 'bin');
  } else {
    candidates.push('/usr/local/bin', '/usr/bin', '/bin');
    add(env.HOME, '.local', 'bin');
  }

  return candidates;
};

/**
 * Build the PATH handed to a server: the inherited PATH first (so user
 * overrides still win), then known install directories that exist on disk,
 * with duplicates removed.
 */
export const buildPath = (
  basePath = '',
  env = process.env,
  platform = process.platform,
) => {
  const entries = [];
  const seen = new Set();

  const push = (entry) => {
    if (!entry) return;
    const key = pathKey(entry, platform);
    if (seen.has(key)) return;
    seen.add(key);
    entries.push(entry);
  };

  for (const entry of basePath.split(pathSeparator(platform))) push(entry);

  for (const entry of directoryFor(env, platform)) {
    if (existsSync(entry)) push(entry);
  }

  return entries.join(pathSeparator(platform));
};

/**
 * Copy the inherited environment without the stale toolchain variables, and
 * with PATH rebuilt.
 */
export const cleanEnv = (source = process.env, platform = process.platform) => {
  const env = {};

  for (const [key, value] of Object.entries(source)) {
    if (typeof value !== 'string') continue;
    if (STALE_TOOLCHAIN_VARIABLE.some((pattern) => pattern.test(key))) continue;
    env[key] = value;
  }

  const pathName =
    Object.keys(source).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  env[pathName] = buildPath(source[pathName] ?? '', source, platform);

  return env;
};

/**
 * Locate an executable on a PATH string. On Windows the executable extensions
 * are tried before the bare name, which is what `cmd` would do.
 */
export const resolveExecutable = (
  name,
  pathValue = '',
  platform = process.platform,
) => {
  const extensions = platform === 'win32' ? ['.exe', '.cmd', '.bat', ''] : [''];

  for (const directory of pathValue.split(pathSeparator(platform))) {
    if (!directory) continue;

    for (const extension of extensions) {
      const candidate = join(directory, `${name}${extension}`);

      if (existsSync(candidate) && statSync(candidate).isFile()) {
        return candidate;
      }
    }
  }

  return null;
};

/**
 * Run npx through `npx-cli.js` with the running node binary instead of the
 * `npx.cmd` shim, so no shell and no PATH lookup is involved.
 */
const resolveNpxCli = () => {
  const nodeDirectory = dirname(process.execPath);
  const candidates = [
    join(nodeDirectory, 'node_modules', 'npm', 'bin', 'npx-cli.js'),
    join(nodeDirectory, '..', 'lib', 'node_modules', 'npm', 'bin', 'npx-cli.js'),
    join(
      nodeDirectory,
      '..',
      'libexec',
      'lib',
      'node_modules',
      'npm',
      'bin',
      'npx-cli.js',
    ),
  ];

  return candidates.find((candidate) => existsSync(candidate)) ?? null;
};

const envPath = (env) => {
  const pathName =
    Object.keys(env).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
  return env[pathName] ?? '';
};

/**
 * Resolve the command and arguments for a server.
 *
 * @returns {{ command: string, args: string[] }}
 */
export const plan = (serverId, env = cleanEnv()) => {
  const definition = SERVERS[serverId];

  if (!definition) {
    throw new Error(
      `unknown server "${serverId}"; known servers: ${Object.keys(SERVERS).join(', ')}`,
    );
  }

  if (definition.runner === 'docker') {
    const docker = resolveExecutable('docker', envPath(env));

    if (!docker) {
      throw new Error(
        'docker is not on PATH; install Docker Desktop or add its bin directory',
      );
    }

    return { command: docker, args: [...definition.args] };
  }

  const npxCli = resolveNpxCli();

  if (!npxCli) {
    throw new Error(
      'npx-cli.js was not found next to the running node binary; reinstall Node.js',
    );
  }

  return { command: process.execPath, args: [npxCli, ...definition.args] };
};

const check = (env, json) => {
  const results = Object.keys(SERVERS).map((id) => {
    try {
      return { id, ok: true, command: plan(id, env).command };
    } catch (error) {
      return { id, ok: false, error: error.message };
    }
  });

  if (json) {
    console.log(
      JSON.stringify({ ok: results.every(({ ok }) => ok), results }, null, 2),
    );
  } else {
    const width = Math.max(...results.map(({ id }) => id.length));
    for (const result of results) {
      console.log(
        `${result.ok ? 'ok  ' : 'FAIL'} ${result.id.padEnd(width)}  ${result.ok ? result.command : result.error}`,
      );
    }
  }

  return results.every(({ ok }) => ok);
};

const main = () => {
  const args = process.argv.slice(2);
  const env = cleanEnv();

  if (args[0] === '--list') {
    console.log(Object.keys(SERVERS).join('\n'));
    return 0;
  }

  if (args[0] === '--check') {
    return check(env, args.includes('--json')) ? 0 : 1;
  }

  const [serverId, ...extraArgs] = args;

  if (!serverId) {
    console.error('usage: node .agents/mcp/launch.mjs <server> [args...]');
    console.error(`servers: ${Object.keys(SERVERS).join(', ')}`);
    return 1;
  }

  let commandPlan;

  try {
    commandPlan = plan(serverId, env);
  } catch (error) {
    console.error(`mcp-launch: ${error.message}`);
    return 1;
  }

  const child = spawn(commandPlan.command, [...commandPlan.args, ...extraArgs], {
    cwd: ROOT,
    env,
    stdio: 'inherit',
    windowsHide: true,
  });

  child.on('error', (error) => {
    console.error(`mcp-launch: failed to start ${serverId}: ${error.message}`);
    process.exitCode = 1;
  });

  child.on('exit', (code, signal) => {
    process.exitCode = code ?? (signal ? 1 : 0);
  });

  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, () => child.kill(signal));
  }

  return null;
};

const invokedDirectly =
  process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (invokedDirectly) {
  const exitCode = main();
  if (typeof exitCode === 'number') process.exitCode = exitCode;
}
