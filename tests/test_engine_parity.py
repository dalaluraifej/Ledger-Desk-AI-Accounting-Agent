"""Checks that the browser demo engine (docs/assets/engine.js) produces the same
results as the Python engine used by the local application.

Runs only when Node.js 18+ is installed; otherwise the tests are skipped."""
import base64, io, json, random, shutil, subprocess, sys, unittest, zipfile
from decimal import Decimal as D
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from agent import ACCOUNTS, RULES, draft_rule, validate, amount  # noqa: E402
from reports import build_reports, workbook  # noqa: E402
from batch_import import parse_import  # noqa: E402

NODE = shutil.which('node')


def run_js(jobs):
    res = subprocess.run([NODE, str(ROOT / 'tests' / 'node_bridge.js')], input=json.dumps({'jobs': jobs}),
                         capture_output=True, text=True, timeout=120)
    if res.returncode:
        raise RuntimeError(res.stderr)
    return json.loads(res.stdout)


def norm(v):
    """Normalise a cell so Decimal('35000') == '35000.00' == 35000."""
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return D(str(v)).normalize()
    if isinstance(v, D):
        return v.normalize() if v else D(0)
    if isinstance(v, str):
        try:
            if v and v.strip() == v and not v.startswith('0') or v in ('0', '0.00') or v.startswith('0.') or v.startswith('-'):
                d = D(v)
                if d.is_finite():
                    return d.normalize() if d else D(0)
        except Exception:
            pass
    return v


def norm_sheets(sheets):
    return {k: [[norm(c) for c in row] for row in rows] for k, rows in sheets.items()}


def random_ledger(rng, n):
    kinds = list(RULES)
    accounts = list(ACCOUNTS)
    entries = []
    for i in range(n):
        date = f"2026-{rng.randint(1, 12):02d}-{rng.randint(1, 28):02d}"
        roll = rng.random()
        if roll < 0.7:
            amt = str(D(rng.randint(1, 5_000_000)) / 100)
            e = draft_rule(rng.choice(kinds), amt)
        elif roll < 0.85 and entries:
            e = dict(rng.choice(entries))  # exact duplicate to trigger the review flag
            entries.append(e)
            continue
        else:
            total = D(rng.randint(100, 900_000)) / 100
            part = (total * D(rng.randint(10, 90)) / 100).quantize(D('0.01'))
            a, b, c = rng.sample(accounts, 3)
            e = {'lines': [{'account': a, 'debit': str(total), 'credit': '0'},
                           {'account': b, 'debit': '0', 'credit': str(part)},
                           {'account': c, 'debit': '0', 'credit': str(total - part)}]}
        entries.append({**e, 'date': date, 'description': f'Journal {i}', 'reference': f'R{i % 7}',
                        'cashflow': rng.choice(['', '', 'Operating', 'Investing', 'Financing', 'Unclassified']),
                        'source': 'test', 'id': f'id{i}', 'reversal_of': ''})
    return entries


