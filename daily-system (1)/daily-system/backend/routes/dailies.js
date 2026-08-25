'use strict';

const { Router } = require('../lib/router');
const { get, all, run } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = new Router();

function todayISO() {
  return new Date().toISOString().slice(0, 10); // YYYY-MM-DD
}

function getOrCreateDaily(date) {
  let daily = get('SELECT * FROM dailies WHERE date = ?', [date]);
  if (!daily) {
    const result = run(
      `INSERT INTO dailies (date, start_time, end_time, status, created_at) VALUES (?, '10:30', '11:30', 'aberta', ?)`,
      [date, new Date().toISOString()]
    );
    daily = get('SELECT * FROM dailies WHERE id = ?', [result.lastInsertRowid]);
  }
  return daily;
}

function fullResponse(id) {
  const r = get(`
    SELECT dr.*, u.name as user_name, u.email as user_email, u.team_id
    FROM daily_responses dr JOIN users u ON u.id = dr.user_id
    WHERE dr.id = ?
  `, [id]);
  if (!r) return null;
  const impediment = get('SELECT * FROM impediments WHERE daily_response_id = ?', [id]);
  return { ...r, impediment: impediment || null };
}

// ---------- Daily de hoje ----------

router.get('/api/dailies/today', requireAuth, async (req, res) => {
  const daily = getOrCreateDaily(todayISO());
  res.json({ daily });
});

// Resposta do próprio colaborador para a daily de hoje
router.get('/api/dailies/today/my-response', requireAuth, async (req, res) => {
  const daily = getOrCreateDaily(todayISO());
  const response = get('SELECT id FROM daily_responses WHERE daily_id = ? AND user_id = ?', [daily.id, req.user.id]);
  res.json({ daily, response: response ? fullResponse(response.id) : null });
});

// Colaborador registra/edita sua resposta (upsert) enquanto a daily estiver aberta
router.post('/api/dailies/today/my-response', requireAuth, async (req, res) => {
  const daily = getOrCreateDaily(todayISO());
  if (daily.status !== 'aberta') {
    return res.status(400).json({ error: 'Esta Daily já foi encerrada e não aceita novas respostas.' });
  }
  const { status, mantis_link, summary, description, needs_help } = req.body;
  if (!['sem_impedimento', 'com_impedimento'].includes(status)) {
    return res.status(400).json({ error: 'Status inválido.' });
  }
  if (status === 'com_impedimento' && (!summary || !summary.trim())) {
    return res.status(400).json({ error: 'Informe ao menos um resumo do impedimento.' });
  }

  const now = new Date().toISOString();
  let response = get('SELECT * FROM daily_responses WHERE daily_id = ? AND user_id = ?', [daily.id, req.user.id]);

  if (!response) {
    const result = run(
      `INSERT INTO daily_responses (daily_id, user_id, status, responded_at, updated_at) VALUES (?, ?, ?, ?, ?)`,
      [daily.id, req.user.id, status, now, now]
    );
    response = get('SELECT * FROM daily_responses WHERE id = ?', [result.lastInsertRowid]);
  } else {
    run(`UPDATE daily_responses SET status=?, updated_at=? WHERE id=?`, [status, now, response.id]);
  }

  const existingImpediment = get('SELECT * FROM impediments WHERE daily_response_id = ?', [response.id]);

  if (status === 'com_impedimento') {
    if (existingImpediment) {
      run(
        `UPDATE impediments SET mantis_link=?, summary=?, description=?, needs_help=?, updated_at=? WHERE id=?`,
        [mantis_link || null, summary.trim(), description || null, needs_help ? 1 : 0, now, existingImpediment.id]
      );
    } else {
      run(
        `INSERT INTO impediments (daily_response_id, mantis_link, summary, description, needs_help, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, 'pendente', ?, ?)`,
        [response.id, mantis_link || null, summary.trim(), description || null, needs_help ? 1 : 0, now, now]
      );
    }
  } else if (existingImpediment) {
    // Colaborador mudou de ideia: remove o impedimento associado (e seu histórico de auxílio)
    run('DELETE FROM assistances WHERE impediment_id = ?', [existingImpediment.id]);
    run('DELETE FROM impediments WHERE id = ?', [existingImpediment.id]);
  }

  res.json({ response: fullResponse(response.id) });
});

// ---------- Painel do analista (todos os participantes da daily de hoje) ----------

router.get('/api/dailies/today/panel', requireAuth, requireRole('analista', 'gestor', 'administrador'), async (req, res) => {
  const daily = getOrCreateDaily(todayISO());
  const activeUsers = all(`SELECT id, name, email, team_id FROM users WHERE active = 1 AND role != 'administrador' ORDER BY name`);
  const responses = all(`SELECT * FROM daily_responses WHERE daily_id = ?`, [daily.id]);
  const responseByUser = Object.fromEntries(responses.map(r => [r.user_id, r]));

  const participants = activeUsers.map(u => {
    const r = responseByUser[u.id];
    if (!r) return { user: u, status: 'nao_respondeu', response: null };
    return { user: u, status: r.status, response: fullResponse(r.id) };
  });

  res.json({ daily, participants });
});

// ---------- Histórico de dailys ----------

router.get('/api/dailies', requireAuth, requireRole('analista', 'gestor', 'administrador'), async (req, res) => {
  const dailies = all(`
    SELECT d.*,
      (SELECT COUNT(*) FROM daily_responses WHERE daily_id = d.id) as total_respostas,
      (SELECT COUNT(*) FROM daily_responses dr JOIN impediments i ON i.daily_response_id = dr.id WHERE dr.daily_id = d.id) as total_impedimentos
    FROM dailies d ORDER BY d.date DESC LIMIT 90
  `);
  res.json({ dailies });
});

router.get('/api/dailies/:id', requireAuth, requireRole('analista', 'gestor', 'administrador'), async (req, res) => {
  const daily = get('SELECT * FROM dailies WHERE id = ?', [req.params.id]);
  if (!daily) return res.status(404).json({ error: 'Daily não encontrada.' });
  const responses = all(`
    SELECT dr.id, dr.status, dr.responded_at, dr.updated_at, u.name as user_name, u.email as user_email
    FROM daily_responses dr JOIN users u ON u.id = dr.user_id
    WHERE dr.daily_id = ? ORDER BY u.name
  `, [daily.id]);
  const full = responses.map(r => ({ ...r, impediment: get('SELECT * FROM impediments WHERE daily_response_id = ?', [r.id]) }));
  res.json({ daily, responses: full });
});

// Analista pode encerrar a daily manualmente
router.put('/api/dailies/:id/close', requireAuth, requireRole('analista', 'administrador'), async (req, res) => {
  const daily = get('SELECT * FROM dailies WHERE id = ?', [req.params.id]);
  if (!daily) return res.status(404).json({ error: 'Daily não encontrada.' });
  run(`UPDATE dailies SET status='fechada' WHERE id=?`, [daily.id]);
  res.json({ daily: get('SELECT * FROM dailies WHERE id = ?', [daily.id]) });
});

module.exports = router;
