FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json ./
COPY src/ ./src/
RUN npm run build

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8787
COPY --chown=root:root --chmod=0444 package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build --chown=root:root --chmod=0755 /app/lib/ ./lib/
RUN find lib -type d -exec chmod 755 {} + && find lib -type f -exec chmod 644 {} +
USER node
CMD ["node", "lib/server.js"]
