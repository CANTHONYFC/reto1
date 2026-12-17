import Hapi, { Server } from '@hapi/hapi';
import Inert from '@hapi/inert';
import Jwt from '@hapi/jwt';
import Vision from '@hapi/vision';
import HapiSwagger from 'hapi-swagger';
import { AuthConfig, env } from './config/env';
import {
  createErrorPreResponseHandler,
  ErrorLogger,
} from './config/error-handler';
import {
  HEALTH_SWAGGER,
  SWAGGER_INFO,
  SWAGGER_SECURITY,
} from './constants/swagger';
import { AuthController } from './controllers/auth.controller';
import { EndorseController } from './controllers/endorse.controller';
import { TemplateController } from './controllers/template.controller';
import { EndorseMapper } from './mappers/endorse.mapper';
import { TemplateMapper } from './mappers/template.mapper';
import { ITemplateManager } from './repositories/template-repository.interface';
import { createAuthRoutes } from './routes/auth.routes';
import { createEndorseRoutes } from './routes/endorse.routes';
import { createTemplateRoutes } from './routes/template.routes';
import { AuthService } from './services/auth.service';
import { EndorseService } from './services/endorse.service';
import { TemplateService } from './services/template.service';

export interface CreateServerOptions {
  templateRepository: ITemplateManager;
  port?: number;
  host?: string;
  corsOrigin?: string;
  corsOrigins?: string[];
  authConfig?: AuthConfig;
  errorLogger?: ErrorLogger;
}

export const createServer = async (
  options: CreateServerOptions,
): Promise<Server> => {
  const authConfig = options.authConfig ?? env.auth;
  const corsOrigins =
    options.corsOrigins ??
    (options.corsOrigin ? [options.corsOrigin] : env.corsOrigins);

  const server = Hapi.server({
    port: options.port ?? env.port,
    host: options.host ?? env.host,
    routes: {
      cors: {
        origin: corsOrigins,
        headers: ['Accept', 'Authorization', 'Content-Type'],
        additionalHeaders: ['X-Requested-With'],
      },
    },
  });

  await server.register(Jwt);
  server.auth.strategy('jwt', 'jwt', {
    keys: authConfig.jwtSecret,
    verify: {
      aud: false,
      iss: false,
      sub: false,
      exp: true,
      timeSkewSec: 15,
    },
    validate: (artifacts) => ({
      isValid: true,
      credentials: { user: artifacts.decoded.payload.user },
    }),
  });
  server.auth.default('jwt');

  const swaggerOptions: HapiSwagger.RegisterOptions = {
    info: { ...SWAGGER_INFO },
    documentationPath: '/documentation',
    grouping: 'tags',
    auth: false,
    securityDefinitions: SWAGGER_SECURITY.securityDefinitions,
    security: SWAGGER_SECURITY.security,
  };

  await server.register(Inert);
  await server.register(Vision);
  await server.register({
    plugin: HapiSwagger,
    options: swaggerOptions,
  });

  server.ext(
    'onPreResponse',
    createErrorPreResponseHandler(options.errorLogger),
  );

  const authService = new AuthService(authConfig);
  const authController = new AuthController(authService);

  const endorseMapper = new EndorseMapper();
  const endorseService = new EndorseService(
    options.templateRepository,
    endorseMapper,
  );
  const endorseController = new EndorseController(endorseService);

  const templateMapper = new TemplateMapper();
  const templateService = new TemplateService(
    options.templateRepository,
    templateMapper,
  );
  const templateController = new TemplateController(templateService);

  server.route([
    {
      method: 'GET',
      path: '/health',
      options: {
        auth: false,
        tags: [...HEALTH_SWAGGER.tags],
        description: HEALTH_SWAGGER.description,
        plugins: {
          'hapi-swagger': {
            security: [],
          },
        },
      },
      handler: () => ({ status: 'ok' }),
    },
    ...createAuthRoutes(authController),
    ...createEndorseRoutes(endorseController),
    ...createTemplateRoutes(templateController),
  ]);

  await server.initialize();
  return server;
};
