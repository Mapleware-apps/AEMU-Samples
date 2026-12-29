import { DatabaseSync } from 'node:sqlite';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalText, compareReports, digest, validateReport } from '../../packages/contracts/contracts.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = resolve(HERE, '../../db/migrations');

export class Refusal extends Error {
  constructor(status, message, code) {
    super(message);
    this.status = status;
    this.code = code || 'refused';
  }
}

const now = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');

export function openStore(file) {
  if (file !== ':memory:') mkdirSync(dirname(resolve(file)), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA foreign_keys=ON');
  if (file !== ':memory:') db.exec('PRAGMA journal_mode=WAL');
  db.exec('CREATE TABLE IF NOT EXISTS migration(name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  return new Store(db);
}

export class Store {
  constructor(db) {
    this.db = db;
  }

  close() {
    this.db.close();
  }

  inside(work) {
    this.db.exec('BEGIN IMMEDIATE');
    try {
      const made = work();
      this.db.exec('COMMIT');
      return made;
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
  }

  migrate() {
    const done = new Set(this.db.prepare('SELECT name FROM migration').all().map(row => row.name));
    const applied = [];
    for (const name of readdirSync(MIGRATIONS).filter(each => each.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      const sql = readFileSync(join(MIGRATIONS, name), 'utf8');
      this.inside(() => {
        this.db.exec(sql);
        this.db.prepare('INSERT INTO migration(name, applied_at) VALUES(?, ?)').run(name, now());
      });
      applied.push(name);
    }
    return applied;
  }

  openCycle({ scope, day, sourceSha, labels, synthetic }) {
    return this.inside(() => {
      const busy = this.db.prepare("SELECT cycle_id FROM cycle WHERE scope = ? AND phase IN ('open','staged')").get(scope);
      if (busy) throw new Refusal(409, `The cycle ${busy.cycle_id} is still open. Publish it or mark it failed before starting another.`, 'cycle_open');
      const count = this.db.prepare('SELECT COUNT(*) AS count FROM cycle WHERE day_utc = ?').get(day).count;
      const id = `${day}.${String(count + 1).padStart(2, '0')}`;
      this.db.prepare("INSERT INTO cycle(cycle_id, day_utc, source_sha, phase, opened_at, scope, synthetic) VALUES(?, ?, ?, 'open', ?, ?, ?)").run(id, day, sourceSha, now(), scope, synthetic ? 1 : 0);
      for (const label of labels) this.db.prepare("INSERT INTO cycle_label(cycle_id, label, state) VALUES(?, ?, 'expected')").run(id, label);
      return this.cycle(id);
    });
  }

  cycle(id) {
    const found = this.db.prepare('SELECT * FROM cycle WHERE cycle_id = ?').get(id);
    if (!found) return null;
    return { ...found, synthetic: !!found.synthetic, labels: this.db.prepare('SELECT label, state, note FROM cycle_label WHERE cycle_id = ? ORDER BY label').all(id) };
  }

  activeCycle(scope) {
    const found = this.db.prepare("SELECT cycle_id FROM cycle WHERE scope = ? AND phase IN ('open','staged') ORDER BY opened_at DESC").get(scope);
    return found ? this.cycle(found.cycle_id) : null;
  }

  ingest(cycleId, given, jobKey) {
    const checked = validateReport(given);
    if (!checked.ok) throw new Refusal(422, 'The report was not accepted: ' + checked.problems.join('; '), 'invalid_report');
    const report = checked.report;
    return this.inside(() => {
      const cycle = this.db.prepare('SELECT * FROM cycle WHERE cycle_id = ?').get(cycleId);
      if (!cycle) throw new Refusal(404, 'There is no such cycle.', 'no_cycle');
      if (report.cycle && report.cycle !== cycleId) throw new Refusal(422, 'The report was made for a different cycle.', 'wrong_cycle');
      if (report.synthetic !== !!cycle.synthetic) throw new Refusal(422, cycle.synthetic ? 'Only made-up example reports go in an example cycle.' : 'A made-up example report cannot go in a real cycle.', 'synthetic_mismatch');
      const key = jobKey || `${report.label}|${report.arch}|baseline`;
      const attempt = Number(report.attempt);
      const before = this.db.prepare('SELECT sample_id, payload_sha, cycle_id FROM sample WHERE run_id = ? AND attempt = ? AND job_key = ?').get(report.run, attempt, key);
      if (before) {
        if (before.payload_sha !== checked.sha) throw new Refusal(409, 'A different report was already accepted for this job. The first one stands.', 'conflict');
        return { sample: before.sample_id, sha: before.payload_sha, cycle: before.cycle_id, repeated: true };
      }
      if (cycle.phase !== 'open') throw new Refusal(409, `The cycle ${cycleId} is ${cycle.phase}, so it takes no more reports.`, 'cycle_closed');
      const id = createHash('sha256').update(`${report.run}|${attempt}|${key}`).digest('hex').slice(0, 16);
      this.db.prepare('INSERT INTO sample(sample_id, cycle_id, label, os, arch, image, collector, run_id, attempt, job_key, observed_at, payload_sha, synthetic, sdks, source_sha) VALUES(?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .run(id, cycleId, report.label, report.os, report.arch, report.image, report.collector, report.run, attempt, key, report.observedAt, checked.sha, report.synthetic ? 1 : 0, report.sdks ? JSON.stringify(report.sdks) : null, report.sourceSha);
      for (const [name, tool] of Object.entries(report.tools)) {
        this.db.prepare('INSERT INTO tool(sample_id, name, status, version) VALUES(?, ?, ?, ?)').run(id, name, tool.status, tool.version ?? null);
      }
      for (const test of report.tests) {
        this.db.prepare('INSERT INTO check_result(sample_id, fixture, recipe, result, evidence) VALUES(?, ?, ?, ?, ?)').run(id, test.fixture, test.recipe, test.result, test.category ?? null);
      }
      const body = canonicalText(report);
      this.db.prepare("INSERT OR IGNORE INTO report(payload_sha, kind, bytes, body, stored_at) VALUES(?, 'sample', ?, ?, ?)").run(checked.sha, Buffer.byteLength(body), body, now());
      this.db.prepare("INSERT INTO cycle_label(cycle_id, label, state) VALUES(?, ?, 'received') ON CONFLICT(cycle_id, label) DO UPDATE SET state = 'received', note = NULL").run(cycleId, report.label);
      return { sample: id, sha: checked.sha, cycle: cycleId, repeated: false };
    });
  }

  markLabel(cycleId, label, state, note) {
    this.db.prepare('UPDATE cycle_label SET state = ?, note = ? WHERE cycle_id = ? AND label = ? AND state = ?').run(state, note ?? null, cycleId, label, 'expected');
  }

  failCycle(cycleId, note) {
    return this.inside(() => {
      const cycle = this.db.prepare('SELECT phase FROM cycle WHERE cycle_id = ?').get(cycleId);
      if (!cycle) throw new Refusal(404, 'There is no such cycle.', 'no_cycle');
      if (cycle.phase === 'published') throw new Refusal(409, 'That cycle is already published.', 'published');
      this.db.prepare("UPDATE cycle SET phase = 'failed', closed_at = ?, note = ? WHERE cycle_id = ?").run(now(), String(note || '').slice(0, 300), cycleId);
      return this.cycle(cycleId);
    });
  }

  stageCycle(cycleId) {
    const made = this.inside(() => {
      const cycle = this.db.prepare('SELECT phase FROM cycle WHERE cycle_id = ?').get(cycleId);
      if (!cycle) throw new Refusal(404, 'There is no such cycle.', 'no_cycle');
      if (cycle.phase === 'staged') return this.cycle(cycleId);
      if (cycle.phase !== 'open') throw new Refusal(409, `The cycle ${cycleId} is ${cycle.phase}.`, 'cycle_closed');
      this.db.prepare("UPDATE cycle_label SET state = 'missing' WHERE cycle_id = ? AND state = 'expected'").run(cycleId);
      const received = this.db.prepare("SELECT COUNT(*) AS count FROM cycle_label WHERE cycle_id = ? AND state = 'received'").get(cycleId).count;
      if (!received) {
        this.db.prepare("UPDATE cycle SET phase = 'failed', closed_at = ?, note = ? WHERE cycle_id = ?").run(now(), 'No platform produced a valid report.', cycleId);
        return null;
      }
      this.db.prepare("UPDATE cycle SET phase = 'staged' WHERE cycle_id = ?").run(cycleId);
      return this.cycle(cycleId);
    });
    if (!made) throw new Refusal(409, 'No platform produced a valid report, so the cycle failed and the last published report stays.', 'no_coverage');
    return made;
  }

  pointer() {
    const found = this.db.prepare('SELECT p.cycle_id, q.revision, q.published_at, q.manifest_sha FROM public_pointer p JOIN publication q ON q.cycle_id = p.cycle_id WHERE p.singleton = 1').get();
    return found || null;
  }

  manifest(cycleId) {
    const cycle = this.cycle(cycleId);
    const samples = this.db.prepare('SELECT sample_id, label, payload_sha FROM sample WHERE cycle_id = ? ORDER BY label, sample_id').all(cycleId);
    return { cycle: cycleId, day: cycle.day_utc, sourceSha: cycle.source_sha, synthetic: cycle.synthetic, labels: cycle.labels.map(each => ({ label: each.label, state: each.state })), samples };
  }

  publish(cycleId, expectedRevision, check) {
    const before = this.pointer();
    const made = this.inside(() => {
      const cycle = this.db.prepare('SELECT phase FROM cycle WHERE cycle_id = ?').get(cycleId);
      if (!cycle) throw new Refusal(404, 'There is no such cycle.', 'no_cycle');
      const current = this.pointer();
      const revision = current ? current.revision : 0;
      if (cycle.phase === 'published') {
        const mine = this.db.prepare('SELECT revision, manifest_sha FROM publication WHERE cycle_id = ?').get(cycleId);
        return { cycle: cycleId, revision: mine.revision, manifest: mine.manifest_sha, repeated: true };
      }
      if (cycle.phase !== 'staged') throw new Refusal(409, `The cycle ${cycleId} is ${cycle.phase}, not staged.`, 'not_staged');
      if (expectedRevision !== undefined && expectedRevision !== null && Number(expectedRevision) !== revision) {
        throw new Refusal(409, `The published revision is ${revision}, not ${expectedRevision}. Someone else published in between.`, 'revision_moved');
      }
      const manifest = this.manifest(cycleId);
      const sha = digest(manifest);
      const body = canonicalText(manifest);
      this.db.prepare("INSERT OR IGNORE INTO report(payload_sha, kind, bytes, body, stored_at) VALUES(?, 'manifest', ?, ?, ?)").run(sha, Buffer.byteLength(body), body, now());
      this.db.prepare('INSERT INTO publication(cycle_id, manifest_sha, published_at, revision) VALUES(?, ?, ?, ?)').run(cycleId, sha, now(), revision + 1);
      this.db.prepare('INSERT INTO public_pointer(singleton, cycle_id) VALUES(1, ?) ON CONFLICT(singleton) DO UPDATE SET cycle_id = excluded.cycle_id').run(cycleId);
      this.db.prepare("UPDATE cycle SET phase = 'published', closed_at = ? WHERE cycle_id = ?").run(now(), cycleId);
      this.db.prepare("INSERT OR IGNORE INTO delivery(event_key, cycle_id, kind) VALUES(?, ?, 'published')").run(`published:${cycleId}`, cycleId);
      return { cycle: cycleId, revision: revision + 1, manifest: sha, repeated: false };
    });
    if (made.repeated || !check) return made;
    let fine = false;
    try {
      fine = check(made) === true;
    } catch (error) {
      fine = false;
    }
    if (fine) return made;
    this.inside(() => {
      const current = this.pointer();
      if (!current || current.cycle_id !== cycleId || current.revision !== made.revision) return;
      if (before) this.db.prepare('UPDATE public_pointer SET cycle_id = ? WHERE singleton = 1').run(before.cycle_id);
      else this.db.prepare('DELETE FROM public_pointer WHERE singleton = 1').run();
      this.db.prepare('DELETE FROM delivery WHERE event_key = ?').run(`published:${cycleId}`);
      this.db.prepare('DELETE FROM publication WHERE cycle_id = ?').run(cycleId);
      this.db.prepare("UPDATE cycle SET phase = 'failed', closed_at = ?, note = ? WHERE cycle_id = ?").run(now(), 'Published, then taken back because the check of the public page failed.', cycleId);
    });
    throw new Refusal(500, 'The report was published, failed its check, and was taken back. The earlier report is showing.', 'smoke_failed');
  }

  journal(cycleId, stage, patch) {
    const last = this.db.prepare('SELECT MAX(attempt) AS attempt FROM stage WHERE cycle_id = ? AND stage = ?').get(cycleId, stage).attempt;
    if (patch.start) {
      const attempt = (last || 0) + 1;
      this.db.prepare("INSERT INTO stage(cycle_id, stage, attempt, status, started_at) VALUES(?, ?, ?, 'started', ?)").run(cycleId, stage, attempt, now());
      return attempt;
    }
    const sets = [];
    const values = [];
    for (const [column, value] of Object.entries({ status: patch.status, run_id: patch.runId, run_attempt: patch.runAttempt, detail: patch.detail === undefined ? undefined : String(patch.detail).slice(0, 300) })) {
      if (value === undefined) continue;
      sets.push(`${column} = ?`);
      values.push(value);
    }
    if (patch.status && patch.status !== 'started') {
      sets.push('finished_at = ?');
      values.push(now());
    }
    if (sets.length) this.db.prepare(`UPDATE stage SET ${sets.join(', ')} WHERE cycle_id = ? AND stage = ? AND attempt = ?`).run(...values, cycleId, stage, last);
    return last;
  }

  stages(cycleId) {
    return this.db.prepare('SELECT stage, attempt, status, run_id, run_attempt, detail, started_at, finished_at FROM stage WHERE cycle_id = ? ORDER BY started_at, attempt').all(cycleId);
  }

  sampleRow(id) {
    return this.db.prepare('SELECT * FROM sample WHERE sample_id = ?').get(id) || null;
  }

  reportOf(sha) {
    const found = this.db.prepare('SELECT body, kind FROM report WHERE payload_sha = ?').get(sha);
    return found ? { kind: found.kind, body: JSON.parse(found.body), text: found.body } : null;
  }

  isPublic(sampleId) {
    const pointer = this.pointer();
    if (!pointer) return false;
    return !!this.db.prepare('SELECT 1 AS yes FROM sample s JOIN publication q ON q.cycle_id = s.cycle_id WHERE s.sample_id = ? AND q.revision <= ?').get(sampleId, pointer.revision);
  }

  publicSample(row, links) {
    const report = this.reportOf(row.payload_sha).body;
    return {
      id: row.sample_id,
      cycle: row.cycle_id,
      label: row.label,
      os: row.os,
      arch: row.arch,
      image: row.image,
      observedAt: row.observed_at,
      synthetic: !!row.synthetic,
      tools: report.tools,
      sdks: report.sdks ?? null,
      tests: report.tests,
      evidence: links(row),
    };
  }

  latest(links) {
    const pointer = this.pointer();
    if (!pointer) return { published: false, cycle: null, revision: 0, platforms: [], synthetic: false };
    const seen = new Set();
    const rows = this.db.prepare('SELECT s.* FROM sample s JOIN publication q ON q.cycle_id = s.cycle_id WHERE q.revision <= ? ORDER BY q.revision DESC, s.observed_at DESC, s.sample_id').all(pointer.revision)
      .filter(row => {
        const key = `${row.label}|${row.arch}`;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .sort((a, b) => a.label.localeCompare(b.label) || a.arch.localeCompare(b.arch));
    const coverage = this.db.prepare('SELECT label, state FROM cycle_label WHERE cycle_id = ? ORDER BY label').all(pointer.cycle_id);
    const platforms = rows.map(row => ({ ...this.publicSample(row, links), stale: row.cycle_id !== pointer.cycle_id }));
    return {
      published: true,
      cycle: pointer.cycle_id,
      revision: pointer.revision,
      publishedAt: pointer.published_at,
      synthetic: platforms.some(each => each.synthetic),
      coverage,
      missing: coverage.filter(each => each.state !== 'received').map(each => each.label),
      platforms,
    };
  }

  samples(label, limit, offset) {
    const pointer = this.pointer();
    if (!pointer) return { total: 0, samples: [] };
    const where = label ? 'AND s.label = ?' : '';
    const args = label ? [pointer.revision, label] : [pointer.revision];
    const total = this.db.prepare(`SELECT COUNT(*) AS count FROM sample s JOIN publication q ON q.cycle_id = s.cycle_id WHERE q.revision <= ? ${where}`).get(...args).count;
    const rows = this.db.prepare(`SELECT s.sample_id, s.cycle_id, s.label, s.os, s.arch, s.image, s.observed_at, s.synthetic FROM sample s JOIN publication q ON q.cycle_id = s.cycle_id WHERE q.revision <= ? ${where} ORDER BY s.observed_at DESC LIMIT ? OFFSET ?`).all(...args, limit, offset);
    return { total, samples: rows.map(row => ({ id: row.sample_id, cycle: row.cycle_id, label: row.label, os: row.os, arch: row.arch, image: row.image, observedAt: row.observed_at, synthetic: !!row.synthetic })) };
  }

  images(label) {
    const pointer = this.pointer();
    if (!pointer) return [];
    return this.db.prepare(`
      SELECT COALESCE(s.image, 'not reported') AS image, s.arch, MIN(s.observed_at) AS first, MAX(s.observed_at) AS last, COUNT(*) AS samples, MAX(s.synthetic) AS synthetic
      FROM sample s JOIN publication q ON q.cycle_id = s.cycle_id
      WHERE q.revision <= ? AND s.label = ? GROUP BY COALESCE(s.image, 'not reported'), s.arch ORDER BY last DESC`).all(pointer.revision, label)
      .map(row => ({ image: row.image, arch: row.arch, firstObserved: row.first, lastObserved: row.last, samples: row.samples, synthetic: !!row.synthetic }));
  }

  compare(fromId, toId, links) {
    const from = this.sampleRow(fromId);
    const to = this.sampleRow(toId);
    if (!from || !to || !this.isPublic(fromId) || !this.isPublic(toId)) throw new Refusal(404, 'One of those samples is not in the published reports.', 'no_sample');
    const a = this.reportOf(from.payload_sha).body;
    const b = this.reportOf(to.payload_sha).body;
    const result = compareReports(a, b);
    return { from: this.publicSample(from, links), to: this.publicSample(to, links), ...result, confidence: 'One job on each side. A failure here is a reason to test, not proof of what broke another project.' };
  }

  removeSynthetic() {
    return this.inside(() => {
      const cycles = this.db.prepare('SELECT cycle_id FROM cycle WHERE synthetic = 1').all().map(row => row.cycle_id);
      if (!cycles.length) return { cycles: 0 };
      const marks = cycles.map(() => '?').join(',');
      const pointer = this.db.prepare('SELECT cycle_id FROM public_pointer WHERE singleton = 1').get();
      if (pointer && cycles.includes(pointer.cycle_id)) {
        const next = this.db.prepare(`SELECT cycle_id FROM publication WHERE cycle_id NOT IN (${marks}) ORDER BY revision DESC`).get(...cycles);
        if (next) this.db.prepare('UPDATE public_pointer SET cycle_id = ? WHERE singleton = 1').run(next.cycle_id);
        else this.db.prepare('DELETE FROM public_pointer WHERE singleton = 1').run();
      }
      const shas = this.db.prepare(`SELECT payload_sha FROM sample WHERE cycle_id IN (${marks})`).all(...cycles).map(row => row.payload_sha);
      const manifests = this.db.prepare(`SELECT manifest_sha FROM publication WHERE cycle_id IN (${marks})`).all(...cycles).map(row => row.manifest_sha);
      for (const table of ['tool', 'check_result']) this.db.prepare(`DELETE FROM ${table} WHERE sample_id IN (SELECT sample_id FROM sample WHERE cycle_id IN (${marks}))`).run(...cycles);
      for (const table of ['candidate', 'sample', 'cycle_label', 'stage', 'delivery', 'publication']) this.db.prepare(`DELETE FROM ${table} WHERE cycle_id IN (${marks})`).run(...cycles);
      this.db.prepare(`DELETE FROM cycle WHERE cycle_id IN (${marks})`).run(...cycles);
      for (const sha of [...shas, ...manifests]) {
        if (!this.db.prepare('SELECT 1 AS yes FROM sample WHERE payload_sha = ?').get(sha)) this.db.prepare('DELETE FROM report WHERE payload_sha = ?').run(sha);
      }
      return { cycles: cycles.length };
    });
  }

  pendingDeliveries() {
    return this.db.prepare('SELECT event_key, cycle_id, kind, tries FROM delivery WHERE delivered_at IS NULL ORDER BY event_key').all();
  }

  delivered(key, ok) {
    if (ok) this.db.prepare('UPDATE delivery SET delivered_at = ?, tries = tries + 1 WHERE event_key = ? AND delivered_at IS NULL').run(now(), key);
    else this.db.prepare('UPDATE delivery SET tries = tries + 1 WHERE event_key = ?').run(key);
  }
}
