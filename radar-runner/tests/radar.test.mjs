import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { openStore, Refusal } from '../apps/web/store.mjs';
import { makeApp, readConfig } from '../apps/web/server.mjs';
import { FakeAdapter } from '../apps/web/dispatch.mjs';
import { readZip, writeZip } from '../apps/web/zip.mjs';
import { classify, compareReports, compareTools, validateReport } from '../packages/contracts/contracts.mjs';
import { buildCategory } from '../packages/probe/probe.mjs';

const before = JSON.parse(readFileSync(new URL('../samples/sample-before.json', import.meta.url), 'utf8'));
const after = JSON.parse(readFileSync(new URL('../samples/sample-after.json', import.meta.url), 'utf8'));
const KEY = 'test-admin-key';

function fresh() {
  const store = openStore(':memory:');
  store.migrate();
  return store;
}

function loadExamples(store) {
  const made = [];
  for (const report of [before, after]) {
    const cycle = store.openCycle({ scope: 'staging', day: report.observedAt.slice(0, 10), sourceSha: '0'.repeat(40), labels: [report.label], synthetic: true });
    const receipt = store.ingest(cycle.cycle_id, report);
    store.stageCycle(cycle.cycle_id);
    store.publish(cycle.cycle_id);
    made.push({ cycle: cycle.cycle_id, sample: receipt.sample });
  }
  return made;
}

function real(label, run, result, extra) {
  return { schema: 1, observedAt: '2031-05-01T07:00:00Z', label, os: 'linux', arch: 'x64', collector: 'path-v2', probe: 'path-v2', image: '20310501.1', run: String(run), attempt: '1', tools: { node: { status: 'found', version: '24.1.0' }, git: { status: 'found', version: '2.50.0' }, dotnet: { status: 'found', version: '10.0.100' } }, sdks: ['10.0.100', '8.0.400'], tests: [{ fixture: 'dotnet-hello', recipe: 'default-v1', result: result || 'pass' }], ...extra };
}

