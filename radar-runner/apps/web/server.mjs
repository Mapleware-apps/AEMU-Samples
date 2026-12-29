import http from 'node:http';
import { createHash, timingSafeEqual } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openStore, Refusal } from './store.mjs';
import { GitHubAdapter, FakeAdapter } from './dispatch.mjs';
import { publishCycle, startCycle, summaryOf } from './stages.mjs';
import { observe } from '../../packages/probe/probe.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const PUBLIC = join(HERE, 'public');
const PAGES = { '/': ['index.html', 'text/html; charset=utf-8'], '/styles.css': ['styles.css', 'text/css; charset=utf-8'], '/app.js': ['app.js', 'text/javascript; charset=utf-8'], '/favicon.svg': ['favicon.svg', 'image/svg+xml'] };
const MAX_BODY = 256 * 1024;

export function readConfig(env) {
  const scope = env.RADAR_ENV === 'production' ? 'production' : 'staging';
  const dispatch = ['live', 'fake'].includes(env.RADAR_DISPATCH) ? env.RADAR_DISPATCH : 'off';
  return {
    port: Number(env.PORT || 8090),
    data: env.RADAR_DATA || resolve(HERE, '../../data'),
    scope,
    dispatch,
    adminKey: (env.RADAR_ADMIN_KEY || '').trim(),
    token: (env.GITHUB_TOKEN || '').trim(),
    repo: (env.RADAR_REPO || 'Mapleware-apps/AEMU-Samples').trim(),
    workflow: (env.RADAR_WORKFLOW || 'radar-sample.yml').trim(),
    ref: (env.RADAR_REF || 'main').trim(),
    labels: (env.RADAR_LABELS || 'ubuntu-latest').split(',').map(each => each.trim()).filter(Boolean),
    aemuUrl: (env.AEMU_HOOK_URL || '').trim(),
    aemuKey: (env.AEMU_HOOK_KEY || '').trim(),
    siteUrl: (env.SITE_URL || '').trim().replace(/\/+$/, ''),
    waitMinutes: Number(env.RADAR_WAIT_MINUTES || 45),
  };
}

export function describeConfig(config) {
  return [
    `Environment: ${config.scope}`,
    `Data folder: ${config.data}`,
    `Starting samples: ${config.dispatch === 'live' ? `LIVE on ${config.repo}, workflow ${config.workflow}, branch ${config.ref}` : config.dispatch === 'fake' ? 'fake (made-up runs on this server, nothing is sent to GitHub)' : 'off'}`,
    `Platforms: ${config.labels.join(', ')}`,
    `Admin key: ${config.adminKey ? 'set' : 'NOT set, so the private routes are closed'}`,
    `GitHub token: ${config.token ? 'set' : 'not set'}`,
    `AEMU call-back: ${config.aemuUrl && config.aemuKey ? config.aemuUrl : 'not set, so AEMU is not told when a stage ends'}`,
  ];
}

function same(left, right) {
  const a = createHash('sha256').update(left).digest();
  const b = createHash('sha256').update(right).digest();
  return timingSafeEqual(a, b);
}

function fakeReport({ label, runId, cycle, sourceSha, scenario }) {
  const report = observe({ ...process.env, RADAR_LABEL: label, GITHUB_RUN_ID: runId, GITHUB_RUN_ATTEMPT: '1', RADAR_CYCLE: cycle, RADAR_SOURCE_SHA: sourceSha }, false);
  report.synthetic = true;
  report.tests = [{ fixture: 'dotnet-hello', recipe: 'default-v1', result: scenario === 'fixture_failed' ? 'compile_failed' : 'pass', category: scenario === 'fixture_failed' ? 'source' : 'ok', target: 'net10.0' }];
  return report;
}

