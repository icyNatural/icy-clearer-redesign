// The entire author Vite surface is local, including HTML, media and module URLs.
const loopback = new Set(['127.0.0.1', '::1', '::ffff:127.0.0.1']);
const safeHosts = new Set(['localhost', '127.0.0.1', '[::1]']);

export function authorBoundary(author) {
  return {
    name: 'icy-development-boundary',
    enforce: 'pre',
    apply: 'serve',
    config(_, { mode }) {
      if ((mode === 'author') !== author) throw new Error('Start Studio with npm run edit.');
      return { server: { host: '127.0.0.1', strictPort: true, cors: false } };
    },
    configureServer(server) {
      if (server.config.server.host !== '127.0.0.1') throw new Error('The development server must bind to 127.0.0.1.');
      server.middlewares.use((req, res, next) => {
        let hostname;
        try { hostname = new URL('http://' + req.headers.host).hostname; } catch {}
        const origin = 'http://' + req.headers.host;
        const site = req.headers['sec-fetch-site'];
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        res.setHeader('X-Robots-Tag', 'noindex, nofollow, noarchive');
        res.setHeader('Referrer-Policy', 'same-origin');
        if (!loopback.has(req.socket.remoteAddress) || !safeHosts.has(hostname) ||
            req.headers.forwarded || req.headers['x-forwarded-for'] || req.headers['x-forwarded-host'] || req.headers['x-forwarded-proto'] ||
            req.headers['tailscale-user-login'] ||
            (req.headers.origin && req.headers.origin !== origin) ||
            (site && site !== 'same-origin' && site !== 'none')) {
          res.writeHead(403);
          res.end('This development server is available from this computer.');
          return;
        }
        next();
      });
    },
  };
}
