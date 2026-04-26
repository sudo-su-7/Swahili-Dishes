# ─── Stage 1: Dependencies
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force

# ─── Stage 2: Production image
FROM node:20-alpine AS runner
WORKDIR /app

# Security: run as non-root
RUN addgroup -g 1001 -S nodejs && adduser -S swahili -u 1001

# Copy dependencies and app
COPY --from=deps /app/node_modules ./node_modules
COPY --chown=swahili:nodejs . .

# Create logs directory
RUN mkdir -p logs && chown swahili:nodejs logs

# Drop root
USER swahili

EXPOSE 5000

HEALTHCHECK --interval=30s --timeout=10s --start-period=40s --retries=3 \
  CMD wget -qO- http://localhost:5000/health || exit 1

CMD ["node", "src/server.js"]
