import { expect, test } from '@playwright/test';

const appUrl = new URL(process.env.APP_URL ?? 'https://127.0.0.1:8443');

test('app shell renders with resolvable scripts and stylesheets', async ({
  page,
  request,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  const response = await page.goto(appUrl.toString(), {
    waitUntil: 'networkidle',
  });
  expect(response?.status()).toBe(200);
  await expect(page.locator('html')).toHaveAttribute('lang', 'en');
  await expect(page.locator('#root')).not.toBeEmpty();
  await expect(page).toHaveTitle(/\S/);
  expect(pageErrors).toEqual([]);

  // Deployment still succeeds when an emitted asset 404s, so resolve every
  // script and stylesheet the shell references.
  const assets = await page
    .locator('script[src], link[rel="stylesheet"][href]')
    .evaluateAll((nodes) =>
      nodes.map((node) =>
        node instanceof HTMLScriptElement
          ? node.src
          : (node as HTMLLinkElement).href,
      ),
    );
  expect(assets.length).toBeGreaterThan(0);
  for (const asset of assets) {
    const assetResponse = await request.get(asset);
    expect(assetResponse.status(), asset).toBe(200);
  }
});
