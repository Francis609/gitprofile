import { readFileSync } from 'node:fs';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { createHtmlPlugin } from 'vite-plugin-html';
import { detectProjectSkills } from './scripts/detect-project-skills.mjs';
import CONFIG from './gitprofile.config.ts';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const offlineMock = env.VITE_OFFLINE_MOCK === 'true';
  const isGithubPagesBuild = mode === 'github-pages';
  const localTls = env.LOCAL_TLS === 'true';
  const enablePwa = mode === 'production' || isGithubPagesBuild;

  return {
    base: isGithubPagesBuild ? CONFIG.base || '/' : '/',
    define: {
      CONFIG: {
        ...CONFIG,
        skills: [...new Set([...CONFIG.skills, ...detectProjectSkills()])],
      },
      'import.meta.env.VITE_OFFLINE_MOCK': JSON.stringify(offlineMock),
    },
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
    server: {
      host: '0.0.0.0',
      proxy: {
        '/api': {
          target: `http://${process.env.E2B_API_HOST || '127.0.0.1'}:3001`,
          changeOrigin: true,
          ...(env.E2B_API_ACCESS_TOKEN
            ? {
                headers: {
                  Authorization: `Bearer ${env.E2B_API_ACCESS_TOKEN}`,
                },
                configure: (proxy) => {
                  proxy.on('proxyReq', (proxyRequest, request) => {
                    proxyRequest.setHeader(
                      'X-E2B-Client-IP',
                      request.socket.remoteAddress || 'unknown',
                    );
                  });
                },
              }
            : {}),
        },
      },
      ...(localTls
        ? {
            https: {
              key: readFileSync('/certs/localhost-key.pem'),
              cert: readFileSync('/certs/localhost.pem'),
            },
          }
        : {}),
    },
  };
});
