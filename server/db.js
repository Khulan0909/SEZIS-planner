// Өгөгдлийн сан. Гурван горимтой:
//  1) Supabase (Postgres) — .env-д SUPABASE_URL ба SUPABASE_SERVICE_ROLE_KEY байвал.
//     Сервер асахдаа бүх мөрийг санах ойд ачаалж, бичсэн бүрийг Supabase руу дараалалаар илгээнэ.
//     Ингэснээр бусад код (db.all/get/put/remove) синхрон хэвээр ажиллана. Нэг серверийн инстанцад зориулсан.
//  2) SQLite (node:sqlite) — Supabase тохируулаагүй үед.
//  3) JSON файл — Node хуучин бол.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, '..', 'data');
const TABLES = ['users', 'tasks', 'sources', 'settings', 'notifications', 'classes'];

const SUPABASE_URL = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
// Шинэ «sb_secret_...» түлхүүр эсвэл хуучин «service_role» (JWT) түлхүүрийн аль нэг
const SUPABASE_KEY = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';

let backend;

if (SUPABASE_URL && SUPABASE_KEY) {
  backend = createSupabaseBackend(SUPABASE_URL, SUPABASE_KEY);
} else {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  backend = createLocalBackend();
}

// ---------- Supabase ----------
function createSupabaseBackend(url, key) {
  const state = {};
  for (const t of TABLES) state[t] = new Map();
  // sb_secret_ түлхүүр JWT биш тул зөвхөн apikey толгойгоор илгээнэ; хуучин JWT түлхүүрийг Authorization-оор ч илгээнэ
  const headers = { apikey: key, 'Content-Type': 'application/json' };
  if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

  async function rest(method, pathAndQuery, body, extra = {}) {
    const res = await fetch(`${url}/rest/v1/${pathAndQuery}`, {
      method,
      headers: { ...headers, ...extra },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      const err = new Error(`Supabase ${method} ${pathAndQuery.split('?')[0]}: ${res.status} ${text.slice(0, 300)}`);
      err.status = res.status;
      throw err;
    }
    return res.status === 204 ? null : res.json().catch(() => null);
  }

  // Бичих дараалал: нэг мөрийн сүүлийн өөрчлөлтийг л илгээнэ, алдаа гарвал дахин оролдоно
  const pending = new Map(); // "table/id" -> { table, id, op, doc }
  let flushing = null;
  let retryDelay = 1000;

  function enqueue(table, id, op, doc) {
    pending.set(`${table}/${id}`, { table, id, op, doc });
    if (!flushing) flushing = flush().finally(() => { flushing = null; if (pending.size) schedule(); });
  }
  function schedule() {
    setTimeout(() => { if (!flushing && pending.size) flushing = flush().finally(() => { flushing = null; if (pending.size) schedule(); }); }, retryDelay).unref();
  }

  async function flush() {
    while (pending.size) {
      const [k, item] = pending.entries().next().value;
      try {
        if (item.op === 'put') {
          const d = item.doc;
          await rest('POST', `${item.table}?on_conflict=id`, [{ id: d.id, user_id: d.userId || null, data: d, updated_at: new Date().toISOString() }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
        } else {
          await rest('DELETE', `${item.table}?id=eq.${encodeURIComponent(item.id)}`, undefined, { Prefer: 'return=minimal' });
        }
        // илгээх үед шинэ өөрчлөлт ирээгүй бол дараалалаас хасна
        if (pending.get(k) === item) pending.delete(k);
        retryDelay = 1000;
      } catch (e) {
        console.error('[Supabase] хадгалж чадсангүй, дахин оролдоно:', e.message);
        retryDelay = Math.min(retryDelay * 2, 30000);
        return;
      }
    }
  }

  async function load() {
    for (const t of TABLES) {
      const page = 1000;
      for (let offset = 0; ; offset += page) {
        let rows;
        try {
          rows = await rest('GET', `${t}?select=id,data&order=id&limit=${page}&offset=${offset}`);
        } catch (e) {
          if (e.status === 404 || /does not exist|PGRST205/.test(e.message)) {
            throw new Error(`Supabase-д «${t}» хүснэгт алга. Supabase → SQL Editor дээр supabase/schema.sql файлыг ажиллуулна уу.`);
          }
          if (e.status === 401 || e.status === 403) {
            throw new Error('Supabase түлхүүр буруу байна. .env файлын SUPABASE_SECRET_KEY-д «Secret key» (sb_secret_...) түлхүүрийг тавина уу. Publishable/anon түлхүүр ажиллахгүй.');
          }
          throw e;
        }
        for (const r of rows) state[t].set(r.id, r.data);
        if (rows.length < page) break;
      }
    }
  }

  // Сервер унтрахаас өмнө дараалалд үлдсэнийг илгээнэ
  async function drain(timeoutMs = 8000) {
    const until = Date.now() + timeoutMs;
    while (pending.size && Date.now() < until) {
      if (flushing) await flushing; else await flush();
      if (pending.size) await new Promise((r) => setTimeout(r, 300));
    }
  }

  return {
    kind: 'supabase',
    ready: load,
    drain,
    pendingCount: () => pending.size,
    all(table, userId) {
      const list = [...state[table].values()];
      return userId === undefined ? list : list.filter((d) => d.userId === userId);
    },
    get(table, id) { return state[table].get(id) || null; },
    put(table, doc) { state[table].set(doc.id, doc); enqueue(table, doc.id, 'put', doc); return doc; },
    remove(table, id) { state[table].delete(id); enqueue(table, id, 'delete'); },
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
      ready: async () => {},
      drain: async () => {},
      pendingCount: () => 0,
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
      ready: async () => {},
      drain: async () => {},
      pendingCount: () => 0,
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

const newId = () => crypto.randomUUID();

module.exports = { ...backend, newId, TABLES };
