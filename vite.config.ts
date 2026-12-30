import { defineConfig } from 'vitest/config';
import { localApi } from './dev/local-api.ts';

const address = { host: '127.0.0.1', port: 4393, strictPort: true };

export default defineConfig(({ mode }) => ({
  plugins: [localApi(mode)],
  server: address,
  preview: address,
  build: {
    target: 'baseline-widely-available',
    // Small images stay files, because data: fonts are not allowed by the site's policy
    assetsInlineLimit: 0,
    rolldownOptions: { input: ['index.html', 'privacy.html'] },
  },
  test: { include: ['tests/**/*.test.ts'] },
}));
