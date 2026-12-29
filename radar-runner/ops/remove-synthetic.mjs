import { join } from 'node:path';
import { openStore } from '../apps/web/store.mjs';
import { readConfig } from '../apps/web/server.mjs';

const config = readConfig(process.env);
const store = openStore(join(config.data, 'radar.sqlite'));
store.migrate();
const done = store.removeSynthetic();
console.log(done.cycles ? `Removed ${done.cycles} cycle(s) of made-up example data.` : 'There was no made-up example data.');
store.close();