async function serve(options) {
  const store = options.store || fresh();
  const config = { ...readConfig({}), adminKey: KEY, dispatch: options.dispatch || 'off', labels: options.labels || ['ubuntu-latest'], aemuUrl: options.aemuUrl || '', aemuKey: options.aemuKey || '', scope: options.scope || 'staging' };
  const app = makeApp({ config, store, adapter: options.adapter, log: () => {}, fetcher: options.fetcher, retryMs: 1, smoke: options.smoke });
  await new Promise(done => app.server.listen(0, '127.0.0.1', done));
  const base = `http://127.0.0.1:${app.server.address().port}`;
  const call = async (method, path, body, headers) => {
    const answer = await fetch(base + path, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await answer.text();
    let parsed = null;
    try {
      parsed = JSON.parse(text);
    } catch (error) {}
    return { status: answer.status, body: parsed, text, headers: answer.headers };
  };
  const admin = (path, body) => call('POST', path, body || {}, { 'X-Radar-Key': KEY });
  return { store, app, base, call, admin, close: () => new Promise(done => app.server.close(done)) };
}

function fakeReport({ label, runId, cycle, sourceSha, scenario }) {
  return real(label, runId, scenario === 'fixture_failed' ? 'compile_failed' : 'pass', { synthetic: true, cycle, sourceSha, observedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z') });
}

test('the kit examples compare the way the kit says', () => {
  const a = validateReport(before).report;
  const b = validateReport(after).report;
  assert.deepEqual(compareTools(a, b).map(each => each.kind), ['default_changed', 'inconclusive', 'no_longer_on_path']);
  assert.deepEqual(compareTools(a, a), []);
  assert.equal(classify(a.tests[0], b.tests[0]), 'recheck_required');
  assert.equal(classify(a.tests[0], { ...b.tests[0], recipe: 'r2' }), 'incomparable');
  assert.equal(classify(a.tests[0], { ...b.tests[0], result: 'infrastructure_failed' }), 'inconclusive');
});

test('a tool that could not be read is not reported as removed', () => {
  const found = compareReports(validateReport(before).report, validateReport(after).report);
  const git = found.tools.find(each => each.name === 'git');
  assert.equal(git.kind, 'inconclusive');
  assert.notEqual(git.kind, 'no_longer_on_path');
  assert.match(git.words, /no claim/);
});

test('samples from different architectures are not compared', () => {
  const a = validateReport(before).report;
  const b = validateReport({ ...after, arch: 'arm64' }).report;
  assert.throws(() => compareTools(a, b), /incomparable/);
  const found = compareReports(a, b);
  assert.equal(found.comparable, false);
  assert.match(found.reason, /arch/);
  assert.deepEqual(found.tests, []);
});

test('sending the same report twice is harmless', () => {
  const store = fresh();
  const cycle = store.openCycle({ scope: 'staging', day: '2031-05-01', sourceSha: 'a'.repeat(40), labels: ['ubuntu-latest'], synthetic: false });
  const first = store.ingest(cycle.cycle_id, real('ubuntu-latest', 501));
  const second = store.ingest(cycle.cycle_id, real('ubuntu-latest', 501));
  assert.equal(first.repeated, false);
  assert.equal(second.repeated, true);
  assert.equal(second.sample, first.sample);
  assert.equal(second.sha, first.sha);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM sample').get().count, 1);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM tool').get().count, 3);
});

test('a different report for the same job is refused and the first stands', () => {
  const store = fresh();
  const cycle = store.openCycle({ scope: 'staging', day: '2031-05-01', sourceSha: 'a'.repeat(40), labels: ['ubuntu-latest'], synthetic: false });
  const first = store.ingest(cycle.cycle_id, real('ubuntu-latest', 502));
  assert.throws(() => store.ingest(cycle.cycle_id, real('ubuntu-latest', 502, 'compile_failed')), error => error instanceof Refusal && error.status === 409 && error.code === 'conflict');
  assert.equal(store.db.prepare('SELECT result FROM check_result WHERE sample_id = ?').get(first.sample).result, 'pass');
});

test('reports with anything unexpected are refused', () => {
  assert.equal(validateReport({ ...real('ubuntu-latest', 1), label: 'ubuntu latest; rm -rf' }).ok, false);
  assert.equal(validateReport({ ...real('ubuntu-latest', 1), tools: { curl: { status: 'found', version: '8.0.0' } } }).ok, false);
  assert.equal(validateReport({ ...real('ubuntu-latest', 1), tools: { node: { status: 'found', version: '/home/someone/node' } } }).ok, false);
  assert.equal(validateReport({ ...real('ubuntu-latest', 1), tests: [{ fixture: 'someone-elses', recipe: 'x', result: 'pass' }] }).ok, false);
  assert.equal(validateReport({ ...real('ubuntu-latest', 1), padding: 'x'.repeat(70000) }).ok, false);
  const kept = validateReport({ ...real('ubuntu-latest', 1), secret: 'do not keep me', env: { TOKEN: 'abc' } });
  assert.equal(kept.ok, true);
  assert.equal(JSON.stringify(kept.report).includes('do not keep me'), false);
  assert.equal(JSON.stringify(kept.report).includes('TOKEN'), false);
});

test('made-up data and real data are kept apart', () => {
  const store = fresh();
  const cycle = store.openCycle({ scope: 'staging', day: '2031-05-01', sourceSha: 'a'.repeat(40), labels: ['ubuntu-latest'], synthetic: false });
  assert.throws(() => store.ingest(cycle.cycle_id, before), error => error.code === 'synthetic_mismatch');
  store.failCycle(cycle.cycle_id, 'test');
  loadExamples(store);
  assert.equal(store.latest(() => ({})).synthetic, true);
  assert.equal(store.removeSynthetic().cycles, 2);
  assert.equal(store.latest(() => ({})).published, false);
  assert.equal(store.db.prepare('SELECT COUNT(*) AS count FROM report').get().count, 0);
});

test('the public pages and the read-only API serve the examples', async () => {
  const site = await serve({});
  const [first, second] = loadExamples(site.store);
  const page = await site.call('GET', '/');
  assert.equal(page.status, 200);
  assert.match(page.text, /What changed since my last green build\?/);
  assert.match(page.text, /id="synthetic"/);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  const latest = await site.call('GET', '/api/v1/latest');
  assert.equal(latest.body.cycle, second.cycle);
  assert.equal(latest.body.synthetic, true);
  assert.equal(latest.body.platforms.length, 1);
  assert.equal(latest.body.platforms[0].stale, false);
  const again = await site.call('GET', '/api/v1/latest', null, { 'If-None-Match': latest.headers.get('etag') });
  assert.equal(again.status, 304);
  const compared = await site.call('GET', `/api/v1/compare?from=${first.sample}&to=${second.sample}`);
  assert.equal(compared.status, 200);
  assert.equal(compared.body.comparable, true);
  assert.equal(compared.body.tests[0].verdict, 'recheck_required');
  assert.match(compared.body.warnings[0], /made-up example data/);
  const images = await site.call('GET', '/api/v1/images?label=ubuntu-latest');
  assert.deepEqual(images.body.images.map(each => each.image).sort(), ['example-A', 'example-B']);
  const report = await site.call('GET', `/api/v1/reports/${first.sample}.json`);
  assert.equal(report.body.image, 'example-A');
  assert.match(report.headers.get('cache-control'), /immutable/);
  assert.equal((await site.call('GET', '/api/v1/reports/0000000000000000.json')).status, 404);
  assert.equal((await site.call('GET', '/api/v1/compare?from=x&to=y')).status, 400);
  assert.equal((await site.call('GET', '/../../package.json')).status, 404);
  assert.equal((await site.call('DELETE', '/api/v1/latest')).status, 405);
  await site.close();
});

test('the private routes need the admin key', async () => {
  const site = await serve({});
  assert.equal((await site.call('POST', '/internal/cycles', {})).status, 401);
  assert.equal((await site.call('POST', '/internal/cycles', {}, { 'X-Radar-Key': 'wrong' })).status, 401);
  assert.equal((await site.admin('/internal/cycles', {})).status, 201);
  assert.equal((await site.admin('/internal/cycles', {})).status, 409);
  assert.equal((await site.admin('/internal/stage/start')).status, 409);
  await site.close();
  const closed = openStore(':memory:');
  closed.migrate();
  const app = makeApp({ config: { ...readConfig({}), adminKey: '' }, store: closed, log: () => {} });
  await new Promise(done => app.server.listen(0, '127.0.0.1', done));
  const answer = await fetch(`http://127.0.0.1:${app.server.address().port}/internal/cycles`, { method: 'POST', headers: { 'X-Radar-Key': '' } });
  assert.equal(answer.status, 503);
  await new Promise(done => app.server.close(done));
});

test('unpublished samples stay private', async () => {
  const site = await serve({});
  const opened = await site.admin('/internal/cycles', { day: '2031-05-01' });
  const sent = await site.admin(`/internal/cycles/${opened.body.cycle_id}/samples`, real('ubuntu-latest', 600));
  assert.equal(sent.status, 201);
  assert.equal((await site.call('GET', `/api/v1/reports/${sent.body.sample}.json`)).status, 404);
  assert.equal((await site.call('GET', '/api/v1/samples')).body.total, 0);
  assert.equal((await site.admin(`/internal/cycles/${opened.body.cycle_id}/samples`, real('ubuntu-latest', 600))).status, 200);
  assert.equal((await site.admin(`/internal/cycles/${opened.body.cycle_id}/samples`, real('ubuntu-latest', 600, 'run_failed'))).status, 409);
  assert.equal((await site.admin(`/internal/cycles/${opened.body.cycle_id}/publish`)).status, 409);
  assert.equal((await site.admin(`/internal/cycles/${opened.body.cycle_id}/stage`)).status, 200);
  const published = await site.admin(`/internal/cycles/${opened.body.cycle_id}/publish`, { expectedRevision: 0 });
  assert.equal(published.body.revision, 1);
  assert.equal((await site.admin(`/internal/cycles/${opened.body.cycle_id}/publish`)).body.repeated, true);
  assert.equal((await site.call('GET', `/api/v1/reports/${sent.body.sample}.json`)).status, 200);
  const latest = (await site.call('GET', '/api/v1/latest')).body;
  assert.equal(latest.synthetic, false);
  assert.match(latest.platforms[0].evidence.run, /github\.com\/Mapleware-apps\/AEMU-Samples\/actions\/runs\/600\/attempts\/1$/);
  await site.close();
});

test('a fake run that succeeds is collected, staged, reported to AEMU and published', async () => {
  const calls = [];
  const fetcher = async (url, options) => {
    calls.push({ url, key: options.headers['X-AEMU-Key'], body: JSON.parse(options.body) });
    return { ok: true, status: 200 };
  };
  const site = await serve({ dispatch: 'fake', adapter: new FakeAdapter('success', fakeReport, 1000), aemuUrl: 'https://runner.example/hook', aemuKey: 'aemu_test', fetcher });
  const started = await site.admin('/internal/stage/start');
  assert.equal(started.status, 202);
  assert.equal((await site.admin('/internal/stage/start')).status, 409);
  await site.app.settle();
  const cycle = site.store.cycle(started.body.cycle);
  assert.equal(cycle.phase, 'staged');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://runner.example/hook/event');
  assert.equal(calls[0].key, 'aemu_test');
  assert.deepEqual({ event: calls[0].body.event, cycle: calls[0].body.values.cycle, result: calls[0].body.values.result }, { event: 'radar-sampled', cycle: started.body.cycle, result: 'staged' });
  assert.match(calls[0].body.values.summary, /1 of 1 platforms reported, 1 of 1 tests pass/);
  assert.equal((await site.call('GET', '/api/v1/latest')).body.published, false);
  const published = await site.admin('/internal/stage/publish');
  assert.equal(published.status, 200);
  assert.equal(published.body.revision, 1);
  const latest = await site.call('GET', '/api/v1/latest');
  assert.equal(latest.body.cycle, started.body.cycle);
  assert.equal(latest.body.synthetic, true);
  assert.equal(latest.body.platforms[0].evidence.run, undefined);
  assert.equal((await site.admin('/internal/stage/publish')).status, 409);
  assert.equal(site.store.stages(started.body.cycle)[0].status, 'succeeded');
  await site.close();
});

test('a failing test project is kept as data, not treated as a broken run', async () => {
  const site = await serve({ dispatch: 'fake', adapter: new FakeAdapter('fixture_failed', fakeReport, 1000) });
  const started = await site.admin('/internal/stage/start');
  await site.app.settle();
  assert.equal(site.store.cycle(started.body.cycle).phase, 'staged');
  const published = await site.admin('/internal/stage/publish');
  assert.equal(published.status, 200);
  assert.match(published.body.summary, /1 test not passing \(dotnet-hello on ubuntu-latest compile_failed\)/);
  assert.equal((await site.call('GET', '/api/v1/latest')).body.platforms[0].tests[0].result, 'compile_failed');
  await site.close();
});

test('an interrupted run fails the cycle and leaves the last report showing', async () => {
  const store = fresh();
  const good = await serve({ store, dispatch: 'fake', adapter: new FakeAdapter('success', fakeReport, 1000) });
  const first = await good.admin('/internal/stage/start');
  await good.app.settle();
  await good.admin('/internal/stage/publish');
  await good.close();
  const calls = [];
  const bad = await serve({ store, dispatch: 'fake', adapter: new FakeAdapter('interrupted', fakeReport, 2000), aemuUrl: 'https://runner.example/hook', aemuKey: 'k', fetcher: async (url, options) => { calls.push(JSON.parse(options.body)); return { ok: true, status: 200 }; } });
  const second = await bad.admin('/internal/stage/start');
  await bad.app.settle();
  assert.equal(store.cycle(second.body.cycle).phase, 'failed');
  assert.equal(calls[0].values.result, 'failed');
  assert.equal((await bad.admin('/internal/stage/publish')).status, 409);
  const latest = await bad.call('GET', '/api/v1/latest');
  assert.equal(latest.body.cycle, first.body.cycle);
  assert.equal(latest.body.revision, 1);
  await bad.close();
});

test('missing, unsafe and garbled result files are set aside', async () => {
  for (const scenario of ['missing_artifact', 'unsafe_archive', 'garbled', 'dispatch_failed']) {
    const site = await serve({ dispatch: 'fake', adapter: new FakeAdapter(scenario, fakeReport, 1000) });
    const started = await site.admin('/internal/stage/start');
    await site.app.settle();
    assert.equal(site.store.cycle(started.body.cycle).phase, 'failed', scenario);
    assert.equal(site.store.db.prepare('SELECT COUNT(*) AS count FROM sample').get().count, 0, scenario);
    await site.close();
  }
});

test('one missing platform still publishes, and shows the gap', async () => {
  const store = fresh();
  const both = await serve({ store, dispatch: 'fake', labels: ['ubuntu-latest', 'windows-latest'], adapter: new FakeAdapter('success', fakeReport, 1000) });
  await both.admin('/internal/stage/start');
  await both.app.settle();
  await both.admin('/internal/stage/publish');
  await both.close();
  const one = await serve({ store, dispatch: 'fake', labels: ['ubuntu-latest', 'windows-latest'], adapter: new FakeAdapter('one_missing', fakeReport, 2000) });
  const started = await one.admin('/internal/stage/start');
  await one.app.settle();
  assert.equal((await one.admin('/internal/stage/publish')).status, 200);
  const latest = (await one.call('GET', '/api/v1/latest')).body;
  assert.equal(latest.cycle, started.body.cycle);
  assert.deepEqual(latest.missing, ['windows-latest']);
  assert.deepEqual(latest.platforms.map(each => [each.label, each.stale]), [['ubuntu-latest', false], ['windows-latest', true]]);
  await one.close();
});

test('a publish that fails its check is taken back', async () => {
  const store = fresh();
  const good = await serve({ store, dispatch: 'fake', adapter: new FakeAdapter('success', fakeReport, 1000) });
  const first = await good.admin('/internal/stage/start');
  await good.app.settle();
  await good.admin('/internal/stage/publish');
  await good.close();
  const bad = await serve({ store, dispatch: 'fake', adapter: new FakeAdapter('success', fakeReport, 2000), smoke: () => false });
  const second = await bad.admin('/internal/stage/start');
  await bad.app.settle();
  assert.equal((await bad.admin('/internal/stage/publish')).status, 500);
  assert.equal((await bad.call('GET', '/api/v1/latest')).body.cycle, first.body.cycle);
  assert.equal(store.cycle(second.body.cycle).phase, 'failed');
  assert.equal(store.pointer().revision, 1);
  await bad.close();
});

test('an older revision cannot be published over a newer one', async () => {
  const site = await serve({ dispatch: 'fake', adapter: new FakeAdapter('success', fakeReport, 1000) });
  const started = await site.admin('/internal/stage/start');
  await site.app.settle();
  const answer = await site.admin('/internal/stage/publish', { expectedRevision: 7 });
  assert.equal(answer.status, 409);
  assert.equal(answer.body.code, 'revision_moved');
  assert.equal(site.store.cycle(started.body.cycle).phase, 'staged');
  await site.close();
});

test('fake runs are marked as example data and refused in production', async () => {
  const site = await serve({ dispatch: 'fake', adapter: new FakeAdapter('success', fakeReport, 1000) });
  const started = await site.admin('/internal/stage/start');
  await site.app.settle();
  assert.equal(site.store.cycle(started.body.cycle).synthetic, true);
  await site.close();
  const store = fresh();
  assert.throws(() => makeApp({ config: { ...readConfig({ RADAR_ENV: 'production', RADAR_DISPATCH: 'fake' }), adminKey: KEY }, store, log: () => {} }), /not allowed in production/);
  const live = await serve({ store, scope: 'production' });
  assert.equal((await live.admin('/internal/cycles', { synthetic: true })).status, 403);
  await live.close();
});

test('the zip reader takes one small file and refuses the rest', () => {
  const fine = readZip(writeZip({ 'report.json': '{"a":1}' }));
  assert.equal(fine.get('report.json').toString(), '{"a":1}');
  assert.throws(() => readZip(writeZip({ '../x': 'a' })), /not allowed/);
  assert.throws(() => readZip(Buffer.from('not a zip at all, just some text here')), /not a zip/);
  assert.throws(() => readZip(writeZip({ 'big.bin': Buffer.alloc(300 * 1024) })), /too large/);
});

test('build output is sorted into SDK, source and machine failures', () => {
  assert.equal(buildCategory('error NETSDK1045: The current .NET SDK does not support targeting .NET 10.0')[0], 'sdk_unavailable');
  assert.equal(buildCategory('error NU1101: Unable to find package Microsoft.NETCore.App.Ref')[0], 'sdk_unavailable');
  assert.equal(buildCategory('Program.cs(1,1): error CS1002: ; expected')[0], 'compile_failed');
  assert.equal(buildCategory('error NU1301: Unable to load the service index for source')[0], 'infrastructure_failed');
});
