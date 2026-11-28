// Өгөгдлийн сан. Гурван горимтой:
//  1) Supabase (Postgres) — SUPABASE_URL ба SUPABASE_SECRET_KEY тохируулсан бол. Vercel дээр үүнийг ашиглана.
//  Бүх функц (all/get/put/remove) Promise буцаана — дуудахдаа await хийнэ.
//  2) SQLite (node:sqlite) — Supabase тохируулаагүй үед.
//  3) JSON файл — Node хуучин бол.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const TABLES = ['users', 'tasks', 'sources', 'settings', 'notifications', 'classes'];

const SUPABASE_URL = (process.env.SUPABASE_URL || '').trim().replace(/\/rest\/v1\/?$/, '').replace(/\/+$/, '');
// Шинэ «sb_secret_...» түлхүүр эсвэл хуучин «service_role» (JWT) түлхүүрийн аль нэг
const SUPABASE_KEY = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

let backend;

if (SUPABASE_URL && SUPABASE_KEY) {
  backend = createSupabaseBackend(SUPABASE_URL, SUPABASE_KEY);
} else if (process.env.VERCEL) {
  // Vercel-ийн диск түр зуурынх тул локал файл ашиглах боломжгүй
  const msg = 'Vercel дээр Supabase заавал хэрэгтэй: Project Settings → Environment Variables-д SUPABASE_URL ба SUPABASE_SECRET_KEY нэмээд Redeploy хийнэ үү.';
  const no = async () => { throw new Error(msg); };
  backend = { kind: 'none', ready: no, all: no, get: no, put: no, putMany: no, remove: no };
} else {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  backend = asyncify(createLocalBackend());
}

// ---------- Supabase ----------
// Хүсэлт бүр Supabase руу шууд очно (санах ойн кэшгүй) — Vercel serverless дээр ч зөв ажиллана.
function createSupabaseBackend(url, key) {
  // sb_secret_ түлхүүр JWT биш тул зөвхөн apikey толгойгоор илгээнэ; хуучин JWT түлхүүрийг Authorization-оор ч илгээнэ
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

  function explain(status, text, table) {
    if (status === 404 || /PGRST205|does not exist/.test(text)) {
      return `Supabase-д «${table}» хүснэгт алга. Supabase → SQL Editor дээр supabase/schema.sql файлыг ажиллуулна уу.`;
    }
    if (/42501|permission denied/.test(text)) {
      return 'Supabase хүснэгтэд эрх алга (42501). supabase/schema.sql доторх GRANT мөрүүдийг SQL Editor дээр ажиллуулна уу.';
    }
    if (status === 401 || status === 403) {
      return 'Supabase түлхүүр буруу байна. SUPABASE_SECRET_KEY-д «Secret key» (sb_secret_...) түлхүүрийг тавина уу. Publishable/anon түлхүүр ажиллахгүй.';
    }
    return null;
  }

  async function rest(method, table, query = '', body, extra = {}) {
    const res = await fetch(`${url}/rest/v1/${table}${query}`, {
      method,
      headers: { ...headers, ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(explain(res.status, text, table) || `Supabase ${method} ${table}: ${res.status} ${text.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json().catch(() => null);
  }

  const row = (d) => ({ id: d.id, user_id: d.userId || null, data: d, updated_at: new Date().toISOString() });

  return {
    kind: 'supabase',
    // Холболт ба хүснэгт бүрийг шалгана
    async ready() {
      for (const t of TABLES) await rest('GET', t, '?select=id&limit=1');
    },
    async all(table, userId) {
      const out = [];
      const page = 1000;
      const filter = userId === undefined ? '' : `&user_id=eq.${encodeURIComponent(userId)}`;
      for (let offset = 0; ; offset += page) {
        const rows = await rest('GET', table, `?select=data${filter}&order=id&limit=${page}&offset=${offset}`);
        for (const r of rows) out.push(r.data);
        if (rows.length < page) break;
      }
      return out;
    },
    async get(table, id) {
      const rows = await rest('GET', table, `?select=data&id=eq.${encodeURIComponent(id)}&limit=1`);
      return rows && rows[0] ? rows[0].data : null;
    },
    async put(table, doc) {
      await rest('POST', table, '?on_conflict=id', [row(doc)], { Prefer: 'resolution=merge-duplicates,return=minimal' });
      return doc;
    },
    async putMany(table, docs) {
      if (docs.length) await rest('POST', table, '?on_conflict=id', docs.map(row), { Prefer: 'resolution=merge-duplicates,return=minimal' });
      return docs;
    },
    async remove(table, id) {
      await rest('DELETE', table, `?id=eq.${encodeURIComponent(id)}`, undefined, { Prefer: 'return=minimal' });
    },
  };
}

// ---------- SQLite / JSON ----------
function createLocalBackend() {
  try {
    const { DatabaseSync } = require('node:sqlite');
    const db = new DatabaseSync(path.join(DATA_DIR, 'studyremind.db'));
    db.exec('PRAGMA journal_mode = WAL;');
    for (const t of TABLES) {
      db.exec(`CREATE TABLE IF NOT EXISTS ${t} (
        id TEXT PRIMARY KEY,
        user_id TEXT,
        data TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_${t}_user ON ${t}(user_id);`);
    }
    return {
      kind: 'sqlite',
      all(table, userId) {
        const rows = userId === undefined
          ? db.prepare(`SELECT data FROM ${table}`).all()
          : db.prepare(`SELECT data FROM ${table} WHERE user_id = ?`).all(userId);
        return rows.map((r) => JSON.parse(r.data));
      },
      get(table, id) {
        const r = db.prepare(`SELECT data FROM ${table} WHERE id = ?`).get(id);
        return r ? JSON.parse(r.data) : null;
      },
      put(table, doc) {
        db.prepare(`INSERT INTO ${table} (id, user_id, data, updated_at) VALUES (?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET user_id = excluded.user_id, data = excluded.data, updated_at = excluded.updated_at`)
          .run(doc.id, doc.userId || null, JSON.stringify(doc), new Date().toISOString());
        return doc;
      },
      remove(table, id) {
        db.prepare(`DELETE FROM ${table} WHERE id = ?`).run(id);
      },
    };
  } catch (e) {
    const file = path.join(DATA_DIR, 'studyremind.json');
    let state = {};
    try { state = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (_) { /* шинэ файл */ }
    for (const t of TABLES) state[t] = state[t] || {};
    let timer = null;
    const save = () => {
      clearTimeout(timer);
      timer = setTimeout(() => fs.writeFileSync(file, JSON.stringify(state)), 50);
    };
    return {
      kind: 'json',
      all(table, userId) {
        const list = Object.values(state[table]);
        return userId === undefined ? list : list.filter((d) => d.userId === userId);
      },
      get(table, id) { return state[table][id] || null; },
      put(table, doc) { state[table][doc.id] = doc; save(); return doc; },
      remove(table, id) { delete state[table][id]; save(); },
    };
  }
}

// Локал (синхрон) backend-ийг async API болгож боох
function asyncify(b) {
  return {
    kind: b.kind,
    ready: async () => {},
    all: async (t, u) => b.all(t, u),
    get: async (t, id) => b.get(t, id),
    put: async (t, d) => b.put(t, d),
    putMany: async (t, docs) => { for (const d of docs) b.put(t, d); return docs; },
    remove: async (t, id) => b.remove(t, id),
  };
}

const newId = () => crypto.randomUUID();

module.exports = { ...backend, newId, TABLES };
