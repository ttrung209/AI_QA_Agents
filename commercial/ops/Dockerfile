FROM node:22-bookworm-slim

ENV NEXT_TELEMETRY_DISABLED=1 \
    PLAYWRIGHT_BROWSERS_PATH=/opt/qa-playwright
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci && npx playwright install --with-deps chromium \
    && install -d -m 0700 -o node -g node /data \
    && chmod -R a+rX /opt/qa-playwright

COPY --chown=node:node . .
RUN chown node:node /app
USER node
RUN npm run build

ENV NODE_ENV=production
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
