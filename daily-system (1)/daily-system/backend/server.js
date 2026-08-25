'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');

const { attachHelpers, readBody, parseUrl } = require('./lib/router');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const dailyRoutes = require('./routes/dailies');
const impedimentRoutes = require('./routes/impediments');
const dashboardRoutes = require('./routes/dashboard');

require('./db/seed')(); // garante que existe dado inicial (idempotente)

const PORT = process.env.PORT || 3000;
const FRONTEND_DIR = path.join(__dirname, '..', 'frontend');

const routers = [authRoutes, userRoutes, dailyRoutes, impedimentRoutes, dashboardRoutes];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  let filePath = pathname === '/' ? '/login.html' : pathname;
  filePath = path.join(FRONTEND_DIR, filePath);

  // Impede path traversal para fora da pasta frontend
  if (!filePath.startsWith(FRONTEND_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end('Não encontrado');
    }
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
    res.end(content);
  });
}

const server = http.createServer(async (req, res) => {
  attachHelpers(req, res);
  const { pathname, query } = parseUrl(req);
  req.query = query;

  if (pathname === '/api/health') {
    return res.json({ ok: true });
  }

  if (pathname.startsWith('/api/')) {
    try {
      req.body = await readBody(req);
    } catch (e) {
      return res.status(400).json({ error: e.message });
    }

    for (const router of routers) {
      const handled = await router.handle(req, res, pathname);
      if (handled) return;
    }
    return res.status(404).json({ error: 'Rota não encontrada.' });
  }

  return serveStatic(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n  Sistema de Dailys rodando em http://localhost:${PORT}\n`);
  console.log('  Usuários de teste (senha igual ao papel, ex: colaborador123):');
  console.log('   colaborador@empresa.com / colaborador123');
  console.log('   analista@empresa.com    / analista123');
  console.log('   gestor@empresa.com      / gestor123');
  console.log('   admin@empresa.com       / admin123\n');
});
