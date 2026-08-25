'use strict';

const { Router } = require('../lib/router');
const { get, all, run } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = new Router();
const VALID_STATUS = ['pendente', 'em_analise', 'aguardando_colaborador', 'resolvido'];

// Analista assume/atualiza um impedimento. Cada chamada gera um registro em `assistances`
// (histórico de auxílio), preservando a trilha de quem ajudou e o que foi orientado.
router.put('/api/impediments/:id', requireAuth, requireRole('analista', 'administrador'), async (req, res) => {
  const impediment = get('SELECT * FROM impediments WHERE id = ?', [req.params.id]);
  if (!impediment) return res.status(404).json({ error: 'Impedimento não encontrado.' });

  const { status, notes, guidance } = req.body;
  if (status && !VALID_STATUS.includes(status)) {
    return res.status(400).json({ error: 'Status inválido.' });
  }

  const now = new Date().toISOString();
  const newStatus = status || impediment.status;
  const resolvedAt = newStatus === 'resolvido' ? now : (newStatus === impediment.status ? impediment.resolved_at : null);

  run(
    `UPDATE impediments SET status=?, analyst_id=?, notes=?, guidance=?, updated_at=?, resolved_at=? WHERE id=?`,
    [newStatus, req.user.id, notes ?? impediment.notes, guidance ?? impediment.guidance, now, resolvedAt, impediment.id]
  );

  run(
    `INSERT INTO assistances (impediment_id, analyst_id, notes, guidance, status_after, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    [impediment.id, req.user.id, notes || null, guidance || null, newStatus, now]
  );

  const updated = get('SELECT * FROM impediments WHERE id = ?', [impediment.id]);
  const history = all(`
    SELECT a.*, u.name as analyst_name FROM assistances a JOIN users u ON u.id = a.analyst_id
    WHERE a.impediment_id = ? ORDER BY a.created_at DESC
  `, [impediment.id]);

  res.json({ impediment: updated, history });
});

router.get('/api/impediments/:id/history', requireAuth, requireRole('analista', 'gestor', 'administrador'), async (req, res) => {
  const history = all(`
    SELECT a.*, u.name as analyst_name FROM assistances a JOIN users u ON u.id = a.analyst_id
    WHERE a.impediment_id = ? ORDER BY a.created_at DESC
  `, [req.params.id]);
  res.json({ history });
});

module.exports = router;
