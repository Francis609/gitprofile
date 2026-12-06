import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import CONFIG from './gitprofile.config.ts';
import { createHtmlPlugin } from 'vite-plugin-html';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const offlineMock =
    env.VITE_OFFLINE_MOCK === 'true' ||
    mode === 'staging' ||
    mode === 'production';
  const isGithubPagesBuild = mode === 'github-pages';
  const localTls = env.LOCAL_TLS === 'true';
  const offlinePlugin: Plugin = {
    name: 'local-offline-mocks',
    configureServer(server) {
      if (!offlineMock) return;
      server.middlewares.use('/api/github/users', (_request, response) => {
        response.setHeader('Content-Type', 'application/json');
        response.end(
          JSON.stringify({
            avatar_url: '/fixtures/avatar.svg',
            name: 'Local Demo Profile',
            bio: 'Offline development fixture',
            location: 'Local machine',
            company: 'Local development',
            public_repos: 2,
          }),
        );
      });
      server.middlewares.use(
        '/api/github/search/repositories',
        (_request, response) => {
          response.setHeader('Content-Type', 'application/json');
          response.end(JSON.stringify({ items: [] }));
        },
      );
      server.middlewares.use('/api/blog', (_request, response) => {
        response.setHeader('Content-Type', 'application/json');
        response.end(JSON.stringify([]));
      });
    },
  };
  const enablePwa = mode === 'production' || isGithubPagesBuild;

  return {
    base: isGithubPagesBuild ? CONFIG.base || '/' : '/',
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'react',
                test: /node_modules[\\/]react(?:-dom)?[\\/]/,
                priority: 2,
              },
              {
                name: 'vendor',
                test: /node_modules[\\/]/,
                maxSize: 400 * 1024,
              },
            ],
          },
        },
      },
    },
    plugins: [
      offlinePlugin,
      react(),
      createHtmlPlugin({
        inject: {
          data: {
            metaTitle: CONFIG.seo.title,
            metaDescription: CONFIG.seo.description,
            metaImageURL: CONFIG.seo.imageURL,
            googleAnalyticsScript:
              !offlineMock && CONFIG.googleAnalytics.id
                ? `<!-- Global site tag (gtag.js) - Google Analytics -->
<script async src="https://www.googletagmanager.com/gtag/js?id=${CONFIG.googleAnalytics.id}"></script>
<script>
  window.dataLayer = window.dataLayer || [];
  function gtag(){dataLayer.push(arguments);}
  gtag('js', new Date());
  gtag('config', '${CONFIG.googleAnalytics.id}');
</script>`
                : '',
          },
        },
      }),
      ...(enablePwa && CONFIG.enablePWA
        ? [
            VitePWA({
              registerType: 'autoUpdate',
              workbox: {
                navigateFallback: undefined,
              },
              includeAssets: ['logo.png'],
              manifest: {
                name: 'Portfolio',
                short_name: 'Portfolio',
                description: 'Personal Portfolio',
                icons: [
                  {
                    src: 'logo.png',
                    sizes: '64x64 32x32 24x24 16x16 192x192 512x512',
                    type: 'image/png',
                  },
                ],
              },
            }),
          ]
        : []),
    ],
    define: {
      CONFIG: CONFIG,
      'import.meta.env.VITE_OFFLINE_MOCK': JSON.stringify(offlineMock),
    },
    server: localTls
      ? {
          host: '0.0.0.0',
          https: {
            key: readFileSync('/certs/localhost-key.pem'),
            cert: readFileSync('/certs/localhost.pem'),
          },
        }
      : undefined,
  };
});
