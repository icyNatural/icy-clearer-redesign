import { defineConfig } from 'astro/config';
import { localAuthor } from './tools/local-author.mjs';
import { gamingRoute } from './tools/gaming-route.mjs';
import { horizonAuthor } from './tools/horizon-author.mjs';
import { authorBoundary } from './tools/studio-boundary.mjs';
import { publicAssets } from './tools/public-assets.mjs';

const author = process.env.ICY_AUTHOR_SESSION === '1';

export default defineConfig({
  site: 'https://icy-clear-spark.lovable.app',
  build: { format: 'file' },
  trailingSlash: 'ignore',
  server: { host: '127.0.0.1' },
  integrations: [publicAssets(author)],
  vite: { plugins: [authorBoundary(author), gamingRoute(), localAuthor(), horizonAuthor()] },
});
