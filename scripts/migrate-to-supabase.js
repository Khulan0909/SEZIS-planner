// Нэг удаагийн шилжүүлэг: data/studyremind.db (SQLite) доторх бүх өгөгдлийг Supabase руу хуулна.
// Ажиллуулах: npm run migrate   (.env-д SUPABASE_URL, SUPABASE_SECRET_KEY байх ёстой)
// Давтан ажиллуулахад аюулгүй: ижил id-тай мөрийг шинэчилнэ.
require('../server/env');
const path = require('path');

const url = (process.env.SUPABASE_URL || '').replace(/\/+$/, '');
const key = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '';
if (!url || !key) { console.error('.env файлд SUPABASE_URL болон SUPABASE_SECRET_KEY-г бөглөнө үү.'); process.exit(1); }

let DatabaseSync;
try { ({ DatabaseSync } = require('node:sqlite')); } catch (_) {
  console.error('node:sqlite ажиллахгүй байна. Node 22.13+ хэрэгтэй, эсвэл: node --experimental-sqlite scripts/migrate-to-supabase.js');
  process.exit(1);
}

const file = path.join(process.env.DATA_DIR || path.join(__dirname, '..', 'data'), 'studyremind.db');
const db = new DatabaseSync(file, { readOnly: true });
const headers = { apikey: key, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' };
if (key.startsWith('eyJ')) headers.Authorization = `Bearer ${key}`;

(async () => {
  const tables = ['users', 'tasks', 'sources', 'settings', 'notifications', 'classes'];
  for (const t of tables) {
    let rows = [];
    try { rows = db.prepare(`SELECT id, user_id, data, updated_at FROM ${t}`).all(); } catch (_) { /* хүснэгт байхгүй */ }
    for (let i = 0; i < rows.length; i += 500) {
      const batch = rows.slice(i, i + 500).map((r) => ({ id: r.id, user_id: r.user_id, data: JSON.parse(r.data), updated_at: r.updated_at }));
      const res = await fetch(`${url}/rest/v1/${t}?on_conflict=id`, { method: 'POST', headers, body: JSON.stringify(batch) });
      if (!res.ok) { console.error(`${t}: алдаа ${res.status} ${await res.text()}`); process.exit(1); }
    }
    console.log(`${t}: ${rows.length} мөр хуулагдлаа`);
  }
  console.log('Дууслаа. Одоо npm run dev гэж асаана.');
})();
