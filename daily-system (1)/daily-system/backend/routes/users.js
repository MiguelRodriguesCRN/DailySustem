'use strict';

const { Router } = require('../lib/router');
const { get, all, run } = require('../db/database');
const { hashPassword } = require('../lib/auth');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = new Router();

// ---------- Equipes ----------

router.get('/api/teams', requireAuth, async (req, res) => {
  res.json({ teams: all('SELECT * FROM teams ORDER BY name') });
});

router.post('/api/teams', requireAuth, requireRole('administrador'), async (req, res) => {
  const { name } = req.body;
  if (!name || !name.trim()) return res.status(400).json({ error: 'Nome da equipe é obrigatório.' });
  try {
    const result = run('INSERT INTO teams (name) VALUES (?)', [name.trim()]);
    res.json({ team: get('SELECT * FROM teams WHERE id = ?', [result.lastInsertRowid]) }, 201);
  } catch (e) {
    res.status(400).json({ error: 'Já existe uma equipe com esse nome.' });
  }
});

// ---------- Colaboradores (usuários) ----------

router.get('/api/users', requireAuth, requireRole('administrador', 'analista', 'gestor'), async (req, res) => {
  const users = all(`
    SELECT u.id, u.name, u.email, u.role, u.active, u.team_id, t.name as team_name, u.created_at
    FROM users u LEFT JOIN teams t ON t.id = u.team_id
    ORDER BY u.active DESC, u.name
  `);
  res.json({ users });
});

router.post('/api/users', requireAuth, requireRole('administrador'), async (req, res) => {
  const { name, email, password, team_id, role } = req.body;
  if (!name || !email || !password || !role) {
    return res.status(400).json({ error: 'Nome, e-mail, senha e perfil são obrigatórios.' });
  }
  const validRoles = ['colaborador', 'analista', 'gestor', 'administrador'];
  if (!validRoles.includes(role)) {
    return res.status(400).json({ error: 'Perfil inválido.' });
  }
  try {
    const result = run(
      `INSERT INTO users (name, email, password_hash, team_id, role, active, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [name.trim(), email.trim().toLowerCase(), hashPassword(password), team_id || null, role, new Date().toISOString()]
    );
    const user = get('SELECT id, name, email, role, team_id, active FROM users WHERE id = ?', [result.lastInsertRowid]);
    res.json({ user }, 201);
  } catch (e) {
    res.status(400).json({ error: 'Já existe um colaborador com esse e-mail.' });
  }
});

router.put('/api/users/:id', requireAuth, requireRole('administrador'), async (req, res) => {
  const id = Number(req.params.id);
  const existing = get('SELECT * FROM users WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Colaborador não encontrado.' });

  const { name, email, team_id, role, active, password } = req.body;
  const updated = {
    name: name ?? existing.name,
    email: (email ?? existing.email).trim().toLowerCase(),
    team_id: team_id !== undefined ? team_id : existing.team_id,
    role: role ?? existing.role,
    active: active !== undefined ? (active ? 1 : 0) : existing.active,
    password_hash: password ? hashPassword(password) : existing.password_hash,
  };
  run(
    `UPDATE users SET name=?, email=?, team_id=?, role=?, active=?, password_hash=? WHERE id=?`,
    [updated.name, updated.email, updated.team_id, updated.role, updated.active, updated.password_hash, id]
  );
  res.json({ user: get('SELECT id, name, email, role, team_id, active FROM users WHERE id = ?', [id]) });
});

module.exports = router;
