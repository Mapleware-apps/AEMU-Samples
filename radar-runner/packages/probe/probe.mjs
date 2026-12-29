import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { validateReport } from '../contracts/contracts.mjs';

export const PROBE = 'path-v2';
const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(HERE, '../../fixtures');
const TOOLS = { node: ['node', ['--version']], git: ['git', ['--version']], dotnet: ['dotnet', ['--version']] };
const QUIET = { DOTNET_CLI_TELEMETRY_OPTOUT: '1', DOTNET_NOLOGO: '1', DOTNET_SKIP_FIRST_TIME_EXPERIENCE: '1', DOTNET_CLI_UI_LANGUAGE: 'en' };

function neutral() {
  return mkdtempSync(join(tmpdir(), 'radar-neutral-'));
}

function run(command, args, cwd, timeout) {
  const started = Date.now();
  const done = spawnSync(command, args, { cwd, encoding: 'utf8', timeout: timeout || 8000, maxBuffer: 4 * 1024 * 1024, shell: false, env: { ...process.env, ...QUIET }, windowsHide: true });
  return { missing: done.error?.code === 'ENOENT', timedOut: done.error?.code === 'ETIMEDOUT' || done.signal === 'SIGTERM', failed: !!done.error, status: done.status, out: done.stdout || '', err: done.stderr || '', ms: Date.now() - started };
}

export function probeTool([command, args], cwd) {
  const done = run(command, args, cwd);
  if (done.missing) return { status: 'not_on_path' };
  if (done.failed || done.status !== 0) return { status: 'unknown' };
  const found = done.out.trim().split(/\r?\n/)[0].match(/^(?:git version |v)?(\d+\.\d+\.\d+(?:[.a-zA-Z0-9+-]*))/);
  if (!found) return { status: 'unknown' };
  return { status: 'found', version: found[1].replace(/\.windows\.\d+$/, '').slice(0, 40) };
}

