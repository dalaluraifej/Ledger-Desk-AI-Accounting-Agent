// Reads a JSON command on stdin, runs it through docs/assets/engine.js, prints JSON.
// Used only by test_engine_parity.py.
const E = require('../docs/assets/engine.js');
let input = '';
process.stdin.on('data', d => (input += d));
process.stdin.on('end', async () => {
  const cmd = JSON.parse(input);
  const out = [];
  try {
    for (const job of cmd.jobs) {
      try {
        if (job.op === 'reports') out.push({ ok: E.buildReports(job.entries, job.start || '', job.end || '') });
        else if (job.op === 'validate') out.push({ ok: E.validate(job.lines, job.amount) });
        else if (job.op === 'draft') out.push({ ok: E.draftRule(job.kind, job.amount) });
        else if (job.op === 'import') out.push({ ok: await E.parseImport(job.filename, Buffer.from(job.data, 'base64')) });
        else if (job.op === 'workbook') out.push({ ok: Buffer.from(E.workbook(job.sheets)).toString('base64') });
        else if (job.op === 'constants') out.push({ ok: { accounts: E.ACCOUNTS, rules: E.RULES } });
        else if (job.op === 'assist') out.push({ ok: E.demoAssist(job.description, job.amount) });
      } catch (e) { out.push({ error: e.message }); }
    }
  } finally { process.stdout.write(JSON.stringify(out)); }
});
