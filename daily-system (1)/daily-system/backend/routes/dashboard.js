'use strict';

const { Router } = require('../lib/router');
const { get, all } = require('../db/database');
const { requireAuth, requireRole } = require('../middleware/auth');

const router = new Router();

// Palavras muito comuns em português que não ajudam a identificar o tema do impedimento
const STOPWORDS = new Set([
  'de', 'da', 'do', 'das', 'dos', 'a', 'o', 'as', 'os', 'e', 'em', 'no', 'na', 'nos', 'nas',
  'que', 'com', 'para', 'por', 'um', 'uma', 'uns', 'umas', 'ao', 'aos', 'à', 'às', 'não',
  'está', 'esta', 'estão', 'foi', 'ser', 'tem', 'ter', 'como', 'quando', 'ainda', 'mais',
  'sem', 'sobre', 'ate', 'até', 'pelo', 'pela', 'se', 'ele', 'ela', 'isso', 'este', 'essa',
]);

function tokenize(text) {
  return (text || '')
    .toLowerCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '') // remove acentos p/ agrupar melhor
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2 && !STOPWORDS.has(w));
}

router.get('/api/dashboard/summary', requireAuth, requireRole('analista', 'gestor', 'administrador'), async (req, res) => {
  const totalDailys = get('SELECT COUNT(*) as n FROM dailies').n;
  const totalColaboradores = get(`SELECT COUNT(*) as n FROM users WHERE active = 1 AND role = 'colaborador'`).n;
  const totalImpedimentos = get('SELECT COUNT(*) as n FROM impediments').n;
  const resolvidos = get(`SELECT COUNT(*) as n FROM impediments WHERE status = 'resolvido'`).n;
  const pendentes = totalImpedimentos - resolvidos;

  const porColaborador = all(`
    SELECT u.name as colaborador, COUNT(i.id) as total
    FROM impediments i
    JOIN daily_responses dr ON dr.id = i.daily_response_id
    JOIN users u ON u.id = dr.user_id
    GROUP BY u.id ORDER BY total DESC LIMIT 15
  `);

  const porStatus = all(`SELECT status, COUNT(*) as total FROM impediments GROUP BY status`);

  const porPeriodo = all(`
    SELECT d.date as data, COUNT(i.id) as total
    FROM dailies d
    LEFT JOIN daily_responses dr ON dr.daily_id = d.id
    LEFT JOIN impediments i ON i.daily_response_id = dr.id
    GROUP BY d.date ORDER BY d.date ASC LIMIT 60
  `);

  const auxiliosPorAnalista = all(`
    SELECT u.name as analista, COUNT(a.id) as total
    FROM assistances a JOIN users u ON u.id = a.analyst_id
    GROUP BY u.id ORDER BY total DESC
  `);

  res.json({
    totais: {
      dailys: totalDailys,
      colaboradores: totalColaboradores,
      impedimentos: totalImpedimentos,
      resolvidos,
      pendentes,
    },
    porColaborador,
    porStatus,
    porPeriodo,
    auxiliosPorAnalista,
  });
});

// Identificação simples de recorrência: agrupa impedimentos por palavras-chave do resumo.
// Serve como primeira aproximação para o futuro módulo de IA mencionado nos requisitos.
router.get('/api/dashboard/recurrence', requireAuth, requireRole('analista', 'gestor', 'administrador'), async (req, res) => {
  const impediments = all(`
    SELECT i.id, i.summary, i.status, i.created_at, u.name as colaborador
    FROM impediments i
    JOIN daily_responses dr ON dr.id = i.daily_response_id
    JOIN users u ON u.id = dr.user_id
  `);

  const wordMap = new Map(); // palavra -> { count, occurrences: [{id, summary, colaborador, data}] }
  for (const imp of impediments) {
    const words = new Set(tokenize(imp.summary));
    for (const w of words) {
      if (!wordMap.has(w)) wordMap.set(w, { word: w, count: 0, occurrences: [] });
      const entry = wordMap.get(w);
      entry.count += 1;
      entry.occurrences.push({ id: imp.id, summary: imp.summary, colaborador: imp.colaborador, status: imp.status, data: imp.created_at });
    }
  }

  const recorrentes = [...wordMap.values()]
    .filter(e => e.count >= 2)
    .sort((a, b) => b.count - a.count)
    .slice(0, 20);

  // Também agrupa por resumo exatamente igual (caso mais forte de recorrência)
  const exactMap = new Map();
  for (const imp of impediments) {
    const key = (imp.summary || '').trim().toLowerCase();
    if (!key) continue;
    if (!exactMap.has(key)) exactMap.set(key, []);
    exactMap.get(key).push(imp);
  }
  const exatos = [...exactMap.entries()]
    .filter(([, list]) => list.length >= 2)
    .map(([summary, list]) => ({ summary, total: list.length, occurrences: list }))
    .sort((a, b) => b.total - a.total);

  res.json({ palavrasRecorrentes: recorrentes, resumosIdenticos: exatos });
});

module.exports = router;
