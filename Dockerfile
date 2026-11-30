# syntax=docker/dockerfile:1

FROM node:20-alpine AS build

WORKDIR /app

RUN npm install -g pnpm@10.11.0

COPY package.json pnpm-lock.yaml ./
RUN pnpm install --frozen-lockfile

COPY . .

# 允许在构建时覆盖接口前缀（Vite 在打包时注入）
ARG VITE_API_BASE_URL=/api/v1
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

RUN pnpm build

FROM nginx:1.27-alpine AS runtime

# API_UPSTREAM 默认与 ai-knowledge-deploy 的 compose 服务名保持一致；运行时可通过环境变量覆盖。
# NGINX_ENVSUBST_FILTER 限定只替换 API_UPSTREAM，避免误处理 nginx 自身的 $host 等变量。
ENV API_UPSTREAM=server:8080 \
    NGINX_ENVSUBST_FILTER=^API_UPSTREAM

# 官方 nginx 镜像会在启动时用 envsubst 渲染 /etc/nginx/templates/*.template 到 conf.d
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1

CMD ["nginx", "-g", "daemon off;"]
