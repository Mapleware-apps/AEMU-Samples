import { writeZip } from './zip.mjs';

const API = 'https://api.github.com';
const VERSION = '2026-03-10';

export function artifactName(cycle, label, attempt) {
  return `radar-${cycle}-${label}-${attempt}`;
}

export function runName(cycle) {
  return `Radar sample ${cycle}`;
}

export class GitHubAdapter {
  constructor({ token, repo, workflow, ref, fetcher, pause }) {
    this.token = token;
    this.repo = repo;
    this.workflow = workflow;
    this.ref = ref;
    this.fetcher = fetcher || fetch;
    this.pause = pause || (ms => new Promise(done => setTimeout(done, ms)));
    this.kind = 'live';
  }

  async call(method, path, body, raw) {
    const answer = await this.fetcher(path.startsWith('http') ? path : API + path, {
      method,
      headers: { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': VERSION, Authorization: `Bearer ${this.token}`, 'User-Agent': 'radar-runner', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
      redirect: 'follow',
      signal: AbortSignal.timeout(30000),
    });
    if (raw) {
      if (!answer.ok) throw new Error(`GitHub answered ${answer.status} for the download`);
      const length = Number(answer.headers.get('content-length') || 0);
      if (length > 4 * 1024 * 1024) throw new Error('The download is larger than a report archive should be');
      return Buffer.from(await answer.arrayBuffer());
    }
    const text = await answer.text();
    let found = {};
    try {
      found = text ? JSON.parse(text) : {};
    } catch (error) {
      found = {};
    }
    if (!answer.ok) throw new Error(`GitHub answered ${answer.status}: ${String(found.message || '').slice(0, 160)}`);
    return { status: answer.status, body: found };
  }

  async sourceSha() {
    const found = await this.call('GET', `/repos/${this.repo}/commits/${encodeURIComponent(this.ref)}`);
    const sha = String(found.body.sha || '');
    if (!/^[0-9a-f]{40}$/.test(sha)) throw new Error('GitHub did not return the commit of the trusted branch');
    return sha;
  }

  async dispatch({ cycle, sourceSha, labels }) {
    const since = new Date(Date.now() - 60000).toISOString();
    const sent = await this.call('POST', `/repos/${this.repo}/actions/workflows/${this.workflow}/dispatches`, {
      ref: this.ref,
      inputs: { cycle, source_sha: sourceSha, labels: JSON.stringify(labels) },
      return_run_details: true,
    });
    const direct = sent.body.workflow_run_id ?? sent.body.run_id;
    if (direct) return { runId: String(direct) };
    for (let tries = 0; tries < 8; tries++) {
      await this.pause(3000 + tries * 2000);
      const found = await this.call('GET', `/repos/${this.repo}/actions/workflows/${this.workflow}/runs?event=workflow_dispatch&created=${encodeURIComponent('>=' + since)}&per_page=30`);
      const mine = (found.body.workflow_runs || []).filter(run => run.display_title === runName(cycle) || run.name === runName(cycle));
      if (mine.length === 1) return { runId: String(mine[0].id) };
      if (mine.length > 1) throw new Error('More than one run carries this cycle. Stopping so a person can look.');
    }
    throw new Error('The run for this cycle could not be identified. Stopping so a person can look.');
  }

  async wait(runId, deadline) {
    let delay = 10000;
    while (Date.now() < deadline) {
      const found = await this.call('GET', `/repos/${this.repo}/actions/runs/${runId}`);
      if (found.body.status === 'completed') return { conclusion: String(found.body.conclusion || ''), attempt: Number(found.body.run_attempt || 1), url: String(found.body.html_url || '') };
      await this.pause(delay);
      delay = Math.min(60000, Math.round(delay * 1.5));
    }
    return { conclusion: 'timed_out_waiting', attempt: 1, url: '' };
  }

  async artifacts(runId) {
    const found = await this.call('GET', `/repos/${this.repo}/actions/runs/${runId}/artifacts?per_page=50`);
    return (found.body.artifacts || []).filter(each => !each.expired).map(each => ({ name: String(each.name), size: Number(each.size_in_bytes || 0), fetch: () => this.call('GET', each.archive_download_url, null, true) }));
  }
}

export class FakeAdapter {
  constructor(scenario, make, firstRun) {
    this.scenario = scenario || 'success';
    this.make = make;
    this.kind = 'fake';
    this.calls = [];
    this.next = firstRun || Math.floor(Date.now() / 1000);
  }

  async sourceSha() {
    return 'f'.repeat(40);
  }

  async dispatch(given) {
    this.calls.push(['dispatch', given.cycle]);
    if (this.scenario === 'dispatch_failed') throw new Error('GitHub answered 503: unavailable');
    this.given = given;
    return { runId: String(this.next++) };
  }

  async wait(runId) {
    this.calls.push(['wait', runId]);
    if (this.scenario === 'interrupted') return { conclusion: 'cancelled', attempt: 1, url: '' };
    return { conclusion: 'success', attempt: 1, url: `https://example.invalid/runs/${runId}` };
  }

  async artifacts(runId) {
    this.calls.push(['artifacts', runId]);
    if (this.scenario === 'missing_artifact') return [];
    const made = [];
    for (const label of this.given.labels) {
      if (this.scenario === 'one_missing' && label !== this.given.labels[0]) continue;
      const report = this.make({ label, runId, cycle: this.given.cycle, sourceSha: this.given.sourceSha, scenario: this.scenario });
      const files = this.scenario === 'unsafe_archive' ? { 'report.json': JSON.stringify(report), '../evil.txt': 'x' } : this.scenario === 'garbled' ? { 'report.json': '{not json' } : { 'report.json': JSON.stringify(report) };
      const bytes = writeZip(files);
      made.push({ name: artifactName(this.given.cycle, label, 1), size: bytes.length, fetch: async () => bytes });
    }
    return made;
  }
}
