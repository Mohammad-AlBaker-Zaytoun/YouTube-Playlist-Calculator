import { readFileSync } from 'node:fs';
import type { ServerResponse } from 'node:http';
import { loadEnv, type Connect, type Plugin } from 'vite';
import { handlePlaylist, type HandlerOptions } from '../server/handler.ts';
import { createFakeYouTube } from './fake-youtube.ts';

const PREFIX = '/api/playlist/';

/** The same Content-Security-Policy the live site sends, so preview shows what it would block. */
function contentSecurityPolicy(): string {
  const file = readFileSync(new URL('../netlify.toml', import.meta.url), 'utf8');
  return /Content-Security-Policy = "([^"]+)"/.exec(file)?.[1] ?? '';
}

/** Serves /api/playlist/:id in `vite` and `vite preview`, with the code the live function runs. */
export function localApi(mode: string): Plugin {
  const options: HandlerOptions =
    mode === 'fake'
      ? { apiKey: 'fake-key', fetch: createFakeYouTube({ latencyMs: 60 }).fetch }
      : { apiKey: loadEnv(mode, process.cwd(), 'YOUTUBE_').YOUTUBE_API_KEY };

  async function respond(url: string, method: string, res: ServerResponse) {
    const request = new Request(new URL(url, 'http://127.0.0.1'), { method });
    const id = decodeURIComponent(new URL(request.url).pathname.slice(PREFIX.length));
    const response = await handlePlaylist(request, id, options);
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(await response.text());
  }

  const middleware: Connect.NextHandleFunction = (req, res, next) => {
    if (!req.url?.startsWith(PREFIX)) {
      next();
      return;
    }
    respond(req.url, req.method ?? 'GET', res).catch(next);
  };

  return {
    name: 'local-api',
    configureServer: (server) => {
      server.middlewares.use(middleware);
    },
    configurePreviewServer: (server) => {
      const policy = contentSecurityPolicy();
      server.middlewares.use((_req, res, next) => {
        res.setHeader('Content-Security-Policy', policy);
        next();
      });
      server.middlewares.use(middleware);
    },
  };
}
