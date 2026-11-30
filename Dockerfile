FROM node:22-slim AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM deps AS build
ARG NEXT_PUBLIC_TERMINAL_URL=/ws/terminal
ENV NEXT_PUBLIC_TERMINAL_URL=$NEXT_PUBLIC_TERMINAL_URL NEXT_TELEMETRY_DISABLED=1
COPY . .
RUN npm run build

# Web / API server
FROM node:22-slim AS web
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]

# Worker (backups, restores, scheduler, monitoring) and terminal gateway share this image
FROM deps AS worker
WORKDIR /app
ENV NODE_ENV=production
COPY . .
USER node
CMD ["npx", "tsx", "worker/index.ts"]
