import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
// Astro dev does not resolve public-directory indexes. Static hosts do.
export function gamingRoute() {
  const middleware = server => {
    server.middlewares.use((request, response, next) => {
      const url = new URL(request.url, 'http://localhost');
      if (url.pathname === '/gaming') {
        response.writeHead(302, { Location: '/gaming/' + url.search });
        response.end();
        return;
      }
      if (url.pathname === '/gaming/') {
        readFile(resolve(server.config.publicDir, 'gaming/index.html')).then(html => {
          response.setHeader('Content-Type', 'text/html; charset=utf-8');
          response.end(html);
        }).catch(next);
        return;
      }
      next();
    });
  };
  return { name: 'gaming-static-index', enforce: 'post', apply: 'serve', configureServer: middleware };
}
