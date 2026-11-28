// StudyRemind — backend (Node.js, гадны сангүй)
// Ажиллуулах: node server/index.js   →  http://localhost:3000

require('./env');

// Node 22.5–22.12 дээр node:sqlite-д флаг хэрэгтэй тул өөрийгөө флагтай дахин эхлүүлнэ.
(function ensureSqliteFlag() {
  if (process.env.SUPABASE_URL && (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return; // Supabase горимд SQLite хэрэггүй
  try { require('node:sqlite'); return; } catch (_) { /* доор шалгана */ }
  const [maj, min] = process.versions.node.split('.').map(Number);
  const supports = maj > 22 || (maj === 22 && min >= 5);
  if (supports && !process.execArgv.includes('--experimental-sqlite')) {
    const { spawnSync } = require('child_process');
    const r = spawnSync(process.execPath, ['--experimental-sqlite', '--no-warnings', ...process.execArgv, ...process.argv.slice(1)], { stdio: 'inherit' });
    process.exit(r.status ?? 0);
  }
})();
process.removeAllListeners('warning');

const http = require('http');
const db = require('./db');
const { handle, init, backgroundSync } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const DB_LABEL = { supabase: `Supabase (${process.env.SUPABASE_URL})`, sqlite: 'SQLite (data/studyremind.db)', json: 'JSON (data/studyremind.json)' };

const server = http.createServer(handle);
setInterval(() => backgroundSync().catch(() => {}), 60e3).unref();

init()
  .then(() => {
    server.listen(PORT, () => {
      console.log(`\nStudyRemind ажиллаж байна → http://localhost:${PORT}`);
      console.log(`Өгөгдлийн сан: ${DB_LABEL[db.kind]}`);
      console.log('Демо нэвтрэх: namjaa@example.mn / password123\n');
    });
  })
  .catch((e) => {
    console.error(`\nӨгөгдлийн сантай холбогдож чадсангүй:\n  ${e.message}\n`);
    process.exit(1);
  });