export function makeApp(given) {
  const config = given.config;
  const store = given.store;
  const log = given.log || (line => console.log(line));
  let adapter = given.adapter || null;
  if (!adapter && config.dispatch === 'live') {
    if (!config.token) throw new Error('RADAR_DISPATCH is live but GITHUB_TOKEN is not set.');
    adapter = new GitHubAdapter({ token: config.token, repo: config.repo, workflow: config.workflow, ref: config.ref });
  }
  if (config.scope === 'production' && (config.dispatch === 'fake' || (adapter && adapter.kind === 'fake'))) throw new Error('Fake runs are not allowed in production. Set RADAR_DISPATCH to live or off.');
  if (!adapter && config.dispatch === 'fake') adapter = new FakeAdapter(given.scenario || 'success', fakeReport);
  const context = { store, adapter, config, log, waitMinutes: config.waitMinutes, fetcher: given.fetcher, retryMs: given.retryMs, smoke: given.smoke };
  const running = new Set();

  const links = row => {
    const made = { report: `/api/v1/reports/${row.sample_id}.json` };
    if (!row.synthetic && /^\d+$/.test(row.run_id)) made.run = `https://github.com/${config.repo}/actions/runs/${row.run_id}/attempts/${row.attempt}`;
    return made;
  };

  function send(response, request, status, body, extra) {
    const text = typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body);
    const headers = {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'",
      ...extra,
    };
    if (request.method === 'GET' && status === 200 && !headers['Cache-Control']?.includes('no-store')) {
      const tag = '"' + createHash('sha256').update(text).digest('hex').slice(0, 32) + '"';
      headers.ETag = tag;
      if (request.headers['if-none-match'] === tag) {
        response.writeHead(304, headers);
        return response.end();
      }
    }
    response.writeHead(status, headers);
    response.end(request.method === 'HEAD' ? undefined : text);
  }

  function body(request) {
    return new Promise((resolveBody, reject) => {
      let size = 0;
      const parts = [];
      request.on('data', part => {
        size += part.length;
        if (size > MAX_BODY) {
          reject(new Refusal(413, 'That is too large.', 'too_large'));
          request.destroy();
          return;
        }
        parts.push(part);
      });
      request.on('end', () => {
        if (!parts.length) return resolveBody({});
        try {
          resolveBody(JSON.parse(Buffer.concat(parts).toString('utf8')));
        } catch (error) {
          reject(new Refusal(400, 'The body is not JSON.', 'bad_json'));
        }
      });
      request.on('error', () => reject(new Refusal(400, 'The request was cut off.', 'cut_off')));
    });
  }

  function allowed(request) {
    if (!config.adminKey) throw new Refusal(503, 'The private routes are closed because no admin key is set on this server.', 'no_admin_key');
    const key = String(request.headers['x-radar-key'] || '');
    if (!key || !same(key, config.adminKey)) throw new Refusal(401, 'Send the admin key in the X-Radar-Key header.', 'bad_key');
  }

  async function route(request, response) {
    const url = new URL(request.url, 'http://radar.local');
    const path = url.pathname;
    const cache = { 'Cache-Control': 'public, max-age=60' };
    if (request.method === 'GET' || request.method === 'HEAD') {
      if (PAGES[path]) {
        const [file, type] = PAGES[path];
        return send(response, request, 200, readFileSync(join(PUBLIC, file)), { 'Content-Type': type, 'Cache-Control': 'public, max-age=300' });
      }
      if (path === '/health') {
        const pointer = store.pointer();
        return send(response, request, 200, { ok: true, environment: config.scope, cycle: pointer ? pointer.cycle_id : null, revision: pointer ? pointer.revision : 0 }, { 'Cache-Control': 'no-store' });
      }
      if (path === '/api/v1/latest') return send(response, request, 200, store.latest(links), cache);
      if (path === '/api/v1/samples') {
        const limit = Math.min(100, Math.max(1, Number(url.searchParams.get('limit')) || 50));
        const offset = Math.max(0, Number(url.searchParams.get('offset')) || 0);
        const label = url.searchParams.get('label') || '';
        if (label && !/^[a-zA-Z0-9._-]{1,60}$/.test(label)) throw new Refusal(400, 'That is not a platform label.', 'bad_label');
        return send(response, request, 200, { limit, offset, ...store.samples(label, limit, offset) }, cache);
      }
      if (path === '/api/v1/images') {
        const label = url.searchParams.get('label') || '';
        if (!/^[a-zA-Z0-9._-]{1,60}$/.test(label)) throw new Refusal(400, 'Give a platform label, such as ?label=ubuntu-latest.', 'bad_label');
        return send(response, request, 200, { label, images: store.images(label), note: 'Counts are jobs this site ran. They do not show how far an image has rolled out.' }, cache);
      }
      if (path === '/api/v1/compare') {
        const from = url.searchParams.get('from') || '';
        const to = url.searchParams.get('to') || '';
        if (!/^[0-9a-f]{16}$/.test(from) || !/^[0-9a-f]{16}$/.test(to)) throw new Refusal(400, 'Give two sample IDs as ?from= and ?to=.', 'bad_ids');
        return send(response, request, 200, store.compare(from, to, links), { 'Cache-Control': 'public, max-age=3600' });
      }
      const report = path.match(/^\/api\/v1\/reports\/([0-9a-f]{16})\.json$/);
      if (report) {
        const row = store.sampleRow(report[1]);
        if (!row || !store.isPublic(report[1])) throw new Refusal(404, 'There is no such published report.', 'no_report');
        return send(response, request, 200, store.reportOf(row.payload_sha).text, { 'Cache-Control': 'public, max-age=31536000, immutable' });
      }
      throw new Refusal(404, 'There is nothing at that address.', 'not_found');
    }
    if (request.method !== 'POST') throw new Refusal(405, 'That method is not used here.', 'bad_method');
    if (!path.startsWith('/internal/')) throw new Refusal(404, 'There is nothing at that address.', 'not_found');
    allowed(request);
    const given = await body(request);
    const quiet = { 'Cache-Control': 'no-store' };
    if (path === '/internal/stage/start') {
      const started = await startCycle(context, {});
      running.add(started.work);
      started.work.finally(() => running.delete(started.work));
      return send(response, request, 202, { cycle: started.cycle.cycle_id, labels: started.cycle.labels.map(each => each.label), sourceSha: started.cycle.source_sha, next: 'AEMU is called with the event "radar-sampled" when the sample has been collected.' }, quiet);
    }
    if (path === '/internal/stage/publish') return send(response, request, 200, publishCycle(context, { cycle: given.cycle, expectedRevision: given.expectedRevision }), quiet);
    if (path === '/internal/cycles') {
      const labels = Array.isArray(given.labels) && given.labels.length ? given.labels.map(String) : config.labels;
      if (!labels.every(label => /^[a-zA-Z0-9._-]{1,60}$/.test(label)) || labels.length > 12) throw new Refusal(400, 'The list of platforms is not valid.', 'bad_labels');
      const sourceSha = /^[0-9a-f]{40}$/.test(String(given.sourceSha || '')) ? given.sourceSha : '0'.repeat(40);
      const day = /^\d{4}-\d{2}-\d{2}$/.test(String(given.day || '')) ? given.day : new Date().toISOString().slice(0, 10);
      if (given.synthetic === true && config.scope === 'production') throw new Refusal(403, 'Made-up example data is not taken in production.', 'no_synthetic');
      return send(response, request, 201, store.openCycle({ scope: config.scope, day, sourceSha, labels, synthetic: given.synthetic === true }), quiet);
    }
    const cycle = path.match(/^\/internal\/cycles\/([0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]{2,3})\/(samples|stage|publish|fail|status)$/);
    if (cycle) {
      const [, id, what] = cycle;
      if (what === 'samples') {
        const receipt = store.ingest(id, given.report ?? given, typeof given.jobKey === 'string' ? given.jobKey.slice(0, 120) : undefined);
        return send(response, request, receipt.repeated ? 200 : 201, receipt, quiet);
      }
      if (what === 'stage') return send(response, request, 200, store.stageCycle(id), quiet);
      if (what === 'publish') return send(response, request, 200, publishCycle(context, { cycle: id, expectedRevision: given.expectedRevision }), quiet);
      if (what === 'fail') return send(response, request, 200, store.failCycle(id, given.note || 'Marked failed by hand.'), quiet);
      const found = store.cycle(id);
      if (!found) throw new Refusal(404, 'There is no such cycle.', 'no_cycle');
      return send(response, request, 200, { ...found, stages: store.stages(id), summary: summaryOf(store, id) }, quiet);
    }
    throw new Refusal(404, 'There is nothing at that address.', 'not_found');
  }

  const server = http.createServer((request, response) => {
    route(request, response).catch(error => {
      if (error instanceof Refusal) return send(response, request, error.status, { error: error.message, code: error.code }, { 'Cache-Control': 'no-store' });
      log(`A request to ${String(request.url).split('?')[0]} failed: ${error.message}`);
      send(response, request, 500, { error: 'Something went wrong on the server.', code: 'server_error' }, { 'Cache-Control': 'no-store' });
    });
  });
  server.requestTimeout = 30000;
  return { server, context, settle: () => Promise.allSettled([...running]) };
}

function main() {
  const config = readConfig(process.env);
  const store = openStore(join(config.data, 'radar.sqlite'));
  const applied = store.migrate();
  if (applied.length) console.log(`Applied: ${applied.join(', ')}`);
  for (const line of describeConfig(config)) console.log(line);
  if (process.argv.includes('--show-config')) {
    store.close();
    return;
  }
  const app = makeApp({ config, store });
  app.server.listen(config.port, () => console.log(`Radar Runner is listening on port ${config.port}.`));
  for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => app.server.close(() => { store.close(); process.exit(0); }));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
