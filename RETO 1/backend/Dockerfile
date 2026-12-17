# Stage 1: Build & compilación TypeScript
FROM node:22.14.0-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json jest.config.js ./
COPY src ./src
COPY test ./test

RUN npm run build

# Stage 2: Etapa dedicada para ejecutar pruebas con Jest en contenedor
FROM builder AS test
CMD ["npm", "test"]

# Stage 3: Dependencias únicamente de producción
FROM node:22.14.0-alpine AS prod-deps
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# Stage 4: Imagen final liviana (solo dist + prod deps, usuario no root)
FROM node:22.14.0-alpine AS production
WORKDIR /app

ENV NODE_ENV=production

COPY --from=prod-deps --chown=node:node /app/node_modules ./node_modules
COPY --from=builder --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./package.json

USER node

EXPOSE 3000

CMD ["node", "dist/index.js"]
