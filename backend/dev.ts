import 'dotenv/config';
import path from 'node:path';
import express from 'express';
import { createApiApp } from './app.ts';

async function start(): Promise<void> {
  const app = createApiApp();

  if (process.env.NODE_ENV !== 'production') {
    const { createServer } = await import('vite');
    const vite = await createServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: 'spa',
    });
    // Vite 8's dev client still invokes transport.connect() when hmr/ws are false,
    // and plugins (such as vite-plugin-pwa) still call import.meta.hot.send().
    // Skip the HMR WebSocket handshake and turn unconnected send/invoke calls
    // into clean no-ops so the preview does not throw HMR transport errors.
    app.get('/@vite/client', async (_req, res, next) => {
      try {
        const result = await vite.transformRequest('/@vite/client');
        if (!result) {
          next();
          return;
        }
        const code = result.code
          .replace(
            'transport.connect(createHMRHandler(handleMessage));',
            '/* HMR WebSocket disabled in middleware mode */',
          )
          .replace(
            /else\s+throw\s+new\s+SendBeforeConnectError\("send was called before connect"\);/g,
            'else return;',
          )
          .replace(
            /else\s+throw\s+new\s+SendBeforeConnectError\("invoke was called before connect"\);/g,
            'else return;',
          );
        res.type('application/javascript').send(code);
      } catch (error) {
        next(error);
      }
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) =>
      res.sendFile(path.join(distPath, 'index.html')),
    );
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`MAIS CÍLIOS: http://localhost:${port}`);
  });
}

start().catch((error) => {
  console.error('Não foi possível iniciar o servidor:', error);
  process.exitCode = 1;
});
