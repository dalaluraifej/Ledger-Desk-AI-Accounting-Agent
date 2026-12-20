"""Builds docs/assets/sample-data.js: six months of fictional journals for the demo.

Every journal is created with the same rules and validation as the local app,
and the script stops if the reports do not tie out. Run from the repo root:
    python tools/build_demo_data.py
"""
import json, sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))
from agent import ACCOUNTS, draft_rule, validate  # noqa: E402
from reports import build_reports  # noqa: E402

COMPANY = 'Rawdah Office Supplies (fictional)'
# Hand-written sample entries. They show what an AI-drafted journal looks like; no model produced them.
SAMPLE_AI = 'Sample entry written by hand to illustrate an AI-style draft (not model output)'
entries = []


def post(date, kind, amt, desc, ref='', cashflow='', source='Rule-based draft'):
    d = draft_rule(kind, amt)
    entries.append({'date': date, 'description': desc, 'lines': validate(d['lines'], amt), 'source': source,
                    'reference': ref, 'cashflow': cashflow, 'id': f'demo-{len(entries) + 1:03d}', 'reversal_of': ''})


def compound(date, lines, desc, ref='', cashflow='', source=SAMPLE_AI):
    entries.append({'date': date, 'description': desc, 'lines': validate(lines), 'source': source,
                    'reference': ref, 'cashflow': cashflow, 'id': f'demo-{len(entries) + 1:03d}', 'reversal_of': ''})


# July: set-up
post('2026-07-01', 'capital', '250000', 'Owner contributed starting capital', 'CAP-001')
post('2026-07-02', 'loan', '120000', 'Five-year term loan received from bank', 'LN-2026-01')
post('2026-07-03', 'bank_deposit', '150000', 'Transferred surplus cash to bank account', 'TRF-001')
compound('2026-07-05', [
    {'account': '1500', 'debit': '84000', 'credit': '0'},
    {'account': '1000', 'debit': '0', 'credit': '34000'},
    {'account': '2000', 'debit': '0', 'credit': '50000'}],
    'Warehouse racking and delivery van: SAR 34,000 paid in cash, balance on 60-day supplier terms', 'INV-AT-2207', 'Investing')
post('2026-07-06', 'prepaid', '36000', 'Six months of warehouse rent paid in advance', 'RENT-H2')

month_plan = [
    # month, credit purchases, credit sales, cash sales, cogs, collections, supplier pay, salaries, utilities, office
    ('07', '68000', '42000', '9500', '26000', '24000', '20000', '18000', '1900', '850'),
    ('08', '45000', '51000', '11200', '31500', '46000', '52000', '18000', '2300', '640'),
    ('09', '52000', '57500', '12800', '35200', '55000', '48000', '18500', '2450', '910'),
    ('10', '61000', '63800', '10900', '38100', '60500', '55000', '18500', '2100', '720'),
    ('11', '58000', '71200', '14300', '43400', '66000', '60000', '19000', '1850', '1150'),
    ('12', '47000', '68400', '15600', '42100', '62000', '58000', '19000', '2050', '980'),
]
names = {'07': 'July', '08': 'August', '09': 'September', '10': 'October', '11': 'November', '12': 'December'}
for m, buy, csale, cash_sale, cogs, collect, pay, sal, util, office in month_plan:
    n = names[m]
    post(f'2026-{m}-04', 'credit_inventory', buy, f'{n} stock purchase from Najd Paper Co. on 30-day terms', f'PO-{m}01')
    post(f'2026-{m}-12', 'credit_sale', csale, f'{n} invoices to corporate customers', f'SI-{m}-B2B')
    post(f'2026-{m}-15', 'cash_sale', cash_sale, f'{n} counter sales', f'POS-{m}')
    post(f'2026-{m}-15', 'cogs', cogs, f'Cost of goods sold for {n}', f'COGS-{m}')
    post(f'2026-{m}-20', 'collect_receivable', collect, f'Customer receipts against {n} invoices', f'RCPT-{m}')
    post(f'2026-{m}-22', 'pay_supplier', pay, f'Payment to Najd Paper Co.', f'PAY-{m}',
         cashflow='' if m == '11' else 'Operating')  # November left unclassified to show the review flag
    post(f'2026-{m}-27', 'salary', sal, f'{n} payroll', f'PR-{m}')
    post(f'2026-{m}-28', 'utilities', util, f'{n} electricity and water', f'UTIL-{m}')
    post(f'2026-{m}-28', 'office', office, f'Office supplies and printing for {n}', f'OFF-{m}')
    post(f'2026-{m}-30', 'prepaid_rent_expense', '6000', f'{n} share of prepaid warehouse rent', f'RENT-{m}')
    post(f'2026-{m}-30', 'depreciation', '1400', f'{n} depreciation on racking and van', f'DEP-{m}')
    post(f'2026-{m}-30', 'interest', '700', f'{n} loan interest', f'LN-INT-{m}')
    if m in ('09', '12'):
        post(f'2026-{m}-30', 'loan_repayment', '6000', 'Quarterly loan principal instalment', f'LN-PRN-{m}')
    if m == '10':
        post('2026-10-31', 'drawings', '8000', 'Owner withdrawal for personal use', 'DRW-001')

