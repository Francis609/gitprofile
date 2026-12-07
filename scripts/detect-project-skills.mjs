import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const packageSkillNames = {
  '@angular/core': 'Angular',
  '@arifszn/blog-js': 'Blog Integrations',
  '@aws-sdk/client-s3': 'AWS',
  '@clickhouse/client': 'ClickHouse',
  '@e2b/code-interpreter': 'E2B Code Interpreter',
  '@elastic/elasticsearch': 'Elasticsearch',
  '@eslint/js': 'ESLint',
  '@nestjs/common': 'NestJS',
  '@nestjs/core': 'NestJS',
  '@opensearch-project/opensearch': 'Elasticsearch',
  '@playwright/test': 'Playwright',
  '@prisma/client': 'Prisma',
  '@sentry/node': 'Sentry',
  '@sentry/react': 'Sentry',
  '@tailwindcss/postcss': 'Tailwind CSS',
  '@types/react': 'TypeScript',
  '@types/react-dom': 'TypeScript',
  '@vitejs/plugin-react': 'React',
  '@vue/core': 'Vue.js',
  axios: 'Axios',
  'aws-sdk': 'AWS',
  'cassandra-driver': 'Cassandra',
  clickhouse: 'ClickHouse',
  'date-fns': 'Date-fns',
  'gin-gonic/gin': 'Gin',
  daisyui: 'DaisyUI',
  dompurify: 'DOMPurify',
  express: 'Express.js',
  'express.js': 'Express.js',
  'firebase-admin': 'Firebase',
  firebase: 'Firebase',
  gin: 'Gin',
  ioredis: 'Redis',
  mysql: 'MySQL',
  mysql2: 'MySQL',
  next: 'Next.js',
  'next-auth': 'Next.js',
  nuxt: 'Nuxt',
  pg: 'PostgreSQL',
  'pg-promise': 'PostgreSQL',
  postgres: 'PostgreSQL',
  postcss: 'PostCSS',
  prettier: 'Prettier',
  prisma: 'Prisma',
  react: 'React',
  'react-dom': 'React',
  'react-hotjar': 'Hotjar',
  'react-icons': 'React Icons',
  redis: 'Redis',
  sass: 'Sass',
  sqlite3: 'SQLite',
  tailwindcss: 'Tailwind CSS',
  'typescript-eslint': 'TypeScript ESLint',
  typescript: 'TypeScript',
  'vite-plugin-html': 'Vite HTML Plugin',
  'vite-plugin-pwa': 'Progressive Web Apps',
  vite: 'Vite',
  vitest: 'Vitest',
  vue: 'Vue.js',
  zod: 'Zod',
};

function hasFile(root, name) {
  return existsSync(join(root, name));
}

function filesIn(root, directory) {
  const path = join(root, directory);
  return existsSync(path) ? readdirSync(path) : [];
}

function addFromManifest(skills, root, filename, names) {
  if (!hasFile(root, filename)) return;
  const content = readFileSync(join(root, filename), 'utf8');
  for (const [pattern, skill] of names) {
    if (pattern.test(content)) skills.add(skill);
  }
}

