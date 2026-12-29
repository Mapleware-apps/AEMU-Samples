const $ = id => document.getElementById(id);

function el(tag, attrs, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (name === 'class') node.className = value;
    else node.setAttribute(name, value === true ? '' : value);
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child.nodeType ? child : document.createTextNode(String(child)));
  }
  return node;
}

function when(text) {
  const date = new Date(text);
  return Number.isNaN(date.getTime()) ? text : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}

const RESULT_WORDS = { pass: 'Passed', compile_failed: 'Did not compile', run_failed: 'Failed when run', output_mismatch: 'Printed something else', sdk_unavailable: 'SDK not available', infrastructure_failed: 'Machine or network failed', skipped: 'Not run' };

function resultCell(result) {
  if (!result) return el('td', { class: 'muted' }, 'No earlier result');
  return el('td', { class: result === 'pass' ? 'good' : result === 'skipped' || result === 'infrastructure_failed' ? 'warn' : 'bad' }, RESULT_WORDS[result] || result);
}

function toolText(tool) {
  if (!tool) return 'Not recorded';
  if (tool.status === 'found') return tool.version;
  return tool.status === 'not_on_path' ? 'Not found by default' : 'Could not be read';
}

async function get(path) {
  const answer = await fetch(path, { headers: { Accept: 'application/json' } });
  const body = await answer.json().catch(() => ({}));
  if (!answer.ok) throw new Error(body.error || `The server answered ${answer.status}.`);
  return body;
}

function say(text, bad) {
  $('status').textContent = text;
  $('status').className = bad ? 'status bad' : 'status';
}

function optionText(sample) {
  return `${sample.label} · ${sample.image ? 'image ' + sample.image : 'image not reported'} · ${sample.arch} · ${when(sample.observedAt)}${sample.synthetic ? ' · example' : ''}`;
}

function showLatest(latest) {
  $('synthetic').hidden = !latest.synthetic;
  if (!latest.published) {
    $('latest-note').textContent = 'Nothing has been published yet.';
    return;
  }
  const missing = latest.missing || [];
  $('latest-note').textContent = `Report ${latest.cycle}, published ${when(latest.publishedAt)}.${missing.length ? ` No result this time for: ${missing.join(', ')}.` : ''}`;
  $('latest').replaceChildren(...latest.platforms.map(platform =>
    el('article', { class: 'card' },
      el('h3', null, platform.label, platform.stale ? el('span', { class: 'tag' }, 'older result') : null, platform.synthetic ? el('span', { class: 'tag' }, 'example') : null),
      el('p', { class: 'muted' }, `${platform.image ? 'Image ' + platform.image : 'Image not reported'} · ${platform.os} ${platform.arch} · measured ${when(platform.observedAt)}`),
      el('dl', null,
        Object.entries(platform.tools).flatMap(([name, tool]) => [el('dt', null, name), el('dd', null, toolText(tool))]),
        platform.tests.flatMap(test => [el('dt', null, test.fixture), el('dd', { class: test.result === 'pass' ? 'good' : 'bad' }, RESULT_WORDS[test.result] || test.result)])
      ),
      el('p', null, platform.evidence.run ? el('a', { href: platform.evidence.run, rel: 'noopener' }, 'The GitHub job') : null, platform.evidence.run ? ' · ' : null, el('a', { href: platform.evidence.report }, 'The report as JSON'))
    )
  ));
}

