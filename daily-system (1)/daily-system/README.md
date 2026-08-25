# DailyHub — Sistema de Gestão de Dailys

Aplicação web funcional (não é protótipo) para registrar, acompanhar e analisar as
Dailys da equipe: cada colaborador informa se está com ou sem impedimento, os
analistas acompanham tudo em um painel em tempo real, e um dashboard gerencial
mostra indicadores e recorrência de problemas.

## Como rodar

Pré-requisito: **Node.js 22.5 ou superior** (o projeto usa o módulo nativo
`node:sqlite`, disponível a partir dessa versão — veja "Decisões de arquitetura"
abaixo sobre o motivo).

```bash
npm start
```

Abra **http://localhost:3000**. No primeiro start, o sistema cria automaticamente
o banco de dados (`backend/data/daily.db`) e alguns usuários de teste:

| Perfil          | E-mail                  | Senha           |
|------------------|--------------------------|------------------|
| Colaborador      | colaborador@empresa.com | colaborador123   |
| Analista         | analista@empresa.com    | analista123      |
| Gestor           | gestor@empresa.com      | gestor123        |
| Administrador    | admin@empresa.com       | admin123         |

Para zerar os dados, apague `backend/data/daily.db` e reinicie o servidor.

## Decisões de arquitetura

**Zero dependências de terceiros.** O ambiente onde este projeto foi construído
não tinha acesso à internet para `npm install` (registry bloqueado). Em vez de
entregar um projeto que não roda, reimplementei com módulos **nativos do Node**:

- **Servidor HTTP e roteador** (`backend/lib/router.js`): um router minimalista
  no estilo Express (`get/post/put/delete`, params `:id`, middlewares em cadeia),
  usando apenas `http` nativo. A API (`req.params`, `req.body`, `res.json`) foi
  desenhada para ficar familiar e migrar para Express em poucos minutos, se
  preferirem — basta trocar `router.js` e ajustar as importações nas rotas.
- **Banco de dados** (`backend/db/database.js`): usa `node:sqlite`
  (`DatabaseSync`), nativo desde o Node 22, em vez de `better-sqlite3` (que
  precisaria compilar um binário nativo via npm). É SQL de verdade, com
  persistência em arquivo (`backend/data/daily.db`) — não é um mock em memória.
  **Se preferirem migrar para PostgreSQL/MySQL no futuro**, o SQL usado é padrão
  e a troca fica isolada nesse único arquivo.
- **Autenticação** (`backend/lib/auth.js`): hash de senha com `scrypt` (nativo,
  tão seguro quanto bcrypt) e tokens de sessão no formato JWT (header.payload.assinatura
  em base64url, HMAC-SHA256) — sem depender do pacote `jsonwebtoken`.
- **Frontend**: HTML + JavaScript puro (sem build step), com Tailwind CSS e
  Chart.js carregados via CDN. Isso elimina a necessidade de bundler (Vite/webpack)
  e o app roda direto, servido como arquivos estáticos pelo próprio backend.

Se o ambiente de produção de vocês tiver acesso normal ao npm, é totalmente
possível (e recomendável a médio prazo) migrar o roteador para Express e o
banco para `better-sqlite3` ou Postgres — a estrutura de camadas já está pronta
para isso, só trocando a implementação interna de `db/database.js` e `lib/router.js`.

## Deploy no Render

O disco do Render é **temporário** por padrão — some a cada deploy ou reinício
do serviço. Como o banco é um arquivo SQLite, é essencial usar um **disco
persistente** (recurso disponível a partir do plano *Starter*, não no Free).

### Opção A — via Blueprint (arquivo `render.yaml`, mais rápido)

