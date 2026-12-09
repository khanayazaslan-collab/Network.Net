FROM node:22-bookworm-slim AS build
WORKDIR /app
ARG EXPO_PUBLIC_TURNSTILE_SITE_KEY=
ENV EXPO_PUBLIC_TURNSTILE_SITE_KEY=$EXPO_PUBLIC_TURNSTILE_SITE_KEY
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build

FROM node:22-bookworm-slim AS runtime
ENV NODE_ENV=production PORT=3000
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@9.12.0 --activate
COPY package.json pnpm-lock.yaml ./
RUN pnpm install --prod --frozen-lockfile
COPY --from=build /app/dist ./dist
COPY --from=build /app/web-dist ./web-dist
COPY --from=build /app/drizzle ./drizzle
COPY --from=build /app/drizzle.config.ts ./drizzle.config.ts
RUN mkdir -p /app/data/storage && chown -R node:node /app/data
# Sağlık kontrolü: /api/health yanıt vermezse konteyner "unhealthy" olur.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
USER node
EXPOSE 3000
CMD ["sh", "-c", "npm run db:migrate && exec node dist/index.js"]
