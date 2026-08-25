// Camada de acesso ao banco de dados.
// Usa o módulo nativo `node:sqlite` (disponível a partir do Node 22),
// evitando dependências externas nativas (como better-sqlite3) que
// exigiriam compilação/instalação via npm.
'use strict';

const { DatabaseSync } = require('node:sqlite');
const fs = require('fs');
const path = require('path');

// Em produção (Render, etc.), aponte DATA_DIR para o disco persistente
// (ex: /var/data) via variável de ambiente, senão o banco é perdido a cada deploy.
const DATA_DIR = process.env.DATA_DIR
  ? process.env.DATA_DIR
  : path.join(__dirname, '..', 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'daily.db');
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');

// Aplica o schema (idempotente - usa IF NOT EXISTS)
const schema = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
db.exec(schema);

/**
 * Helpers para simplificar o uso do node:sqlite,
 * que exige prepare/run/get/all separados.
 */
function run(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.run(...params);
}

function get(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.get(...params) || null;
}

function all(sql, params = []) {
  const stmt = db.prepare(sql);
  return stmt.all(...params);
}

module.exports = { db, run, get, all };
