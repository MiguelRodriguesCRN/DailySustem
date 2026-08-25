'use strict';

const { verify } = require('../lib/auth');
const { get } = require('../db/database');

function requireAuth(req, res, next) {
  const header = req.headers['authorization'] || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = verify(token);
  if (!payload) {
    return res.status(401).json({ error: 'Não autenticado. Faça login novamente.' }, 401);
  }
  const user = get('SELECT id, name, email, role, team_id, active FROM users WHERE id = ?', [payload.sub]);
  if (!user || !user.active) {
    return res.status(401).json({ error: 'Usuário inválido ou inativo.' }, 401);
  }
  req.user = user;
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Você não tem permissão para esta ação.' }, 403);
    }
    next();
  };
}

module.exports = { requireAuth, requireRole };
