import { expect, test } from '@playwright/test';

const appUrl = new URL(process.env.APP_URL ?? 'https://127.0.0.1:8443');
const httpUrl = new URL(process.env.HTTP_URL ?? 'http://127.0.0.1:8080');

function appPath(path: string): string {
  const url = new URL(appUrl);
  url.pathname = `${url.pathname.replace(/\/$/, '')}${path}`;
  return url.toString();
}

const requiredHeaders: Record<string, RegExp> = {
  'strict-transport-security': /max-age=31536000/,
  'x-content-type-options': /^nosniff$/,
  'referrer-policy': /^strict-origin-when-cross-origin$/,
  'permissions-policy': /camera=\(\)/,
  'content-security-policy': /frame-ancestors 'none'/,
  'cross-origin-opener-policy': /^same-origin$/,
};

test('TLS page renders and sets browser security headers', async ({ page }) => {
  const pageErrors: string[] = [];
  const failedRequests: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('requestfailed', (request) => failedRequests.push(request.url()));

  const response = await page.goto(appUrl.toString(), {
    waitUntil: 'networkidle',
  });
  expect(response?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#root')).not.toBeEmpty();

  const headers = response?.headers() ?? {};
  for (const [name, pattern] of Object.entries(requiredHeaders)) {
    expect(headers[name], name).toMatch(pattern);
  }
  expect(headers['content-security-policy']).toMatch(/object-src 'none'/);
  expect(headers['content-security-policy']).toMatch(/base-uri 'none'/);
  expect(headers['content-type']).toMatch(/text\/html;\s*charset=utf-8/i);
  expect(pageErrors).toEqual([]);
  expect(failedRequests).toEqual([]);
});

test('local fixture assets resolve to the files in public/fixtures', async ({
  request,
}) => {
  for (const path of ['/fixtures/avatar.svg', '/fixtures/article.svg']) {
    const response = await request.get(appPath(path));
    expect(response.status(), path).toBe(200);
    expect(response.headers()['content-type']).toContain('image/svg+xml');
    expect(await response.text()).toContain('<svg');
  }
});

test('HTTP redirects to TLS', async ({ request }) => {
  const response = await request.get(httpUrl.toString(), { maxRedirects: 0 });
  expect(response.status()).toBe(308);
  expect(response.headers().location).toBe('https://localhost:8443/');
});

test('unknown paths and hidden files do not return the SPA shell', async ({
  request,
}) => {
  for (const path of ['/missing.js', '/missing.css', '/.env', '/.git/config']) {
    const response = await request.get(appPath(path));
    const expectedStatus = path.startsWith('/.') ? 403 : 404;
    expect(response.status(), path).toBe(expectedStatus);
    if (!path.startsWith('/.')) {
      expect(response.headers()['content-type']).not.toMatch(/text\/html/i);
    }
  }
});

test('TRACE and unsupported mutation methods are rejected', async ({
  request,
}) => {
  for (const method of ['TRACE', 'POST', 'PUT', 'PATCH', 'DELETE']) {
    const response = await request.fetch(appPath('/'), { method });
    expect(response.status(), method).toBeGreaterThanOrEqual(400);
  }
});