1. Suba este projeto para um repositório no GitHub (ou GitLab).
2. No [dashboard do Render](https://dashboard.render.com), clique em **New +** → **Blueprint**.
3. Aponte para o repositório. O Render vai ler o `render.yaml` na raiz e
   configurar sozinho: serviço web, versão do Node, disco persistente em
   `/var/data` e o segredo `APP_SECRET` (gerado automaticamente).
4. Clique em **Apply**. Em alguns minutos o serviço estará no ar em uma URL
   `https://dailyhub-xxxx.onrender.com`.

### Opção B — manual, pelo dashboard

1. **New +** → **Web Service** → conecte o repositório.
2. **Runtime:** Node.
3. **Build Command:** `npm install` (o projeto não tem dependências externas, mas o comando não faz mal).
4. **Start Command:** `npm start`.
5. **Plan:** escolha pelo menos o **Starter** (necessário para adicionar disco persistente).
6. Em **Environment**, adicione:
   - `NODE_VERSION` = `22.9.0`
   - `DATA_DIR` = `/var/data`
   - `APP_SECRET` = gere uma string aleatória longa (ex: `openssl rand -hex 32`)
7. Em **Disks**, adicione um disco: nome `dailyhub-data`, **Mount Path** `/var/data`, tamanho 1 GB (suficiente por bastante tempo — é só texto).
8. Deploy.

### Depois do primeiro deploy

- Acesse a URL gerada pelo Render e faça login com os usuários de teste
  (recomendo **trocar as senhas ou apagá-los** assim que cadastrar os
  colaboradores reais, pela tela de Colaboradores → Editar).
- O plano Starter do Render **não hiberna** por inatividade (diferente do Free),
  então a Daily das 10:30 sempre vai responder rápido.
- Para customizar o domínio (`daily.suaempresa.com`), use **Settings → Custom Domains**
  no serviço do Render e aponte um CNAME no seu DNS.
- Faça backup do disco periodicamente: Render permite baixar snapshots do disco
  persistente, ou você pode expor uma rota administrativa simples que copia o
  arquivo `daily.db` para outro lugar (S3, etc.) — não incluído neste MVP.

## Estrutura do projeto

```
backend/
  server.js          # servidor HTTP, monta as rotas e serve o frontend
  db/
    schema.sql        # modelo de dados
    database.js        # conexão + helpers SQL
    seed.js             # dados iniciais (equipes e usuários de teste)
  lib/
    router.js          # mini-router HTTP (substitui Express)
    auth.js             # hash de senha + tokens de sessão
  middleware/
    auth.js             # requireAuth / requireRole
  routes/
    auth.js, users.js, dailies.js, impediments.js, dashboard.js
frontend/
  login.html
  colaborador.html      # tela principal: "Qual é a sua situação hoje?"
  analista.html          # painel do analista (impedimentos do dia)
  historico.html          # consulta de dailys anteriores
  dashboard.html           # indicadores e gráficos
  colaboradores.html        # cadastro de usuários (admin)
  js/api.js, js/nav.js
```

## Modelo de dados

- **teams** — equipes
- **users** — colaboradores, com `role` (colaborador / analista / gestor / administrador)
- **dailies** — uma linha por dia (`date` único), com status aberta/fechada
- **daily_responses** — a resposta de cada colaborador em uma daily específica
- **impediments** — o impedimento associado a uma resposta (1:1), com status,
  analista responsável, link do Mantis, orientação
- **assistances** — histórico de cada interação de um analista com um
  impedimento (permite reconstruir toda a linha do tempo do atendimento)

## Perfis e permissões

| Ação                                   | Colaborador | Analista | Gestor | Admin |
|-----------------------------------------|:-----------:|:--------:|:------:|:-----:|
| Registrar própria situação na daily      | ✅          | ✅        | ✅      | ✅     |
| Ver painel do dia / tratar impedimentos  |             | ✅        |        | ✅     |
| Ver histórico de dailys                  |             | ✅        | ✅      | ✅     |
| Ver dashboard de indicadores             |             | ✅        | ✅      | ✅     |
| Cadastrar/editar colaboradores           |             |          |        | ✅     |

## Funcionalidades implementadas no MVP

- Fluxo do colaborador: "sem impedimento" / "com impedimento" + edição enquanto a daily está aberta
- Painel do analista com status visual (🟢🔴⚪) e tratamento de impedimento (status, orientação, histórico de auxílio)
- Encerramento manual da daily pelo analista
- Histórico completo por data, com detalhamento de cada impedimento
- Dashboard com indicadores (totais, por colaborador, por status, por período, auxílios por analista) e gráficos
- Identificação simples de recorrência (palavras-chave repetidas nos resumos + resumos idênticos) — uma primeira aproximação do módulo de IA que vocês mencionaram para o futuro
- Cadastro de colaboradores e equipes com perfis de acesso

## Próximos passos sugeridos (mencionados como "futuras possibilidades")

Os pontos de extensão já estão isolados para facilitar:

- **Integração com Mantis**: hoje o link é só um campo texto; dá para trocar por
  uma chamada à API do Mantis em `routes/dailies.js` para validar/enriquecer o chamado.
- **Notificações / Teams / Slack / e-mail**: adicionar um serviço em
  `backend/services/notifications.js` chamado nos pontos-chave (novo impedimento,
  mudança de status, daily perto de fechar).
- **Relatórios PDF/Excel**: nova rota em `routes/dashboard.js` reaproveitando as
  queries já existentes.
- **IA para recorrência**: o endpoint `/api/dashboard/recurrence` já faz uma
  primeira análise por palavras-chave; pode evoluir para embeddings/LLM sem
  mudar o contrato da API.
- **Fechamento automático da daily** às 11:30: um `setInterval`/cron simples em `server.js`.
