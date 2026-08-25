'use strict';

const { Router } = require('../lib/router');
const { get } = require('../db/database');
const { verifyPassword, sign } = require('../lib/auth');
const { requireAuth } = require('../middleware/auth');

const router = new Router();

router.post('/api/auth/login', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Informe e-mail e senha.' });
  }
  const user = get('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
  if (!user || !user.active || !verifyPassword(password, user.password_hash)) {
    return res.status(401).json({ error: 'E-mail ou senha inválidos.' });
  }
  const token = sign({ sub: user.id, role: user.role });
  res.json({
    token,
    user: { id: user.id, name: user.name, email: user.email, role: user.role, team_id: user.team_id },
  });
});

router.get('/api/auth/me', requireAuth, async (req, res) => {
  res.json({ user: req.user });
});

module.exports = router;