@unittest.skipUnless(NODE, 'Node.js is not installed')
class EngineParity(unittest.TestCase):
    def test_constants_match(self):
        r = run_js([{'op': 'constants'}])[0]['ok']
        self.assertEqual(r['accounts'], ACCOUNTS)
        self.assertEqual(r['rules'], {k: list(v) for k, v in RULES.items()})

    def test_reports_match_on_random_ledgers(self):
        rng = random.Random(20261220)
        jobs, expected = [], []
        for t in range(40):
            entries = random_ledger(rng, rng.randint(1, 60))
            start = rng.choice(['', '2026-03-01', '2026-06-15'])
            end = rng.choice(['', '2026-09-30', '2026-12-31'])
            jobs.append({'op': 'reports', 'entries': entries, 'start': start, 'end': end})
            expected.append(build_reports(entries, ACCOUNTS, validate, start, end))
        for exp, got in zip(expected, run_js(jobs)):
            self.assertIn('ok', got, got.get('error'))
            got = got['ok']
            self.assertEqual(norm_sheets(exp['sheets']), norm_sheets(got['sheets']))
            self.assertEqual(exp['alerts'], got['alerts'])
            for k, v in exp['summary'].items():
                self.assertEqual(norm(v), norm(got['summary'][k]), k)

    def test_validation_errors_match(self):
        cases = [
            ([{'account': '1000', 'debit': '10', 'credit': '0'}, {'account': '4000', 'debit': '0', 'credit': '9'}], None),
            ([{'account': '9999', 'debit': '10', 'credit': '0'}, {'account': '4000', 'debit': '0', 'credit': '10'}], None),
            ([{'account': '1000', 'debit': '10', 'credit': '10'}, {'account': '4000', 'debit': '0', 'credit': '10'}], None),
            ([{'account': '1000', 'debit': '10.005', 'credit': '0'}, {'account': '4000', 'debit': '0', 'credit': '10'}], None),
            ([{'account': '1000', 'debit': '10', 'credit': '0'}, {'account': '4000', 'debit': '0', 'credit': '10'}], '11'),
            ([{'account': '1000', 'debit': '10', 'credit': '0'}], None),
            ([{'account': '1000', 'debit': '12.50', 'credit': '0'}, {'account': '4000', 'debit': '0', 'credit': '12.5'}], '12.5'),
        ]
        got = run_js([{'op': 'validate', 'lines': l, 'amount': a} for l, a in cases])
        for (lines, amt), g in zip(cases, got):
            try:
                validate(lines, amt)
                py = None
            except ValueError as e:
                py = str(e)
            self.assertEqual(py, g.get('error'), lines)

    def test_import_matches(self):
        samples = [('a.csv', (ROOT / 'sample_transactions.csv').read_bytes()),
                   ('b.csv', (ROOT / 'sample_full_cycle.csv').read_bytes()),
                   ('c.csv', b'date,description,amount,kind\n2026-12-20,Test,-1,rent\n2026-12-20,Test,5,wrong\ninvalid,abc,2,rent\n2026-12-20,Test,"12,5",rent\n2026-12-20,Test,"1,234.50",rent\n2026-02-30,Bad day,5,rent\n')]
        buf = io.BytesIO()
        with zipfile.ZipFile(buf, 'w', zipfile.ZIP_DEFLATED) as z:
            z.writestr('xl/workbook.xml', '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Transactions" sheetId="1" r:id="rId1"/></sheets></workbook>')
            z.writestr('xl/_rels/workbook.xml.rels', '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/></Relationships>')
            z.writestr('xl/sharedStrings.xml', '<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><si><t>Cash receipt &amp; outstanding invoice</t></si></sst>')
            z.writestr('xl/worksheets/sheet1.xml', '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>date</t></is></c><c r="B1" t="inlineStr"><is><t>description</t></is></c><c r="C1" t="inlineStr"><is><t>amount</t></is></c><c r="D1" t="inlineStr"><is><t>kind</t></is></c></row><row r="2"><c r="A2"><v>46376</v></c><c r="B2" t="s"><v>0</v></c><c r="C2"><v>15000</v></c><c r="D2" t="inlineStr"><is><t>collect_receivable</t></is></c></row><row r="3"><c r="A3" t="inlineStr"><is><t>2026-12-20</t></is></c><c r="B3" t="inlineStr"><is><t>formula row</t></is></c><c r="C3"><f>2+2</f><v>4</v></c></row></sheetData></worksheet>')
        samples.append(('d.xlsx', buf.getvalue()))
        got = run_js([{'op': 'import', 'filename': n, 'data': base64.b64encode(b).decode()} for n, b in samples])
        for (name, raw), g in zip(samples, got):
            py = parse_import(name, base64.b64encode(raw).decode(), amount, RULES)
            self.assertIn('ok', g, g.get('error'))
            self.assertEqual(len(py), len(g['ok']), name)
            for p, j in zip(py, g['ok']):
                self.assertEqual(p['row'], j['row'])
                self.assertEqual(p['date'], j['date'])
                self.assertEqual(p['description'], j['description'])
                self.assertEqual(bool(p['error']), bool(j['error']), (name, p, j))
                if not p['error']:
                    self.assertEqual(D(p['amount']), D(j['amount']))

    def test_js_workbook_opens_in_openpyxl(self):
        entries = [{**draft_rule('capital', '1000'), 'date': '2026-12-01', 'description': 'Owner capital <&>'},
                   {**draft_rule('rent', '250.50'), 'date': '2026-12-02', 'description': '=HYPERLINK("x")'}]
        rep = build_reports(entries, ACCOUNTS, validate)
        js_rep = run_js([{'op': 'reports', 'entries': entries}])[0]['ok']
        data = base64.b64decode(run_js([{'op': 'workbook', 'sheets': js_rep['sheets']}])[0]['ok'])
        with zipfile.ZipFile(io.BytesIO(data)) as z:
            self.assertIsNone(z.testzip())
        try:
            import openpyxl
        except ImportError:
            return
        wb = openpyxl.load_workbook(io.BytesIO(data))
        self.assertEqual(wb.sheetnames, list(rep['sheets']))
        self.assertEqual(wb['Journal']['G2'].value, 1000)
        self.assertEqual(wb['Journal']['A2'].value, 1)
        self.assertEqual(wb['Journal']['C4'].value, '=HYPERLINK("x")')  # stored as text, never a formula
        self.assertEqual(wb['Trial balance']['A2'].value, '1000')
        py = openpyxl.load_workbook(io.BytesIO(workbook(rep['sheets'])))
        for name in py.sheetnames:
            a = [[c for c in r] for r in py[name].iter_rows(values_only=True)]
            b = [[c for c in r] for r in wb[name].iter_rows(values_only=True)]
            self.assertEqual(a, b, name)

    def test_demo_assistant_is_labelled_and_balanced(self):
        got = run_js([
            {'op': 'assist', 'description': 'Purchased equipment for SAR 50,000, paid 20,000 in cash and the rest on credit', 'amount': '50000'},
            {'op': 'assist', 'description': 'Received cash from a customer for an outstanding invoice', 'amount': '15000'},
            {'op': 'assist', 'description': 'Paid office rent for December', 'amount': '4000'},
            {'op': 'assist', 'description': 'Customer refund issued', 'amount': '100'},
            {'op': 'assist', 'description': 'Something unrelated', 'amount': '100'},
        ])
        self.assertEqual([l['account'] for l in got[0]['ok']['lines']], ['1500', '1000', '2000'])
        self.assertEqual(validate(got[0]['ok']['lines'], '50000')[2]['credit'], '30000.00')
        self.assertEqual(got[1]['ok']['lines'][1]['account'], '1100')
        self.assertEqual(got[2]['ok']['lines'][0]['account'], '5100')
        for g in got[:3]:
            self.assertIn('not AI', g['ok']['source'])
        self.assertIn('error', got[3])
        self.assertIn('error', got[4])


if __name__ == '__main__':
    unittest.main()