export function listSdks(cwd) {
  const done = run('dotnet', ['--list-sdks'], cwd);
  if (done.missing || done.failed || done.status !== 0) return null;
  const found = [];
  for (const line of done.out.split(/\r?\n/)) {
    const version = line.trim().match(/^(\d+\.\d+\.\d+[.a-zA-Z0-9+-]*)\s+\[/);
    if (version) found.push(version[1]);
  }
  return [...new Set(found)].sort();
}

const safe = value => (/^[a-zA-Z0-9._+-]{1,90}$/.test(value ?? '') ? value : null);

export function collect(given) {
  const env = given || process.env;
  const cwd = neutral();
  try {
    const report = {
      schema: 1,
      observedAt: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
      label: safe(env.RADAR_LABEL) ?? 'local',
      os: process.platform,
      arch: process.arch,
      image: safe(env.ImageVersion),
      imageOs: safe(env.ImageOS),
      run: safe(env.GITHUB_RUN_ID) ?? 'local',
      attempt: safe(env.GITHUB_RUN_ATTEMPT) ?? '1',
      job: safe(env.RADAR_JOB),
      cycle: safe(env.RADAR_CYCLE),
      probe: PROBE,
      collector: PROBE,
      sourceSha: /^[0-9a-f]{40}$/.test(env.RADAR_SOURCE_SHA ?? '') ? env.RADAR_SOURCE_SHA : null,
      tools: Object.fromEntries(Object.entries(TOOLS).map(([name, how]) => [name, probeTool(how, cwd)])),
      tests: [],
    };
    const sdks = listSdks(cwd);
    if (sdks) report.sdks = sdks;
    return report;
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

function sourceDigest(folder, files) {
  const hash = createHash('sha256');
  for (const name of [...files].sort()) {
    hash.update(name + '\n');
    hash.update(readFileSync(join(folder, name), 'utf8').replace(/\r\n/g, '\n'));
    hash.update('\n');
  }
  return hash.digest('hex');
}

export function buildCategory(text) {
  if (/NETSDK1045|NETSDK1141|NETSDK1005|NETSDK1004|NU1100|NU1101|NU1102|MSB4236|MSB4018.*ResolveTargetingPack|NETSDK1127|NETSDK1073|NETSDK1147/.test(text)) return ['sdk_unavailable', 'sdk'];
  if (/error CS\d{4}/.test(text)) return ['compile_failed', 'source'];
  if (/NU1301|NU1300|Unable to load the service index|timed out|No space left|Access to the path/i.test(text)) return ['infrastructure_failed', 'infrastructure'];
  return ['compile_failed', 'build'];
}

export function runDotnetHello(tools) {
  const folder = join(FIXTURES, 'dotnet-hello');
  const about = JSON.parse(readFileSync(join(folder, 'fixture.json'), 'utf8'));
  const made = { fixture: about.id, recipe: about.recipe, target: about.target, sourceDigest: sourceDigest(folder, about.files) };
  if (!tools.dotnet || tools.dotnet.status !== 'found') {
    return { ...made, result: tools.dotnet && tools.dotnet.status === 'not_on_path' ? 'sdk_unavailable' : 'infrastructure_failed', category: tools.dotnet && tools.dotnet.status === 'not_on_path' ? 'no-dotnet-on-path' : 'dotnet-unreadable' };
  }
  const work = mkdtempSync(join(tmpdir(), 'radar-fixture-'));
  const started = Date.now();
  try {
    for (const name of about.files) cpSync(join(folder, name), join(work, name));
    const picked = probeTool(TOOLS.dotnet, work);
    if (picked.status === 'found') made.selectedSdk = picked.version;
    const build = run('dotnet', ['build', 'hello.csproj', '-c', 'Release', '-o', 'out', '--nologo', '-v', 'q', '--configfile', 'nuget.config', '-p:UseSharedCompilation=false', '-nodeReuse:false'], work, 300000);
    made.buildExit = Number.isInteger(build.status) ? build.status : -1;
    if (build.timedOut || build.missing || (build.failed && build.status === null)) {
      return { ...made, result: 'infrastructure_failed', category: build.timedOut ? 'build-timed-out' : 'build-not-started', elapsedMs: Date.now() - started };
    }
    if (build.status !== 0) {
      const [result, category] = buildCategory(build.out + '\n' + build.err);
      return { ...made, result, category, elapsedMs: Date.now() - started };
    }
    const ran = run('dotnet', [join('out', 'hello.dll')], work, 60000);
    made.runExit = Number.isInteger(ran.status) ? ran.status : -1;
    if (ran.timedOut) return { ...made, result: 'infrastructure_failed', category: 'run-timed-out', elapsedMs: Date.now() - started };
    if (ran.status !== 0) return { ...made, result: 'run_failed', category: 'exit-code', elapsedMs: Date.now() - started };
    const expected = readFileSync(join(folder, 'expected.txt'), 'utf8').replace(/\r\n/g, '\n');
    const got = ran.out.replace(/\r\n/g, '\n');
    return { ...made, result: got === expected ? 'pass' : 'output_mismatch', category: got === expected ? 'ok' : 'stdout-differs', elapsedMs: Date.now() - started };
  } catch (error) {
    return { ...made, result: 'infrastructure_failed', category: 'probe-error', elapsedMs: Date.now() - started };
  } finally {
    rmSync(work, { recursive: true, force: true, maxRetries: 3 });
  }
}

export function observe(env, withFixtures) {
  const report = collect(env);
  if (withFixtures) report.tests.push(runDotnetHello(report.tools));
  return report;
}

function main() {
  const [command, ...rest] = process.argv.slice(2);
  const flag = name => rest.includes(name);
  const value = name => (rest.includes(name) ? rest[rest.indexOf(name) + 1] : null);
  if (command === 'run') {
    const report = observe(process.env, flag('--fixtures'));
    const checked = validateReport(report);
    if (!checked.ok) {
      console.error('The probe made a report that does not pass its own checks:\n- ' + checked.problems.join('\n- '));
      process.exit(2);
    }
    const text = JSON.stringify(checked.report, null, 2) + '\n';
    if (value('--out')) writeFileSync(value('--out'), text);
    else process.stdout.write(text);
    for (const test of checked.report.tests) console.error(`fixture ${test.fixture} (${test.recipe}): ${test.result}`);
    return;
  }
  if (command === 'validate') {
    const file = rest[0];
    if (!file || !existsSync(file)) {
      console.error('Give the report file to check.');
      process.exit(2);
    }
    let given;
    try {
      given = JSON.parse(readFileSync(file, 'utf8'));
    } catch (error) {
      console.error('That file is not JSON.');
      process.exit(2);
    }
    const checked = validateReport(given);
    if (!checked.ok) {
      console.error('Not a valid report:\n- ' + checked.problems.join('\n- '));
      process.exit(2);
    }
    console.log(`Valid report, digest ${checked.sha}`);
    return;
  }
  console.error('Usage: node probe.mjs run [--fixtures] [--out file] | validate file');
  process.exit(2);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
