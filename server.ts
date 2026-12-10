import express from 'express';
import { createServer as createViteServer } from 'vite';
import http from 'http';
import path from 'path';
import { apiRouter } from './src/server/api';
import { runAutoMigration, purgeOldActivityLogs } from './src/server/db';

async function start() {
  const app = express();
  const PORT_BRIDGE = Number(process.env.PORT || 3000);
  const PORT_SECONDARY = 3001;

  // Middleware parsers for JSON and URL-encoded forms (supporting batch imports up to 50MB)
  app.use(express.json({ limit: '50mb' }));
  app.use(express.urlencoded({ extended: true, limit: '50mb' }));

  // Mount API Router before Vite middleware to ensure API routes are handled cleanly
  app.use('/api', apiRouter);

  // Auto-migration on startup: ensures PostgreSQL schema exists if DB is available
  runAutoMigration()
    .then((res) => {
      if (res.success) {
        console.log('[AccWork] PostgreSQL auto-migration thành công:', res.tablesCreated.length, 'bảng.');
      } else {
        console.warn('[AccWork] PostgreSQL chưa kết nối, tự động kích hoạt Kho lưu trữ nội bộ cục bộ (Local Persistent Store).');
      }
    })
    .catch((err) => console.warn('[AccWork] Auto-migration exception:', err.message));

  // Purge old activity logs older than 3 months on startup and every 24 hours
  purgeOldActivityLogs(3).catch(() => {});
  setInterval(() => {
    purgeOldActivityLogs(3).catch((err) => {
      console.warn('[AccWork Periodic Log Purge Error]:', err.message);
    });
  }, 24 * 60 * 60 * 1000);

  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(import.meta.dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  // Primary server on Port 3000 (AI Studio Preview standard port)
  const server3000 = http.createServer(app);
  server3000.listen(PORT_BRIDGE, '0.0.0.0', () => {
    console.log(`[AccWork] Hệ thống đang phục vụ trên cổng chính ${PORT_BRIDGE}: http://localhost:${PORT_BRIDGE}`);
  });

  // Optional secondary listener on Port 3001 if available
  if (PORT_BRIDGE !== PORT_SECONDARY) {
    const server3001 = http.createServer(app);
    server3001.on('error', () => {
      // Ignore if 3001 is unavailable in restricted sandbox environments
    });
    server3001.listen(PORT_SECONDARY, '0.0.0.0', () => {
      console.log(`[AccWork] Cổng kết nối phụ ${PORT_SECONDARY} đã kích hoạt sẵn sàng.`);
    });
  }
}

start().catch((err) => {
  console.error('[AccWork] Lỗi khởi động máy chủ:', err);
  process.exit(1);
});
