/* Node server for Render (and local use). Vercel uses api/index.ts instead. */
import { serve } from '@hono/node-server';
import app from '../worker/index';
import { buildEnv } from './env';

const env = await buildEnv();
const port = Number(process.env.PORT ?? 3000);

serve({
  fetch: (request) => app.fetch(request, env),
  port,
  hostname: '0.0.0.0',
});

console.log(`Rapid Mandhu server listening on http://0.0.0.0:${port}`);
