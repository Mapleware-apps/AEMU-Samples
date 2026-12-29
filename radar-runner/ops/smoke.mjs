const base = (process.argv[2] || process.env.SITE_URL || 'http://127.0.0.1:8090').replace(/\/+$/, '');
const wanted = process.argv[3] || '';
let failed = false;
for (const path of ['/health', '/api/v1/latest', '/api/v1/samples', '/']) {
  try {
    const answer = await fetch(base + path, { signal: AbortSignal.timeout(15000) });
    const fine = answer.ok;
    console.log(`${fine ? 'OK  ' : 'FAIL'} ${path} ${answer.status}`);
    if (!fine) failed = true;
    if (path === '/api/v1/latest' && fine && wanted) {
      const body = await answer.json();
      if (body.cycle !== wanted) {
        console.log(`FAIL the published cycle is ${body.cycle}, not ${wanted}`);
        failed = true;
      }
    }
  } catch (error) {
    console.log(`FAIL ${path} ${error.message}`);
    failed = true;
  }
}
process.exit(failed ? 1 : 0);
