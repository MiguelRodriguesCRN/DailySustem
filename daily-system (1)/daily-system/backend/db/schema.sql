CREATE TABLE IF NOT EXISTS teams (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  team_id INTEGER REFERENCES teams(id),
  role TEXT NOT NULL CHECK(role IN ('colaborador','analista','gestor','administrador')),
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS dailies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  date TEXT NOT NULL UNIQUE,
  start_time TEXT NOT NULL DEFAULT '10:30',
  end_time TEXT NOT NULL DEFAULT '11:30',
  status TEXT NOT NULL DEFAULT 'aberta' CHECK(status IN ('aberta','fechada')),
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  daily_id INTEGER NOT NULL REFERENCES dailies(id),
  user_id INTEGER NOT NULL REFERENCES users(id),
  status TEXT NOT NULL CHECK(status IN ('sem_impedimento','com_impedimento')),
  responded_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(daily_id, user_id)
);

CREATE TABLE IF NOT EXISTS impediments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  daily_response_id INTEGER NOT NULL UNIQUE REFERENCES daily_responses(id),
  mantis_link TEXT,
  summary TEXT NOT NULL,
  description TEXT,
  needs_help INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pendente' CHECK(status IN ('pendente','em_analise','aguardando_colaborador','resolvido')),
  analyst_id INTEGER REFERENCES users(id),
  notes TEXT,
  guidance TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  resolved_at TEXT
);

CREATE TABLE IF NOT EXISTS assistances (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  impediment_id INTEGER NOT NULL REFERENCES impediments(id),
  analyst_id INTEGER NOT NULL REFERENCES users(id),
  notes TEXT,
  guidance TEXT,
  status_after TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_responses_daily ON daily_responses(daily_id);
CREATE INDEX IF NOT EXISTS idx_impediments_status ON impediments(status);
