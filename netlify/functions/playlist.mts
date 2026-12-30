import type { Config, Context } from '@netlify/functions';
import { handlePlaylist } from '../../server/handler.ts';

export default (request: Request, context: Context): Promise<Response> =>
  handlePlaylist(request, context.params.id ?? '', { apiKey: process.env.YOUTUBE_API_KEY });

export const config: Config = {
  path: '/api/playlist/:id',
  method: 'GET',
  // Per visitor. One rule per address is what every Netlify plan supports.
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
