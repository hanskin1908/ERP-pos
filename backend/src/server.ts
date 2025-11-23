import env from './config/env';
import logger from './config/logger';
import app from './app';
import { connectDatabase } from './shared/prisma';
import { synchronizeAuthorization } from './shared/permissions';

const start = async (): Promise<void> => {
  try {
    await connectDatabase();
    await synchronizeAuthorization();

    app.listen(env.PORT, env.HOST, () => {
      logger.info(`ERP backend running on http://${env.HOST}:${env.PORT}`);
    });
  } catch (error) {
    logger.error({ error }, 'Failed to start server');
    process.exit(1);
  }
};

start();
