import { createHash } from 'node:crypto';

export const SCHEMA = 1;
export const TOOL_NAMES = ['node', 'git', 'dotnet'];
export const TOOL_STATUS = ['found', 'not_on_path', 'unknown'];
export const RESULTS = ['pass', 'compile_failed', 'run_failed', 'output_mismatch', 'sdk_unavailable', 'infrastructure_failed', 'skipped'];
export const FIXTURES = { 'dotnet-hello': { recipes: ['default-v1'], needs: 'dotnet' }, 'hello-dotnet-v1': { recipes: ['default-v1'], needs: 'dotnet' } };
export const MAX_REPORT_BYTES = 64 * 1024;

const SAFE = /^[a-zA-Z0-9._+-]{1,90}$/;
const VERSION = /^\d+\.\d+\.\d+[.a-zA-Z0-9+-]{0,40}$/;
const HEX = /^[0-9a-f]{7,64}$/;
const WHEN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,6})?Z$/;

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') {
    return '{' + Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  }
  return JSON.stringify(value);
}

export function digest(report) {
  return createHash('sha256').update(canonical(report)).digest('hex');
}

export function canonicalText(report) {
  return canonical(report);
}

function safe(value, problems, name, optional) {
  if (value === undefined || value === null || value === '') {
    if (!optional) problems.push(`${name} is missing`);
    return null;
  }
  if (typeof value !== 'string' && typeof value !== 'number') {
    problems.push(`${name} is not text`);
    return null;
  }
  const text = String(value);
  if (!SAFE.test(text)) {
    problems.push(`${name} has characters that are not allowed`);
    return null;
  }
  return text;
}

export function validateReport(given) {
  const problems = [];
  if (!given || typeof given !== 'object' || Array.isArray(given)) return { ok: false, problems: ['the report is not an object'] };
  if (JSON.stringify(given).length > MAX_REPORT_BYTES) return { ok: false, problems: ['the report is too large'] };
  if (given.schema !== SCHEMA) problems.push('the schema number is not one this server reads');
  const report = { schema: SCHEMA };
  report.synthetic = given.synthetic === true;
  report.observedAt = typeof given.observedAt === 'string' && WHEN.test(given.observedAt) && !Number.isNaN(Date.parse(given.observedAt)) ? given.observedAt : null;
  if (!report.observedAt) problems.push('observedAt is not a UTC time');
  report.label = safe(given.label, problems, 'label');
  report.os = safe(given.os, problems, 'os');
  report.arch = safe(given.arch, problems, 'arch');
  report.collector = safe(given.collector, problems, 'collector');
  report.image = safe(given.image, problems, 'image', true);
  report.imageOs = safe(given.imageOs, problems, 'imageOs', true);
  report.run = safe(given.run, problems, 'run');
  report.attempt = safe(given.attempt, problems, 'attempt');
  if (report.attempt && !/^\d{1,4}$/.test(report.attempt)) problems.push('attempt is not a number');
  report.job = safe(given.job, problems, 'job', true);
  report.cycle = safe(given.cycle, problems, 'cycle', true);
  report.probe = safe(given.probe, problems, 'probe', true);
  report.sourceSha = given.sourceSha === undefined || given.sourceSha === null ? null : HEX.test(String(given.sourceSha)) ? String(given.sourceSha) : (problems.push('sourceSha is not a commit'), null);

  report.tools = {};
  const tools = given.tools && typeof given.tools === 'object' && !Array.isArray(given.tools) ? given.tools : null;
  if (!tools) problems.push('tools is missing');
  for (const name of Object.keys(tools || {})) {
    if (!TOOL_NAMES.includes(name)) {
      problems.push(`the tool ${String(name).slice(0, 30)} is not on the list this server accepts`);
      continue;
    }
    const tool = tools[name] || {};
    if (!TOOL_STATUS.includes(tool.status)) {
      problems.push(`the status of ${name} is not known`);
      continue;
    }
    if (tool.status === 'found') {
      if (typeof tool.version !== 'string' || !VERSION.test(tool.version)) {
        problems.push(`the version of ${name} is not a version number`);
        continue;
      }
      report.tools[name] = { status: 'found', version: tool.version };
    } else {
      if (tool.version !== undefined && tool.version !== null) problems.push(`${name} has a version but is not marked found`);
      report.tools[name] = { status: tool.status };
    }
  }

  if (given.sdks !== undefined && given.sdks !== null) {
    if (!Array.isArray(given.sdks) || given.sdks.length > 60 || !given.sdks.every(each => typeof each === 'string' && VERSION.test(each))) problems.push('sdks is not a list of version numbers');
    else report.sdks = [...new Set(given.sdks)].sort();
  }

  const tests = Array.isArray(given.tests) ? given.tests : given.test ? [given.test] : [];
  if (tests.length > 20) problems.push('there are too many test results');
  report.tests = [];
  const seen = new Set();
  for (const each of tests.slice(0, 20)) {
    const test = each || {};
    const fixture = safe(test.fixture, problems, 'a test fixture name');
    const recipe = safe(test.recipe, problems, 'a test recipe name');
    if (!fixture || !recipe) continue;
    if (!FIXTURES[fixture]) {
      problems.push(`the fixture ${fixture} is not one this server knows`);
      continue;
    }
    if (!RESULTS.includes(test.result)) {
      problems.push(`the result of ${fixture} is not known`);
      continue;
    }
    if (seen.has(`${fixture}|${recipe}`)) {
      problems.push(`${fixture} with ${recipe} is listed twice`);
      continue;
    }
    seen.add(`${fixture}|${recipe}`);
    const made = { fixture, recipe, result: test.result };
    for (const name of ['selectedSdk', 'target', 'category']) {
      const value = safe(test[name], problems, `${name} of ${fixture}`, true);
      if (value) made[name] = value;
    }
    if (test.sourceDigest !== undefined && test.sourceDigest !== null) {
      if (HEX.test(String(test.sourceDigest))) made.sourceDigest = String(test.sourceDigest);
      else problems.push(`sourceDigest of ${fixture} is not a digest`);
    }
    for (const name of ['buildExit', 'runExit', 'elapsedMs']) {
      if (test[name] === undefined || test[name] === null) continue;
      if (Number.isInteger(test[name]) && test[name] >= -1 && test[name] <= 3_600_000) made[name] = test[name];
      else problems.push(`${name} of ${fixture} is not a whole number`);
    }
    report.tests.push(made);
  }
  if (problems.length) return { ok: false, problems };
  return { ok: true, report, sha: digest(report) };
}

