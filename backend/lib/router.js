'use strict';

// Router HTTP simples, no estilo Express (app.get/post/put/delete + middlewares),
// implementado apenas com módulos nativos do Node — o ambiente de build não teve
// acesso à internet para instalar o pacote "express" via npm, então recriamos aqui
// só o necessário para o MVP. A API pública (req.params, req.body, res.json, etc.)
// foi desenhada para ficar familiar e fácil de migrar para Express depois, se quiserem.

const { URL } = require('url');

function pathToRegex(path) {
  const paramNames = [];
  const pattern = path
    .replace(/\/:([^/]+)/g, (_, name) => {
      paramNames.push(name);
      return '/([^/]+)';
    });
  return { regex: new RegExp(`^${pattern}$`), paramNames };
}

class Router {
  constructor() {
    this.routes = []; // { method, regex, paramNames, handlers: [...] }
  }

  _add(method, path, handlers) {
    const { regex, paramNames } = pathToRegex(path);
    this.routes.push({ method, regex, paramNames, handlers });
  }

  get(path, ...handlers) { this._add('GET', path, handlers); }
  post(path, ...handlers) { this._add('POST', path, handlers); }
  put(path, ...handlers) { this._add('PUT', path, handlers); }
  delete(path, ...handlers) { this._add('DELETE', path, handlers); }

  async handle(req, res, pathname) {
    for (const route of this.routes) {
      if (route.method !== req.method) continue;
      const match = pathname.match(route.regex);
      if (!match) continue;
      const params = {};
      route.paramNames.forEach((name, i) => { params[name] = decodeURIComponent(match[i + 1]); });
      req.params = params;
      return runChain(route.handlers, req, res);
    }
    return false; // não encontrou rota
  }
}

async function runChain(handlers, req, res) {
  let i = 0;
  const next = async (err) => {
    if (err) return sendError(res, err);
    const handler = handlers[i++];
    if (!handler) return; // fim da cadeia sem resposta explícita
    try {
      await handler(req, res, next);
    } catch (e) {
      sendError(res, e);
    }
  };
  await next();
  return true;
}

function sendError(res, err) {
  const status = err.status || 500;
  if (!res.headersSent) {
    res.writeHead(status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: err.message || 'Erro interno' }));
  }
  if (status === 500) console.error(err);
}

function attachHelpers(req, res) {
  res.json = (obj, status) => {
    const code = status || res._statusCode || 200;
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(obj));
  };
  res.status = (code) => { res._statusCode = code; return res; };
}

async function readBody(req) {
  if (req.method === 'GET' || req.method === 'DELETE') return {};
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const raw = Buffer.concat(chunks).toString('utf8');
  if (!raw) return {};
  try {
    return JSON.parse(raw);
  } catch {
    const err = new Error('JSON inválido no corpo da requisição');
    err.status = 400;
    throw err;
  }
}

function parseUrl(req) {
  const u = new URL(req.url, 'http://localhost');
  return { pathname: u.pathname, query: Object.fromEntries(u.searchParams) };
}

module.exports = { Router, attachHelpers, readBody, parseUrl, sendError };