function showCompare(found) {
  $('result').hidden = false;
  const tests = $('tests').querySelector('tbody');
  const tools = $('tools').querySelector('tbody');
  if (!found.comparable) {
    tests.replaceChildren(el('tr', null, el('td', { colspan: 4 }, found.reason)));
    tools.replaceChildren(el('tr', null, el('td', { colspan: 4, class: 'muted' }, 'Not compared.')));
    $('sdks').textContent = '';
  } else {
    tests.replaceChildren(...(found.tests.length
      ? found.tests.map(test => el('tr', null, el('th', { scope: 'row' }, test.fixture, ' ', el('span', { class: 'muted' }, `(${test.recipe})`)), resultCell(test.before), resultCell(test.after), el('td', null, test.words)))
      : [el('tr', null, el('td', { colspan: 4, class: 'muted' }, 'No test project was run in the newer sample.'))]));
    tools.replaceChildren(...(found.tools.length
      ? found.tools.map(tool => el('tr', null, el('th', { scope: 'row' }, tool.name), el('td', null, tool.from === 'not_on_path' ? 'Not found by default' : tool.from === 'unknown' ? 'Could not be read' : tool.from), el('td', null, tool.to === 'not_on_path' ? 'Not found by default' : tool.to === 'unknown' ? 'Could not be read' : tool.to), el('td', null, tool.words)))
      : [el('tr', null, el('td', { colspan: 4, class: 'muted' }, 'The same tools and default versions were found in both.'))]));
    const sdks = found.sdks;
    $('sdks').textContent = !sdks.known ? 'The list of installed .NET SDKs was not recorded for one of these, so it is not compared.'
      : sdks.added.length || sdks.removed.length ? `Installed .NET SDKs: ${sdks.added.length ? 'added ' + sdks.added.join(', ') : ''}${sdks.added.length && sdks.removed.length ? '; ' : ''}${sdks.removed.length ? 'no longer listed ' + sdks.removed.join(', ') : ''}.`
      : 'The same .NET SDKs are installed in both.';
  }
  $('warnings').replaceChildren(...[...(found.warnings || []), found.confidence].map(line => el('li', null, line)));
  $('evidence').replaceChildren(...[['Before', found.from], ['After', found.to]].map(([name, sample]) =>
    el('li', null, `${name}: ${sample.label}, ${sample.image ? 'image ' + sample.image : 'image not reported'}, measured ${when(sample.observedAt)}. `,
      sample.evidence.run ? el('a', { href: sample.evidence.run, rel: 'noopener' }, 'GitHub job') : null, sample.evidence.run ? ', ' : null, el('a', { href: sample.evidence.report }, 'report as JSON'))));
}

async function compare(from, to, quiet) {
  if (!from || !to) return say('Pick both first.', true);
  if (from === to) return say('Those are the same sample. Pick two different ones.', true);
  say('Comparing.');
  try {
    showCompare(await get(`/api/v1/compare?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`));
    say('Compared. The result is below.');
    if (!quiet) history.replaceState(null, '', `?from=${from}&to=${to}`);
  } catch (error) {
    $('result').hidden = true;
    say(error.message, true);
  }
}

async function start() {
  try {
    const [latest, list] = await Promise.all([get('/api/v1/latest'), get('/api/v1/samples?limit=100')]);
    showLatest(latest);
    const samples = list.samples;
    if (samples.length < 2) {
      for (const id of ['from', 'to']) $(id).replaceChildren(el('option', { value: '' }, samples.length ? 'Only one sample so far' : 'No samples yet'));
      say(samples.length ? 'A comparison needs two samples. Come back after the next report.' : 'Nothing has been published yet.');
      return;
    }
    const asked = new URLSearchParams(location.search);
    const pickTo = samples.find(each => each.id === asked.get('to')) || samples[0];
    const pickFrom = samples.find(each => each.id === asked.get('from')) || samples.find(each => each.id !== pickTo.id && each.label === pickTo.label && each.arch === pickTo.arch) || samples[1];
    for (const [id, picked] of [['from', pickFrom], ['to', pickTo]]) {
      $(id).replaceChildren(...samples.map(sample => el('option', { value: sample.id, selected: sample.id === picked.id }, optionText(sample))));
      $(id).disabled = false;
    }
    $('go').disabled = false;
    say('');
    if (asked.get('from') && asked.get('to')) compare(pickFrom.id, pickTo.id, true);
  } catch (error) {
    say(error.message, true);
  }
}

$('pick').addEventListener('submit', event => {
  event.preventDefault();
  compare($('from').value, $('to').value);
});

start();
