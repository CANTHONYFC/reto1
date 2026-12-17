import path from 'path';
import dotenv from 'dotenv';

// Carga .env desde la raíz del proyecto y permite sobreescribir con backend/.env si existe
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env'), override: true });

export interface AuthConfig {
  jwtSecret: string;
  jwtExpiresInSec: number;
  user: string;
  password: string;
}

export interface EnvConfig {
  port: number;
  host: string;
  corsOrigin: string;
  corsOrigins: string[];
  auth: AuthConfig;
  db: {
    host: string;
    port: number;
    username: string;
    password: string;
    database: string;
    connectTimeoutMs: number;
    statementTimeoutMs: number;
  };
}

const rawCorsOrigin = process.env.CORS_ORIGIN ?? 'http://localhost:5173';
const parsedCorsOrigins = rawCorsOrigin
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

export const env: EnvConfig = {
  port: Number(process.env.PORT ?? 3000),
  host: process.env.HOST ?? '0.0.0.0',
  corsOrigin: rawCorsOrigin,
  corsOrigins:
    parsedCorsOrigins.length > 0 ? parsedCorsOrigins : ['http://localhost:5173'],
  auth: {
    jwtSecret: process.env.JWT_SECRET ?? '',
    jwtExpiresInSec: Number(process.env.JWT_EXPIRES_IN_SEC ?? 3600),
    user: process.env.AUTH_USER ?? '',
    password: process.env.AUTH_PASSWORD ?? '',
  },
  db: {
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    username: process.env.DB_USER ?? 'postgres',
    password: process.env.DB_PASSWORD ?? '',
    database: process.env.DB_NAME ?? 'endosos',
    connectTimeoutMs: Number(process.env.DB_CONNECT_TIMEOUT_MS ?? 5000),
    statementTimeoutMs: Number(process.env.DB_STATEMENT_TIMEOUT_MS ?? 5000),
  },
};
