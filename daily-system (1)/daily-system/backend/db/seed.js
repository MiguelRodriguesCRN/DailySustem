'use strict';

const { get, run } = require('./database');
const { hashPassword } = require('../lib/auth');

module.exports = function seed() {
  const already = get('SELECT COUNT(*) as n FROM users').n;
  if (already > 0) return; // já foi populado antes

  const now = new Date().toISOString();

  const teamDev = run('INSERT INTO teams (name) VALUES (?)', ['Desenvolvimento']).lastInsertRowid;
  run('INSERT INTO teams (name) VALUES (?)', ['Suporte']);

  const users = [
    ['Colaborador Teste', 'colaborador@empresa.com', 'colaborador123', teamDev, 'colaborador'],
    ['Ana Analista', 'analista@empresa.com', 'analista123', teamDev, 'analista'],
    ['Gustavo Gestor', 'gestor@empresa.com', 'gestor123', teamDev, 'gestor'],
    ['Admin Sistema', 'admin@empresa.com', 'admin123', teamDev, 'administrador'],
    ['Bruno Silva', 'bruno@empresa.com', 'colaborador123', teamDev, 'colaborador'],
    ['Carla Souza', 'carla@empresa.com', 'colaborador123', teamDev, 'colaborador'],
  ];

  for (const [name, email, password, team_id, role] of users) {
    run(
      `INSERT INTO users (name, email, password_hash, team_id, role, active, created_at) VALUES (?, ?, ?, ?, ?, 1, ?)`,
      [name, email, hashPassword(password), team_id, role, now]
    );
  }

  console.log('Seed inicial aplicado: equipes e usuários de teste criados.');
};
