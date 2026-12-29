import { artifactName } from './dispatch.mjs';
import { readZip } from './zip.mjs';
import { Refusal } from './store.mjs';

const today = () => new Date().toISOString().slice(0, 10);

export function summaryOf(store, cycleId) {
  const cycle = store.cycle(cycleId);
  if (!cycle) return 'No such cycle.';
  if (cycle.phase === 'failed') return `Failed: ${cycle.note || 'no reason recorded'}`;
  const got = cycle.labels.filter(each => each.state === 'received').map(each => each.label);
  const lost = cycle.labels.filter(each => each.state !== 'received').map(each => each.label);
  const rows = store.db.prepare('SELECT s.label, c.fixture, c.result FROM sample s JOIN check_result c ON c.sample_id = s.sample_id WHERE s.cycle_id = ? ORDER BY s.label').all(cycleId);
  const bad = rows.filter(row => row.result !== 'pass');
  const parts = [`${got.length} of ${cycle.labels.length} platforms reported`];
  if (lost.length) parts.push(`missing ${lost.join(' ')}`);
  parts.push(bad.length ? `${bad.length} test not passing (${bad.map(row => `${row.fixture} on ${row.label} ${row.result}`).join(' and ')})` : `${rows.length} of ${rows.length} tests pass`);
  return parts.join(', ').replace(/[^A-Za-z0-9 .,()_-]/g, ' ').slice(0, 180);
}

export async function sampleStage(context, cycleId) {
  const { store, adapter, log } = context;
  const cycle = store.cycle(cycleId);
  const labels = cycle.labels.map(each => each.label);
  store.journal(cycleId, 'sample', { start: true });
  let run;
  try {
    run = await adapter.dispatch({ cycle: cycleId, sourceSha: cycle.source_sha, labels });
    store.journal(cycleId, 'sample', { runId: run.runId });
  } catch (error) {
    store.journal(cycleId, 'sample', { status: 'failed', detail: error.message });
    store.failCycle(cycleId, `The sample could not be started: ${error.message}`);
    return { ok: false, cycle: cycleId, reason: 'dispatch_failed' };
  }
  let done;
  try {
    done = await adapter.wait(run.runId, Date.now() + (context.waitMinutes || 45) * 60000);
  } catch (error) {
    done = { conclusion: 'unreadable', attempt: 1, url: '' };
  }
  store.journal(cycleId, 'sample', { runAttempt: done.attempt });
  if (done.conclusion !== 'success') {
    store.journal(cycleId, 'sample', { status: 'failed', detail: `The run ended as ${done.conclusion}` });
    store.failCycle(cycleId, `The sample run ended as ${done.conclusion}, so nothing was collected.`);
    return { ok: false, cycle: cycleId, reason: 'run_' + done.conclusion };
  }
  let found = [];
  try {
    found = await adapter.artifacts(run.runId);
  } catch (error) {
    log(`Could not list the results of run ${run.runId}: ${error.message}`);
  }
  for (const label of labels) {
    const wanted = artifactName(cycleId, label, done.attempt);
    const artifact = found.find(each => each.name === wanted);
    if (!artifact) {
      store.markLabel(cycleId, label, 'missing', 'No result file came back for this platform.');
      continue;
    }
    try {
      if (artifact.size > 4 * 1024 * 1024) throw new Error('The result file is larger than a report should be.');
      const files = readZip(await artifact.fetch());
      if (files.size !== 1 || !files.has('report.json')) throw new Error('The result file holds something other than one report.');
      let report;
      try {
        report = JSON.parse(files.get('report.json').toString('utf8'));
      } catch (error) {
        throw new Error('The report is not JSON.');
      }
      if (String(report.run) !== String(run.runId)) throw new Error('The report names a different run.');
      if (report.label !== label) throw new Error('The report names a different platform.');
      if (report.cycle !== cycleId) throw new Error('The report names a different cycle.');
      if (report.sourceSha && report.sourceSha !== cycle.source_sha) throw new Error('The report was made from different source.');
      store.ingest(cycleId, report);
    } catch (error) {
      store.markLabel(cycleId, label, 'rejected', error.message.slice(0, 200));
      log(`The report for ${label} in ${cycleId} was set aside: ${error.message}`);
    }
  }
  try {
    store.stageCycle(cycleId);
  } catch (error) {
    store.journal(cycleId, 'sample', { status: 'failed', detail: error.message });
    return { ok: false, cycle: cycleId, reason: error.code || 'not_staged' };
  }
  store.journal(cycleId, 'sample', { status: 'succeeded', detail: done.url });
  return { ok: true, cycle: cycleId };
}

