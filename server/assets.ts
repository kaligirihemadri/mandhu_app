/* Serves the built frontend (dist/) for the Node server used on Vercel and Render. */
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';

const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.txt': 'text/plain; charset=utf-8',
};

async function readIfFile(file: string): Promise<Buffer | null> {
  try {
    const info = await stat(file);
    if (!info.isFile()) return null;
    return await readFile(file);
  } catch {
    return null;
  }
}

export function createLocalAssets(root = process.cwd()) {
  const distDir = path.resolve(root, 'dist');

  return {
    async fetch(request: Request): Promise<Response> {
      const url = new URL(request.url);
      let pathname = '/';
      try {
        pathname = decodeURIComponent(url.pathname);
      } catch {
        pathname = '/';
      }

      const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const candidate = path.join(distDir, safePath);
      if (!candidate.startsWith(distDir + path.sep)) return new Response('Not found', { status: 404 });

      const cacheControl = pathname.startsWith('/assets/')
        ? 'public, max-age=31536000, immutable'
        : 'no-cache';

      const direct = await readIfFile(candidate);
      if (direct) {
        const type = MIME[path.extname(candidate).toLowerCase()] ?? 'application/octet-stream';
        return new Response(direct, { headers: { 'Content-Type': type, 'Cache-Control': cacheControl } });
      }

      // Single page app: routes like /shop or /track/ord-1 return index.html.
      const hasExtension = path.extname(pathname) !== '';
      if (!hasExtension) {
        const html = await readIfFile(path.join(distDir, 'index.html'));
        if (html) {
          return new Response(html, { headers: { 'Content-Type': MIME['.html'], 'Cache-Control': 'no-cache' } });
        }
      }
      return new Response('Not found', { status: 404 });
    },
  };
}
