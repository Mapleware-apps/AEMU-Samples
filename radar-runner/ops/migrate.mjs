import { join } from 'node:path';
import { openStore } from '../apps/web/store.mjs';
import { readConfig } from '../apps/web/server.mjs';

const config = readConfig(process.env);
const store = openStore(join(config.data, 'radar.sqlite'));
const applied = store.migrate();
console.log(applied.length ? `Applied: ${applied.join(', ')}` : 'The database is already up to date.');
store.close();
