import { expect, test } from 'vitest';
import { chromium } from '@playwright/test';

const services = [
  ['dev', process.env.DEV_URL ?? 'http://127.0.0.1:5173/'],
  ['staging', process.env.STAGING_URL ?? 'https://127.0.0.1:8444/'],
  ['prod', process.env.PROD_URL ?? 'https://127.0.0.1:8443/'],
];

test.each(services)('%s responds with a rendered HTML page', async (service, url) => {
  const browser = await chromium.launch({ args: ['--ignore-certificate-errors'] });
  const page = await browser.newPage({
    ignoreHTTPSErrors: true,
    serviceWorkers: 'block',
  });
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));

  try {
    const response = await page.goto(url, { waitUntil: 'networkidle' });
    expect(response?.status(), `${service} response status`).toBe(200);
    expect(response?.headers()['content-type']).toMatch(/^text\/html(?:;|$)/i);
    expect(await page.locator('html').getAttribute('lang')).toBe('en');
    expect(await page.locator('#root').count()).toBe(1);
    expect(await page.locator('#root').evaluate((root) => root.children.length)).toBeGreaterThan(0);
    expect(errors, `${service} browser errors`).toEqual([]);
  } finally {
    await browser.close();
  }
}, 30000);
