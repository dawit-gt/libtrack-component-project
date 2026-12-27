# Stage 1: Install dependencies
FROM node:20-alpine AS deps
WORKDIR /app

COPY package*.json ./
RUN npm install

# Stage 2: Build Next.js standalone app
FROM node:20-alpine AS builder
WORKDIR /app

ARG NEXT_PUBLIC_AUTH_URL=http://localhost:3001
ARG NEXT_PUBLIC_CATALOGUE_URL=http://localhost:3002
ARG NEXT_PUBLIC_BORROWING_URL=http://localhost:3003
ARG NEXT_PUBLIC_NOTIFICATION_URL=http://localhost:3004
ARG NEXT_PUBLIC_REPORTS_URL=http://localhost:3005

ENV NEXT_PUBLIC_AUTH_URL=$NEXT_PUBLIC_AUTH_URL
ENV NEXT_PUBLIC_CATALOGUE_URL=$NEXT_PUBLIC_CATALOGUE_URL
ENV NEXT_PUBLIC_BORROWING_URL=$NEXT_PUBLIC_BORROWING_URL
ENV NEXT_PUBLIC_NOTIFICATION_URL=$NEXT_PUBLIC_NOTIFICATION_URL
ENV NEXT_PUBLIC_REPORTS_URL=$NEXT_PUBLIC_REPORTS_URL
ENV NEXT_TELEMETRY_DISABLED=1

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

# Stage 3: Production runner
FROM node:20-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=3000
ENV HOSTNAME=0.0.0.0

RUN addgroup --system --gid 1001 nodejs && adduser --system --uid 1001 nextjs

COPY --from=builder --chown=nextjs:nodejs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nodejs /app/.next/static ./.next/static

USER nextjs

EXPOSE 3000

CMD ["node", "server.js"]
