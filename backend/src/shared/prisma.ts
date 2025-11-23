import { PrismaClient } from '@prisma/client';

import logger from '../config/logger';

export const prisma = new PrismaClient({
  log: ['warn', 'error']
});

export const connectDatabase = async (): Promise<void> => {
  try {
    await prisma.$connect();
    logger.info('Database connection established');
  } catch (error) {
    logger.error({ error }, 'Failed to connect to database');
    throw error;
  }
};

export const disconnectDatabase = async (): Promise<void> => {
  await prisma.$disconnect();
};
