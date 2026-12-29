import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore } from '../apps/web/store.mjs';
import { readConfig } from '../apps/web/server.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const config = readConfig(process.env);
if (config.scope === 'production') {
  console.error('Made-up example data is not put in production. Unset RADAR_ENV=production to load it in staging.');
  process.exit(2);
}
const store = openStore(join(config.data, 'radar.sqlite'));
store.migrate();
let added = 0;
for (const name of ['sample-before.json', 'sample-after.json']) {
  const report = JSON.parse(readFileSync(resolve(here, '../samples', name), 'utf8'));
  if (report.synthetic !== true) throw new Error(`${name} is not marked as made-up example data.`);
  const before = store.db.prepare('SELECT sample_id FROM sample WHERE run_id = ? AND synthetic = 1').get(String(report.run));
  if (before) {
    console.log(`${name}: already loaded.`);
    continue;
  }
  const cycle = store.openCycle({ scope: config.scope, day: report.observedAt.slice(0, 10), sourceSha: '0'.repeat(40), labels: [report.label], synthetic: true });
  const receipt = store.ingest(cycle.cycle_id, report);
  store.stageCycle(cycle.cycle_id);
  const made = store.publish(cycle.cycle_id);
  console.log(`${name}: cycle ${cycle.cycle_id}, sample ${receipt.sample}, published as revision ${made.revision}.`);
  added++;
}
console.log(added ? 'Example data loaded. The site shows an example-data banner while it is there.' : 'Nothing to add.');
store.close();
