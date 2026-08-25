function renderNav(current) {
  const user = Api.user();
  if (!user) return;

  const links = [
    { key: 'colaborador', href: '/colaborador.html', label: 'Minha Daily', roles: ['colaborador', 'analista', 'gestor', 'administrador'] },
    { key: 'analista', href: '/analista.html', label: 'Painel do Analista', roles: ['analista', 'administrador'] },
    { key: 'historico', href: '/historico.html', label: 'Histórico', roles: ['analista', 'gestor', 'administrador'] },
    { key: 'dashboard', href: '/dashboard.html', label: 'Indicadores', roles: ['analista', 'gestor', 'administrador'] },
    { key: 'colaboradores', href: '/colaboradores.html', label: 'Colaboradores', roles: ['administrador'] },
  ];

  const roleLabel = { colaborador: 'Colaborador', analista: 'Analista', gestor: 'Gestor', administrador: 'Administrador' };

  const el = document.getElementById('app-nav');
  el.innerHTML = `
    <nav class="bg-white border-b border-slate-200 sticky top-0 z-40">
      <div class="max-w-6xl mx-auto px-4 sm:px-6">
        <div class="flex items-center justify-between h-16">
          <div class="flex items-center gap-8">
            <span class="font-semibold text-slate-900 text-lg tracking-tight flex items-center gap-2">
              <span class="w-2.5 h-2.5 rounded-full bg-indigo-600"></span> Daily<span class="text-indigo-600">Hub</span>
            </span>
            <div class="hidden md:flex items-center gap-1">
              ${links.filter(l => l.roles.includes(user.role)).map(l => `
                <a href="${l.href}" class="px-3 py-2 rounded-lg text-sm font-medium transition ${current === l.key ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 hover:bg-slate-100'}">${l.label}</a>
              `).join('')}
            </div>
          </div>
          <div class="flex items-center gap-3">
            <div class="text-right hidden sm:block">
              <div class="text-sm font-medium text-slate-800">${user.name}</div>
              <div class="text-xs text-slate-400">${roleLabel[user.role] || user.role}</div>
            </div>
            <button onclick="logout()" class="text-sm px-3 py-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-50 hover:text-slate-700 transition">Sair</button>
          </div>
        </div>
        <div class="md:hidden flex gap-1 pb-3 overflow-x-auto">
          ${links.filter(l => l.roles.includes(user.role)).map(l => `
            <a href="${l.href}" class="whitespace-nowrap px-3 py-1.5 rounded-lg text-sm font-medium ${current === l.key ? 'bg-indigo-50 text-indigo-700' : 'text-slate-600 bg-slate-50'}">${l.label}</a>
          `).join('')}
        </div>
      </div>
    </nav>
  `;
}
