import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import env from './config/env';
import logger from './config/logger';
import { errorHandler } from './middleware/errorHandler';
import modulesRouter from './modules';

const app = express();

app.set('trust proxy', true);

app.use(helmet());
app.use(
  cors({
    origin: env.NODE_ENV === 'development' ? '*' : undefined,
    credentials: true
  })
);
app.use(express.json({ limit: '1mb' }));

app.use((req, _res, next) => {
  logger.debug({ method: req.method, url: req.url }, 'Incoming request');
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api', modulesRouter);

app.use(errorHandler);

export default app;