export function comparable(a, b) {
  return ['schema', 'label', 'os', 'arch', 'collector'].every(key => a[key] === b[key]);
}

export function compareTools(a, b) {
  if (!comparable(a, b)) throw new Error('incomparable snapshots');
  const changes = [];
  for (const name of TOOL_NAMES) {
    const old = a.tools[name];
    const now = b.tools[name];
    if (!old && !now) continue;
    const from = old?.version ?? old?.status ?? 'unknown';
    const to = now?.version ?? now?.status ?? 'unknown';
    let kind;
    if (!old || !now || [old.status, now.status].includes('unknown')) kind = 'inconclusive';
    else if (old.status !== now.status) kind = now.status === 'found' ? 'now_on_path' : 'no_longer_on_path';
    else if (from !== to) kind = 'default_changed';
    if (kind) changes.push({ name, kind, from, to });
  }
  return changes;
}

export function compareSdks(a, b) {
  if (!Array.isArray(a.sdks) || !Array.isArray(b.sdks)) return { known: false, added: [], removed: [] };
  return { known: true, added: b.sdks.filter(each => !a.sdks.includes(each)), removed: a.sdks.filter(each => !b.sdks.includes(each)) };
}

export function classify(before, after) {
  if (before.fixture !== after.fixture || before.recipe !== after.recipe) return 'incomparable';
  if (before.sourceDigest && after.sourceDigest && before.sourceDigest !== after.sourceDigest) return 'incomparable';
  if (after.result === 'infrastructure_failed' || before.result === 'infrastructure_failed') return 'inconclusive';
  if (before.result === 'pass' && after.result !== 'pass' && after.result !== 'skipped') return 'recheck_required';
  if (before.result !== 'pass' && before.result !== 'skipped' && after.result === 'pass') return 'recovered';
  return after.result === before.result ? 'unchanged' : after.result;
}

export const VERDICT_WORDS = {
  unchanged: 'No change',
  recheck_required: 'Passed before, fails now. Needs a second run to confirm',
  recovered: 'Failed before, passes now',
  incomparable: 'Cannot be compared: the test or its source changed',
  inconclusive: 'Inconclusive: the machine or network failed, not the test',
  pass: 'Passes',
  compile_failed: 'Does not compile',
  run_failed: 'Compiles but fails when run',
  output_mismatch: 'Runs but prints something else',
  sdk_unavailable: 'The SDK it needs is not available by default',
  infrastructure_failed: 'The machine or network failed',
  skipped: 'Not run',
};

export const CHANGE_WORDS = {
  default_changed: 'The default version changed',
  now_on_path: 'Now found by default',
  no_longer_on_path: 'No longer found by default',
  inconclusive: 'Could not be read in one of the two, so no claim is made',
};

export function compareReports(a, b) {
  if (!comparable(a, b)) {
    const differs = ['schema', 'label', 'os', 'arch', 'collector'].filter(key => a[key] !== b[key]);
    return { comparable: false, reason: `These two were taken with a different ${differs.join(' and ')}, so they are not compared.`, tools: [], sdks: { known: false, added: [], removed: [] }, tests: [], warnings: [] };
  }
  const tests = [];
  for (const after of b.tests) {
    const before = a.tests.find(each => each.fixture === after.fixture && each.recipe === after.recipe);
    const verdict = before ? classify(before, after) : 'incomparable';
    tests.push({ fixture: after.fixture, recipe: after.recipe, before: before ? before.result : null, after: after.result, verdict, words: before ? VERDICT_WORDS[verdict] : 'New test: nothing earlier to compare with' });
  }
  const tools = compareTools(a, b).map(each => ({ ...each, words: CHANGE_WORDS[each.kind] }));
  const warnings = ['Each side is one job on one machine. It does not show how far an image has rolled out.'];
  if (a.synthetic || b.synthetic) warnings.unshift('This comparison uses made-up example data, not real GitHub machines.');
  if (a.image && b.image && a.image === b.image) warnings.push('Both samples report the same image version.');
  if (tools.some(each => each.kind === 'no_longer_on_path')) warnings.push('A tool that is no longer found by default may still be installed somewhere else on the machine.');
  return { comparable: true, tools, sdks: compareSdks(a, b), tests, warnings };
}
