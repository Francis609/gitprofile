import { expect, test } from 'vitest';
import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const outputDirectory = fileURLToPath(new URL('../dist/', import.meta.url));
const maxHeapBytes = 256 * 1024 * 1024;
const maxJavaScriptChunkBytes = 500 * 1024;
const maxBuildBytes = 1024 * 1024;

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nestedFiles = await Promise.all(
    entries.map((entry) => {
      const path = join(directory, entry.name);
      return entry.isDirectory() ? listFiles(path) : [path];
    }),
  );
  return nestedFiles.flat();
}

test('test runner stays within the heap budget', () => {
  const heapUsedBytes = process.memoryUsage().heapUsed;
  console.log(
    `RAM optimization check: test-runner heap ${Math.ceil(heapUsedBytes / 1024 / 1024)} MiB / 256 MiB`,
  );
  expect(
    heapUsedBytes,
    `Test-runner heap ${heapUsedBytes} exceeded ${maxHeapBytes} bytes`,
  ).toBeLessThanOrEqual(maxHeapBytes);
});

test('production JavaScript chunks stay below the chunk budget', async () => {
  const files = await listFiles(join(outputDirectory, 'assets'));
  const javascriptFiles = files.filter((file) => file.endsWith('.js'));
  expect(
    javascriptFiles.length,
    'No production JavaScript chunks found',
  ).toBeGreaterThan(0);

  for (const file of javascriptFiles) {
    const { size } = await stat(file);
    console.log(
      `RAM optimization check: ${file.split(/[\\/]/).at(-1)} is ${Math.ceil(size / 1024)} KiB / 500 KiB`,
    );
    expect(size, `${file} exceeds the 500 KiB budget`).toBeLessThanOrEqual(
      maxJavaScriptChunkBytes,
    );
  }
});

test('production output stays within the disk-space budget', async () => {
  const files = await listFiles(outputDirectory);
  const sizes = await Promise.all(
    files.map(async (file) => (await stat(file)).size),
  );
  const totalBytes = sizes.reduce((total, size) => total + size, 0);
  console.log(
    `Disk-space optimization check: production output is ${Math.ceil(totalBytes / 1024)} KiB / 1024 KiB`,
  );
  expect(
    totalBytes,
    `Production output ${totalBytes} exceeded ${maxBuildBytes} bytes`,
  ).toBeLessThanOrEqual(maxBuildBytes);
});
