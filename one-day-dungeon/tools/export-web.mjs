import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const [from] = process.argv.slice(2);
if (!from || !fs.existsSync(path.join(from, 'index.html'))) {
  console.error('Use: node tools/export-web.mjs <folder Arcadia Studio exported as "Web page - folder">');
  process.exit(1);
}
const web = path.join(root, 'web');
const keep = fs.existsSync(path.join(web, 'level.json')) ? fs.readFileSync(path.join(web, 'level.json')) : null;
fs.mkdirSync(web, { recursive: true });
for (const name of fs.readdirSync(web)) fs.rmSync(path.join(web, name), { recursive: true, force: true });
fs.cpSync(from, web, { recursive: true });
const host = fs.readFileSync(path.join(from, 'host.js'), 'utf8').replace(/\s+$/, '');
fs.writeFileSync(path.join(web, 'host.js'), host + '\n' + fs.readFileSync(path.join(root, 'tools', 'daily.js'), 'utf8'));
if (keep) fs.writeFileSync(path.join(web, 'level.json'), keep);
const count = fs.readdirSync(web, { recursive: true }).length;
console.log(`web/ rebuilt from ${from}: ${count} files, daily loader and music added to host.js${keep ? ', level.json kept' : ''}.`);