export async function startCycle(context, given) {
  const { store, adapter, config } = context;
  if (!adapter) throw new Refusal(409, 'Starting samples is switched off on this server. Set RADAR_DISPATCH to fake or live.', 'dispatch_off');
  const labels = given && Array.isArray(given.labels) && given.labels.length ? given.labels : config.labels;
  if (!labels.every(label => /^[a-zA-Z0-9._-]{1,60}$/.test(label)) || labels.length > 12) throw new Refusal(400, 'The list of platforms is not valid.', 'bad_labels');
  if (store.activeCycle(config.scope)) throw new Refusal(409, `The cycle ${store.activeCycle(config.scope).cycle_id} is still open. Publish it or mark it failed before starting another.`, 'cycle_open');
  let sourceSha;
  try {
    sourceSha = await adapter.sourceSha();
  } catch (error) {
    throw new Refusal(502, `The trusted source commit could not be read: ${error.message}`, 'no_source');
  }
  const cycle = store.openCycle({ scope: config.scope, day: today(), sourceSha, labels, synthetic: adapter.kind === 'fake' });
  const work = sampleStage(context, cycle.cycle_id)
    .catch(error => {
      context.log(`The sample stage of ${cycle.cycle_id} stopped: ${error.message}`);
      try {
        store.failCycle(cycle.cycle_id, `The sample stage stopped: ${error.message}`);
      } catch (inner) {}
      return { ok: false, cycle: cycle.cycle_id, reason: 'stage_error' };
    })
    .then(async outcome => {
      await tellAemu(context, 'radar-sampled', { cycle: cycle.cycle_id, result: outcome.ok ? 'staged' : 'failed', summary: summaryOf(store, cycle.cycle_id) });
      return outcome;
    });
  return { cycle, work };
}

export function publishCycle(context, given) {
  const { store, config } = context;
  const active = given && given.cycle ? store.cycle(given.cycle) : store.activeCycle(config.scope);
  if (!active) throw new Refusal(409, 'There is no staged cycle to publish. The last published report stays.', 'nothing_staged');
  const made = store.publish(active.cycle_id, given ? given.expectedRevision : undefined, result => {
    const seen = store.latest(() => ({}));
    return seen.published && seen.cycle === result.cycle && seen.revision === result.revision && (!context.smoke || context.smoke(seen) === true);
  });
  return { ...made, summary: summaryOf(store, active.cycle_id) };
}

export async function tellAemu(context, event, values) {
  const { config, log } = context;
  if (!config.aemuUrl || !config.aemuKey) return { sent: false, reason: 'not_set' };
  const send = context.fetcher || fetch;
  for (let tries = 0; tries < 4; tries++) {
    try {
      const answer = await send(config.aemuUrl.replace(/\/+$/, '') + '/event', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-AEMU-Key': config.aemuKey },
        body: JSON.stringify({ event, values }),
        signal: AbortSignal.timeout(15000),
      });
      if (answer.ok) return { sent: true };
      if (answer.status >= 400 && answer.status < 500 && answer.status !== 429) {
        log(`AEMU refused the "${event}" call with ${answer.status}.`);
        return { sent: false, reason: 'refused' };
      }
    } catch (error) {
      log(`AEMU could not be reached for "${event}": ${error.message}`);
    }
    await new Promise(done => setTimeout(done, context.retryMs ?? 5000 * (tries + 1)));
  }
  return { sent: false, reason: 'unreachable' };
}
