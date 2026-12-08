import { describe, expect, test } from 'vitest';
import { dirname, join } from 'node:path';

import {
  SERVERS,
  buildPath,
  cleanEnv,
  plan,
  resolveExecutable,
} from '../.agents/mcp/launch.mjs';
import { validate } from '../scripts/check-mcp-configs.mjs';

describe('MCP wiring', () => {
  test('every agent tool starts its servers through the launcher', () => {
    const { configs, problems } = validate();

    expect(problems).toEqual([]);
    expect(configs.length).toBeGreaterThanOrEqual(7);
  });

  test('npx servers launch through the running node binary', () => {
    for (const [id, definition] of Object.entries(SERVERS)) {
      if (definition.runner !== 'npx') continue;

      const { command, args } = plan(id);

      expect(command).toBe(process.execPath);
      expect(args[0]).toMatch(/npx-cli\.js$/);
    }
  });
});

describe('launcher environment', () => {
  test('buildPath removes duplicates while keeping the first entry', () => {
    const platform = 'win32';
    const base = [
      'C:\\Windows\\System32',
      'C:\\Program Files\\nodejs',
      'C:\\Windows\\System32\\',
      'c:\\program files\\NODEJS',
    ].join(';');

    expect(buildPath(base, {}, platform)).toBe(
      'C:\\Windows\\System32;C:\\Program Files\\nodejs',
    );
  });

  test('buildPath dedupes POSIX paths with colon separators', () => {
    const entries = buildPath(
      ['/usr/bin', '/usr/bin/', '/opt/tool'].join(':'),
      {},
      'linux',
    ).split(':');

    expect(entries.slice(0, 2)).toEqual(['/usr/bin', '/opt/tool']);
    expect(new Set(entries).size).toBe(entries.length);
  });

  test('cleanEnv drops stale Visual Studio toolchain variables', () => {
    const env = cleanEnv(
      {
        PATH: 'C:\\Windows\\System32',
        VSCMD_ARG_TGT_ARCH: 'x86',
        VCINSTALLDIR: 'C:\\VC',
        INCLUDE: 'C:\\include',
        GITPROFILE_FLAG: 'keep',
      },
      'win32',
    );

    expect(env.GITPROFILE_FLAG).toBe('keep');
    expect(env.VSCMD_ARG_TGT_ARCH).toBeUndefined();
    expect(env.VCINSTALLDIR).toBeUndefined();
    expect(env.INCLUDE).toBeUndefined();
    expect(env.PATH).toContain('C:\\Windows\\System32');
  });

  test('resolveExecutable finds the running node binary on PATH', () => {
    const found = resolveExecutable('node', dirname(process.execPath));

    expect(found).toBe(process.execPath);
  });

  test('resolveExecutable returns null for a missing tool', () => {
    expect(resolveExecutable('definitely-not-installed', join('/', 'nope'))).toBe(
      null,
    );
  });
});
