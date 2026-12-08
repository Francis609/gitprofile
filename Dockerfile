# Development target with bind-mounted source and container-owned dependencies.
FROM node:22-alpine AS development
WORKDIR /app
RUN npm install --global npm@latest \
  && chown -R node:node /usr/local/lib/node_modules/npm /usr/local/bin/npm \
  && chown node:node /app
COPY --chown=node:node package.json package-lock.json .npmrc ./
USER node
RUN npm ci
COPY --chown=node:node . .
USER root
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx \
  && chown -R node:node /app/node_modules
USER node
EXPOSE 5173
CMD ["node", "node_modules/vite/bin/vite.js", "--mode", "development", "--host", "0.0.0.0"]

# Minimal server-side E2B API; the API key is injected at runtime only.
FROM node:22-alpine AS e2b-api
WORKDIR /app
ENV NODE_ENV=production E2B_API_PORT=3001
COPY package.json package-lock.json .npmrc ./
RUN npm ci --omit=dev \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
COPY e2b-api.mjs e2b-quota.mjs ./
USER node
EXPOSE 3001
CMD ["node", "e2b-api.mjs"]

# Compile a selected Vite mode into static assets.
FROM node:22-alpine AS builder
WORKDIR /app
RUN npm install --global npm@latest \
  && chown -R node:node /usr/local/lib/node_modules/npm /usr/local/bin/npm \
  && chown node:node /app
COPY --chown=node:node package.json package-lock.json .npmrc ./
USER node
RUN npm ci
COPY --chown=node:node . .
ARG BUILD_MODE=production
ARG VITE_SENTRY_DSN
ENV VITE_SENTRY_DSN=${VITE_SENTRY_DSN}
RUN npm run build -- --mode ${BUILD_MODE}
USER root
RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

# Small local static server for staging/production-like preview.
FROM nginxinc/nginx-unprivileged:alpine AS runtime
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

FROM nginxinc/nginx-unprivileged:alpine AS runtime-tls
USER root
RUN apk upgrade --no-cache
USER 101
COPY nginx.tls.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html
EXPOSE 8080 8443
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget --no-check-certificate -q -O /dev/null https://127.0.0.1:8443/healthz || exit 1
