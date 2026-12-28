// Packt public/ als Binärmodule in den Worker (Ordner paket/, wird bei jedem Bau neu erzeugt).
import { readdirSync, readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { createHash } from 'node:crypto';
const TYP = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', svg: 'image/svg+xml', png: 'image/png', woff2: 'font/woff2', webmanifest: 'application/manifest+json' };
const wurzel = new URL('../', import.meta.url), ziel = new URL('paket/', wurzel);
rmSync(ziel, { recursive: true, force: true }); mkdirSync(ziel);
const kopf = Object.fromEntries(readFileSync(new URL('public/_headers', wurzel), 'utf8').split('\n').slice(1).filter(z => z.trim()).map(z => { const i = z.indexOf(':'); return [z.slice(0, i).trim().toLowerCase(), z.slice(i + 1).trim()]; }));
const imp = [], tab = [];
readdirSync(new URL('public/', wurzel), { recursive: true, withFileTypes: true }).filter(f => f.isFile() && f.name !== '_headers').map(f => (f.parentPath + '/' + f.name).replace(/\/+/g, '/').split('/public/').pop()).sort().forEach((p, i) => {
  const b = readFileSync(new URL('public/' + p, wurzel)), typ = TYP[p.split('.').pop()];
  if (!typ) throw new Error('Unbekannter Dateityp: ' + p);
  writeFileSync(new URL(`d${i}.bin`, ziel), b); imp.push(`import d${i} from './d${i}.bin';`);
  tab.push(`  ${JSON.stringify('/' + (p === 'index.html' ? '' : p))}: [d${i}, ${JSON.stringify(typ)}, '"${createHash('sha256').update(b).digest('hex').slice(0, 16)}"'],`);
});
writeFileSync(new URL('dateien.js', ziel), `${imp.join('\n')}\nexport const kopf = ${JSON.stringify(kopf)};\nexport const dateien = {\n${tab.join('\n')}\n};\n`);
