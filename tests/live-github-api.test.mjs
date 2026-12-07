import { expect, test } from 'vitest';

const enabled = process.env.RUN_LIVE_API_TESTS === 'true';
const username = process.env.LIVE_GITHUB_USERNAME;
const describeLive = enabled ? test : test.skip;

if (enabled && !username) {
  throw new Error(
    'Set LIVE_GITHUB_USERNAME when RUN_LIVE_API_TESTS=true; use a public GitHub username.',
  );
}

describeLive(
  'live GitHub public API',
  async () => {
    const response = await fetch(
      `https://api.github.com/users/${encodeURIComponent(username)}`,
      {
        headers: {
          Accept: 'application/vnd.github+json',
          'User-Agent': 'gitprofile-live-api-tests',
        },
        signal: AbortSignal.timeout(15_000),
      },
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toContain('application/json');
    const profile = await response.json();
    expect(profile.login?.toLowerCase()).toBe(username.toLowerCase());
    expect(profile.html_url).toBe(`https://github.com/${profile.login}`);
  },
  20_000,
);
