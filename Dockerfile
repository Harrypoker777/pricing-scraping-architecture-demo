FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
COPY packages/shared/package.json packages/shared/package.json
COPY apps/worker/package.json apps/worker/package.json
RUN npm ci
COPY tsconfig.json ./
COPY packages/shared packages/shared
COPY apps/worker apps/worker
RUN npm run build

FROM node:22-alpine AS runtime
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /app/apps/worker/dist ./dist
USER node
CMD ["node", "dist/index.js"]
