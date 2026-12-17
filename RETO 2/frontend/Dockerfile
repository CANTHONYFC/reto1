# Stage 1: Build de React + Vite
FROM node:22.14.0-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

ARG VITE_API_URL=
ENV VITE_API_URL=${VITE_API_URL}

COPY index.html tsconfig.json vite.config.ts ./
COPY src ./src

RUN npm run build

# Stage 2: Servidor estático Nginx alpine + reverse proxy /v1 -> rutas-backend:8081
FROM nginx:1.27.4-alpine AS production

COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80

CMD ["nginx", "-g", "daemon off;"]
