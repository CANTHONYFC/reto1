import 'reflect-metadata';
import { DataSource } from 'typeorm';
import { env } from './env';
import { InitialSchemaAndRumboSeed1700000000001 } from '../migrations/1700000000001-InitialSchemaAndRumboSeed';
import { AdditionalTemplatesSeed1700000000002 } from '../migrations/1700000000002-AdditionalTemplatesSeed';
import { AddRequiredToDynamicField1700000000003 } from '../migrations/1700000000003-AddRequiredToDynamicField';
import { AddUniqueTemplateConstraints1700000000004 } from '../migrations/1700000000004-AddUniqueTemplateConstraints';
import { EndorseTemplate } from '../models/EndorseTemplate';
import { TemplateDynamicField } from '../models/TemplateDynamicField';
import { TemplateEvent } from '../models/TemplateEvent';

export const createDataSource = (): DataSource =>
  new DataSource({
    type: 'postgres',
    host: env.db.host,
    port: env.db.port,
    username: env.db.username,
    password: env.db.password,
    database: env.db.database,
    synchronize: false,
    migrationsRun: true,
    logging: false,
    connectTimeoutMS: env.db.connectTimeoutMs,
    extra: {
      statement_timeout: env.db.statementTimeoutMs,
    },
    entities: [EndorseTemplate, TemplateDynamicField, TemplateEvent],
    migrations: [
      InitialSchemaAndRumboSeed1700000000001,
      AdditionalTemplatesSeed1700000000002,
      AddRequiredToDynamicField1700000000003,
      AddUniqueTemplateConstraints1700000000004,
    ],
  });

export const AppDataSource = createDataSource();
