# Stage 1: Build Vite + TypeScript + Phaser bundle
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json vite.config.ts index.html ./
COPY src ./src
ARG APP_VERSION=v0-docker
ENV APP_VERSION=${APP_VERSION}
RUN npm run build

# Stage 2: Serve static assets with Nginx
FROM nginx:alpine AS runner
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
