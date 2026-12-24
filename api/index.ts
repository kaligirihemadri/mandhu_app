/*
 * Vercel serverless entry point. All /api/* requests go here (see vercel.json).
 * Static files and the single page app are served by Vercel from dist/.
 */
import { getRequestListener } from '@hono/node-server';
import app from '../worker/index';
import { buildEnv } from '../server/env';

const listener = getRequestListener(async (request) => {
  const env = await buildEnv();
  return app.fetch(request, env);
});

export default listener;
