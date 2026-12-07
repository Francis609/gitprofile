import { expect, test } from 'vitest';
import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectProjectSkills } from '../scripts/detect-project-skills.mjs';

async function createProject(files) {
  const root = await mkdtemp(join(tmpdir(), 'gitprofile-skills-'));
  for (const [filename, content] of Object.entries(files)) {
    const path = join(root, filename);
    await mkdir(join(path, '..'), { recursive: true });
    await writeFile(path, content);
  }
  return root;
}

async function withProject(files, callback) {
  const root = await createProject(files);
  try {
    return await callback(root);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

test('detects package, Docker, Compose, and CI technologies without duplicates', async () => {
  await withProject(
    {
      'package.json': JSON.stringify({
        dependencies: { react: '*', vite: '*' },
        devDependencies: { '@playwright/test': '*' },
      }),
      Dockerfile: 'FROM node:22-alpine',
      'docker-compose.dev.yaml': 'services: {}',
      '.github/workflows/ci.yml': 'name: CI',
      'index.html': '<html></html>',
    },
    (root) => {
      const skills = detectProjectSkills(root);
      expect(skills).toEqual([
        'Playwright',
        'React',
        'Vite',
        'Node.js',
        'JavaScript',
        'Docker',
        'Docker Compose',
        'GitHub Actions',
        'HTML5',
        'GitHub',
      ]);
      expect(new Set(skills).size).toBe(skills.length);
    },
  );
});

test('detects common Python, Go, Rust, Java, Ruby, and PHP project markers', async () => {
  await withProject(
    {
      'requirements.txt': 'Django>=5\nfastapi\npytest',
      'go.mod': 'module example.com/app',
      'Cargo.toml': '[package]\nname="app"',
      'pom.xml': '<project></project>',
      Gemfile: 'source "https://rubygems.org"',
      'composer.json': '{}',
    },
    (root) => {
      expect(detectProjectSkills(root)).toEqual([
        'Python',
        'Django',
        'FastAPI',
        'Pytest',
        'Go',
        'Rust',
        'Java',
        'Ruby',
        'PHP',
      ]);
    },
  );
});

test('maps common frontend, backend, database, and cloud packages to profile names', async () => {
  await withProject(
    {
      'package.json': JSON.stringify({
        dependencies: {
          '@nestjs/core': '*',
          '@aws-sdk/client-s3': '*',
          '@elastic/elasticsearch': '*',
          '@clickhouse/client': '*',
          express: '*',
          firebase: '*',
          mysql2: '*',
          next: '*',
          pg: '*',
          redis: '*',
          tailwindcss: '*',
          typescript: '*',
          vue: '*',
        },
      }),
      'go.mod':
        'module example.com/app\\nrequire github.com/gin-gonic/gin v1.9.0',
      '.git/HEAD': 'ref: refs/heads/main',
      '.github/workflows/test.yml': 'name: test',
    },
    (root) => {
      const skills = detectProjectSkills(root);
      expect(skills).toEqual([
        'AWS',
        'ClickHouse',
        'Elasticsearch',
        'NestJS',
        'Express.js',
        'Firebase',
        'MySQL',
        'Next.js',
        'PostgreSQL',
        'Redis',
        'Tailwind CSS',
        'TypeScript',
        'Vue.js',
        'Node.js',
        'JavaScript',
        'GitHub Actions',
        'Go',
        'Gin',
        'Git',
        'GitHub',
      ]);
      expect(new Set(skills).size).toBe(skills.length);
    },
  );
});

test('returns an empty list when no known technology markers are present', async () => {
  await withProject({ 'README.md': 'No stack metadata.' }, (root) => {
    expect(detectProjectSkills(root)).toEqual([]);
  });
});
