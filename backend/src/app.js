// Builds the Express app. The database and auth provider are passed in, so tests can use
// a temporary PostgreSQL server and a stand-in for Supabase Auth.
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createRouter } from './routes/index.js';
import { errorHandler } from './middleware/errorHandler.js';

export function createApp({ db, auth, config }) {
  const app = express();
  app.set('trust proxy', 1); // Render sits in front, so rate limits see the real address
  app.use(helmet());
  app.use(
    cors({
      // only the configured frontend addresses may read responses in a browser
      origin: config.frontendOrigins,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
      allowedHeaders: ['Authorization', 'Content-Type', 'Accept-Language'],
    }),
  );
  app.use(express.json({ limit: '50kb' }));
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store'); // responses contain private data
    next();
  });

  app.use('/api', createRouter({ db, auth, config }));
  app.use((req, res) => res.status(404).json({ error: { code: 'NOT_FOUND', message: 'No such endpoint.' } }));
  app.use(errorHandler);
  return app;
}