export function detectProjectSkills(root = process.cwd()) {
  const packageJsonPath = join(root, 'package.json');
  const packageJson = hasFile(root, 'package.json')
    ? JSON.parse(readFileSync(packageJsonPath, 'utf8'))
    : {};
  const packages = {
    ...packageJson.dependencies,
    ...packageJson.devDependencies,
  };
  const skills = new Set(
    Object.entries(packageSkillNames)
      .filter(([packageName]) => packageName in packages)
      .map(([, skill]) => skill),
  );

  if (hasFile(root, 'package.json')) {
    skills.add('Node.js');
    skills.add('JavaScript');
  }

  if (
    hasFile(root, 'Dockerfile') ||
    filesIn(root, '').some((name) => /^Dockerfile(?:\.|$)/i.test(name))
  ) {
    skills.add('Docker');
    const dockerfiles = filesIn(root, '').filter((name) =>
      /^Dockerfile(?:\.|$)/i.test(name),
    );
    if (
      dockerfiles.some((name) =>
        /^FROM\s+node:/im.test(readFileSync(join(root, name), 'utf8')),
      ) ||
      'node' in packages
    ) {
      skills.add('Node.js');
    }
    if (
      dockerfiles.some((name) =>
        /^FROM\s+python:/im.test(readFileSync(join(root, name), 'utf8')),
      ) ||
      'python' in packages
    ) {
      skills.add('Python');
    }
  }

  if (
    filesIn(root, '').some((name) =>
      /^docker-compose(?:\.[\w-]+)?\.ya?ml$/i.test(name),
    ) ||
    hasFile(root, 'compose.yaml') ||
    hasFile(root, 'compose.yml')
  ) {
    skills.add('Docker Compose');
  }

  if (
    filesIn(root, '.github/workflows').some((name) => /\.ya?ml$/i.test(name))
  ) {
    skills.add('GitHub Actions');
  }

  if (
    hasFile(root, 'index.html') ||
    filesIn(root, 'src').some((name) => /\.(html|tsx?|jsx?)$/i.test(name))
  ) {
    skills.add('HTML5');
  }
  if (
    filesIn(root, '').some((name) => /\.(css|scss|sass|less)$/i.test(name)) ||
    filesIn(root, 'src').some((name) => /\.(css|scss|sass|less)$/i.test(name))
  ) {
    skills.add('CSS3');
  }

  if (
    hasFile(root, 'requirements.txt') ||
    hasFile(root, 'pyproject.toml') ||
    hasFile(root, 'Pipfile') ||
    hasFile(root, 'setup.py')
  ) {
    skills.add('Python');
  }

  const pythonPackages = [
    [/^django(?:[<=>~!;\s]|$)/im, 'Django'],
    [/^fastapi(?:[<=>~!;\s]|$)/im, 'FastAPI'],
    [/^flask(?:[<=>~!;\s]|$)/im, 'Flask'],
    [/^pytest(?:[<=>~!;\s]|$)/im, 'Pytest'],
    [/^boto3(?:[<=>~!;\s]|$)/im, 'AWS'],
    [/^firebase-admin(?:[<=>~!;\s]|$)/im, 'Firebase'],
    [/^psycopg(?:[<=>~!;\s]|$)/im, 'PostgreSQL'],
    [/^mysql-connector-python(?:[<=>~!;\s]|$)/im, 'MySQL'],
    [/^redis(?:[<=>~!;\s]|$)/im, 'Redis'],
    [/^cassandra-driver(?:[<=>~!;\s]|$)/im, 'Cassandra'],
    [/^clickhouse-connect(?:[<=>~!;\s]|$)/im, 'ClickHouse'],
    [/^elasticsearch(?:[<=>~!;\s]|$)/im, 'Elasticsearch'],
  ];
  addFromManifest(skills, root, 'requirements.txt', pythonPackages);
  addFromManifest(skills, root, 'pyproject.toml', [
    [/\bdjango\b/i, 'Django'],
    [/\bfastapi\b/i, 'FastAPI'],
    [/\bflask\b/i, 'Flask'],
    [/\bpytest\b/i, 'Pytest'],
    [/\bboto3\b/i, 'AWS'],
    [/\bfirebase-admin\b/i, 'Firebase'],
    [/\bpsycopg(?:2)?\b/i, 'PostgreSQL'],
    [/\bmysql-connector-python\b/i, 'MySQL'],
    [/\bredis\b/i, 'Redis'],
    [/\bcassandra-driver\b/i, 'Cassandra'],
    [/\bclickhouse-connect\b/i, 'ClickHouse'],
    [/\belasticsearch\b/i, 'Elasticsearch'],
  ]);
  addFromManifest(skills, root, 'go.mod', [
    [/^module\s+/m, 'Go'],
    [/github\.com\/gin-gonic\/gin/m, 'Gin'],
  ]);
  addFromManifest(skills, root, 'Cargo.toml', [[/^\[package\]/m, 'Rust']]);
  addFromManifest(skills, root, 'pom.xml', [[/<project[\s>]/i, 'Java']]);
  addFromManifest(skills, root, 'build.gradle', [[/plugins\s*\{/m, 'Gradle']]);

  if (
    hasFile(root, 'global.json') ||
    filesIn(root, '').some(
      (name) => name.endsWith('.csproj') || name.endsWith('.sln'),
    )
  ) {
    skills.add('.NET');
  }
  if (filesIn(root, '').some((name) => name.endsWith('.tf'))) {
    skills.add('Terraform');
  }
  const yamlFiles = filesIn(root, '').filter((name) =>
    /\.(ya?ml)$/i.test(name),
  );
  if (
    filesIn(root, '').some((name) => /^(k8s|kubernetes)$/i.test(name)) ||
    yamlFiles.some((name) => {
      const content = readFileSync(join(root, name), 'utf8');
      return (
        /^apiVersion:\s*\S+/m.test(content) && /^kind:\s*\S+/m.test(content)
      );
    })
  ) {
    skills.add('Kubernetes');
  }

  if (hasFile(root, 'Gemfile')) skills.add('Ruby');
  if (hasFile(root, 'composer.json')) {
    skills.add('PHP');
    addFromManifest(skills, root, 'composer.json', [
      [/laravel\/framework/i, 'Laravel'],
      [/"ext-pdo_pgsql"/i, 'PostgreSQL'],
      [/"ext-pdo_mysql"/i, 'MySQL'],
      [/"predis\/predis"|"phpredis\/phpredis"/i, 'Redis'],
    ]);
  }

  if (hasFile(root, join('.git', 'HEAD'))) skills.add('Git');
  if (hasFile(root, '.github')) skills.add('GitHub');

  return [...skills];
}