# Deliberate exception: the October utilities bill keyed twice
post('2026-10-28', 'utilities', '2100', 'October electricity and water', 'UTIL-10B')

# A wrong draft, its reversal and the correction, kept for the audit trail
wrong = len(entries)
compound('2026-12-05', [
    {'account': '5400', 'debit': '12500', 'credit': '0'},
    {'account': '1000', 'debit': '0', 'credit': '12500'}],
    'Laptops for the sales team', 'INV-TEC-118', source=SAMPLE_AI)
w = entries[wrong]
entries.append({**w, 'id': f'demo-{len(entries) + 1:03d}', 'date': '2026-12-06',
                'description': f'Reversal of journal {wrong + 1}: laptops are equipment, not office expense',
                'lines': [{'account': l['account'], 'debit': l['credit'], 'credit': l['debit']} for l in w['lines']],
                'source': 'Manual reversal', 'reversal_of': w['id']})
post('2026-12-06', 'equipment', '12500', 'Laptops for the sales team (capitalised)', 'INV-TEC-118-C')

queue = [
    {'id': 'q-001', 'date': '2026-12-18', 'description': 'Received SAR 18,500 from Al Noor Trading for invoice SI-12-B2B',
     'reference': 'RCPT-12B', 'cashflow': '', 'amount': '18500', 'status': 'Pending review',
     'source': 'Demo rule matcher (simulated, not AI)', 'note': 'Matched “customer payment” by keyword rules.',
     'lines': [{'account': '1000', 'debit': '18500', 'credit': '0'}, {'account': '1100', 'debit': '0', 'credit': '18500'}],
     'submitted': '2026-12-18T09:12:00', 'origin': 'Journal entry'},
    {'id': 'q-002', 'date': '2026-12-19', 'description': 'Accrue December consultancy fee (invoice not yet received)',
     'reference': 'ACR-12', 'cashflow': '', 'amount': '4200', 'status': 'Pending review', 'source': 'Rule-based draft',
     'note': 'Other expense accrued.',
     'lines': [{'account': '5500', 'debit': '4200', 'credit': '0'}, {'account': '2100', 'debit': '0', 'credit': '4200'}],
     'submitted': '2026-12-19T14:40:00', 'origin': 'Journal entry'},
    {'id': 'q-003', 'date': '2026-12-19', 'description': 'Printer purchase from batch file, cash part keyed incorrectly',
     'reference': 'IMP-7', 'cashflow': 'Investing', 'amount': '', 'status': 'Pending review', 'source': 'Batch import (row 7)',
     'note': 'Imported draft does not balance. Correct the lines before approval.',
     'lines': [{'account': '1500', 'debit': '6800', 'credit': '0'}, {'account': '1000', 'debit': '0', 'credit': '2800'},
               {'account': '2000', 'debit': '0', 'credit': '3500'}],
     'submitted': '2026-12-19T16:05:00', 'origin': 'Batch import'},
]

r = build_reports(entries, ACCOUNTS, validate)
s = r['summary']
assert s['debit'] == s['credit'], 'trial balance'
bs = {row[1]: row[2] for row in r['sheets']['Balance sheet'][1:] if row[0] == 'Check'}
assert bs['Difference'] == 0, 'balance sheet'
cf = dict(r['sheets']['Cash flow'][1:])
assert cf['Reconciliation difference'] == 0, 'cash flow'
assert s['cash'] > 0
print('journals', len(entries), 'profit', s['profit'], 'cash', s['cash'], 'assets', s['assets'])
for a in r['alerts']:
    print(' -', a)

out = ROOT / 'docs' / 'assets' / 'sample-data.js'
out.write_text('// Generated by tools/build_demo_data.py. Fictional data for the GitHub Pages demo.\n'
               'window.LEDGER_SAMPLE = ' + json.dumps({'company': COMPANY, 'entries': entries, 'queue': queue}, indent=1) + ';\n',
               encoding='utf-8')
print('wrote', out.relative_to(ROOT))
