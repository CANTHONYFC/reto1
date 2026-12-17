import 'reflect-metadata';
import { AppDataSource } from './config/database';
import { EndorseTemplateRepository } from './repositories/endorse-template.repository';
import { createServer } from './server';

const start = async (): Promise<void> => {
  await AppDataSource.initialize();
  const templateRepository = new EndorseTemplateRepository(AppDataSource);
  const server = await createServer({ templateRepository });

  await server.start();
  console.log(`API traductora de endosos ejecutándose en ${server.info.uri}`);
};

start().catch((error) => {
  console.error('Error al iniciar el servidor:', error);
  process.exit(1);
});
