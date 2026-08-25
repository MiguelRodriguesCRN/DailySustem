// Cliente de API simples (fetch) + helpers de sessão via localStorage.
const Api = (() => {
  function token() { return localStorage.getItem('token'); }
  function user() { try { return JSON.parse(localStorage.getItem('user')); } catch { return null; } }

  function setSession(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
  }

  function clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
  }

  async function request(method, path, body) {
    const headers = { 'Content-Type': 'application/json' };
    const t = token();
    if (t) headers['Authorization'] = `Bearer ${t}`;

    const res = await fetch(path, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });

    let data = null;
    try { data = await res.json(); } catch { /* corpo vazio */ }

    if (res.status === 401) {
      clearSession();
      window.location.href = '/login.html';
      return Promise.reject(new Error('Sessão expirada'));
    }
    if (!res.ok) {
      throw new Error((data && data.error) || `Erro ${res.status}`);
    }
    return data;
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body) => request('POST', path, body),
    put: (path, body) => request('PUT', path, body),
    del: (path) => request('DELETE', path),
    token, user, setSession, clearSession,
  };
})();

// Protege páginas que exigem login / perfis específicos.
function requireAuth(allowedRoles) {
  const user = Api.user();
  if (!Api.token() || !user) {
    window.location.href = '/login.html';
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    window.location.href = '/colaborador.html';
    return null;
  }
  return user;
}

function logout() {
  Api.clearSession();
  window.location.href = '/login.html';
}

function fmtDateTime(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return d.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

function fmtDate(isoDate) {
  if (!isoDate) return '-';
  const [y, m, d] = isoDate.split('-');
  return `${d}/${m}/${y}`;
}
