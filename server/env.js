// Төслийн үндсэн хавтасны .env файлыг уншиж process.env-д оруулна (гадны сангүй).
// Мөр бүр: НЭР=утга. # -ээр эхэлсэн мөр тайлбар. Аль хэдийн тохируулсан орчны хувьсагчийг дарахгүй.
const fs = require('fs');
const path = require('path');

const file = path.join(__dirname, '..', '.env');
try {
  for (const line of fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    let v = m[2].trim();
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) v = v.slice(1, -1);
    if (process.env[m[1]] === undefined) process.env[m[1]] = v;
  }
} catch (_) { /* .env байхгүй бол алгасна */ }
