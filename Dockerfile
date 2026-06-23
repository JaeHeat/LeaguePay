# syntax=docker/dockerfile:1
# LeaguePay production image. Builds the client (vite) + server (esbuild bundle) in a full-deps
# stage, then ships a slim runtime stage with production deps only. Used by Railway (railway.json
# points the builder here) and works on any Docker host (Render, Fly.io, a VPS, etc.).

# ---------- Build stage: full deps, compile client + server ----------
FROM node:20-slim AS build
WORKDIR /app

# Install ALL deps (incl. dev) — vite/esbuild/tsx are needed at build time.
COPY package.json package-lock.json ./
RUN npm ci

# Build: vite (client -> dist/public) + esbuild (server -> dist/index.cjs)
COPY . .
RUN npm run build

# ---------- Runtime stage: prod deps only + built artifacts ----------
FROM node:20-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production

# Production dependencies only. Verified safe: every module the server bundle require()s at runtime
# is in `dependencies` (the build externalizes non-allowlisted deps; only 5 are needed at runtime).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Built client (dist/public) + bundled server (dist/index.cjs).
COPY --from=build /app/dist ./dist

# Railway and most hosts inject $PORT; the server reads process.env.PORT (defaults to 5000).
EXPOSE 5000

# Container-level liveness probe (Railway uses its own healthcheckPath in railway.json; this covers
# every other Docker host). Hits the DB-independent /healthz endpoint.
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5000)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "dist/index.cjs"]
