"""Browser click-through of every Ledger Desk screen, in demo or local mode.

Optional, needs Playwright (pip install playwright && playwright install chromium).
Not part of the unittest suite. Usage, from the repo root:
    python -m http.server 8000 --directory docs        # then:
    python tests/e2e/ui_flow.py http://127.0.0.1:8000/ demo
    python agent.py                                      # then:
    python tests/e2e/ui_flow.py http://127.0.0.1:8765/ local
Set CHROME=/path/to/chrome to use an installed browser instead of Playwright's."""
import os, sys, re, io, json, tempfile
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]
from decimal import Decimal as D
from playwright.sync_api import sync_playwright, expect
sys.path.insert(0, str(ROOT))
from agent import ACCOUNTS, validate
from reports import build_reports

BASE = sys.argv[1]; MODE = sys.argv[2]
results = []
def ok(name, cond, extra=''):
    results.append((name, bool(cond), extra)); print(('PASS ' if cond else 'FAIL ') + name + (' :: ' + str(extra) if extra and not cond else ''))

def fig(page, label):
    t = page.locator('.figure', has=page.locator('.lab', has_text=re.compile('^' + label + '$'))).first.locator('.val').inner_text()
    return D(t.replace('SAR', '').replace(',', '').replace('(', '-').replace(')', '').strip())

def nav(page, r):
    page.click(f'a[data-route="{r}"]'); page.wait_for_function(f"location.hash === '#/{r}'"); page.wait_for_timeout(250)

def confirm(page):
    page.locator('dialog .d-foot .btn').last.click()

def state(page):
    return page.evaluate('() => ({entries: window.LedgerDesk.state.entries, queue: window.LedgerDesk.state.queue})')

with sync_playwright() as p:
    b = p.chromium.launch(**({'executable_path': os.environ['CHROME']} if os.environ.get('CHROME') else {}))
    ctx = b.new_context(viewport={'width': 1440, 'height': 900}, accept_downloads=True)
    page = ctx.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(BASE); page.wait_for_selector('.figures')

    if MODE == 'local':
        # seed the local app with the demo books through the UI's own storage
        data = open(ROOT / 'docs' / 'assets' / 'sample-data.js', encoding='utf-8').read()
        sample = json.loads(data[data.index('{'):data.rindex(';')])
        page.evaluate("s => { localStorage.setItem('ledger-desk-v1', JSON.stringify(s.entries)); localStorage.setItem('ledger-desk-v1-queue', JSON.stringify(s.queue)); }", sample)
        page.reload(); page.wait_for_selector('.figures')
        ok('local mode badge', 'Local' in page.locator('.mode-card').inner_text())
    else:
        ok('demo mode badge', 'Demo Mode' in page.locator('.mode-card').inner_text())
        ok('demo banner present', page.locator('text=You are viewing the browser demo').count() == 1)

    st = state(page)
    py = build_reports(st['entries'], ACCOUNTS, validate)
    ok('dashboard net income = python', fig(page, 'Net income') == py['summary']['profit'], fig(page, 'Net income'))
    ok('dashboard cash = python', fig(page, 'Cash and bank') == py['summary']['cash'])
    ok('dashboard assets = python', fig(page, 'Total assets') == py['summary']['assets'])
    ok('dashboard equity = python', fig(page, 'Equity') == py['summary']['equity'])
    ok('books check chips', page.locator('.chip', has_text='Trial balance balanced').count() == 1 and page.locator('.chip', has_text='A = L + E').count() == 1)
    ok('approvals badge 3', page.locator('.nav .count').inner_text() == '3')

    # chart filters
    page.get_by_role('button', name='Revenue', exact=True).click()
    ok('series filter revenue only', page.locator('.legend span', has_text='Expenses').count() == 0)
    page.get_by_role('button', name='Cumulative').click()
    page.get_by_role('button', name='Both').click()
    page.get_by_role('button', name='Show as table').click()
    rows = page.locator('.chart-box table tbody tr')
    ok('chart table has 6 months', rows.count() == 6, rows.count())
    last_rev = D(rows.nth(5).locator('td').nth(1).inner_text().replace(',', ''))
    ok('cumulative revenue = total revenue', last_rev == D(fig(page, 'Revenue')))
    page.get_by_role('button', name='Hide table').click()
    page.get_by_role('button', name='Monthly').click()
    page.locator('.chart-box svg rect[tabindex="0"]').first.hover()
    ok('bar tooltip shows', page.locator('.tooltip.show').count() == 1 and 'Net income' in page.locator('.tooltip.show').inner_text())

    # custom period
    page.locator('.period select').select_option('custom')
    page.locator('.period input[aria-label="From date"]').fill('2026-10-01')
    page.locator('.period input[aria-label="From date"]').dispatch_event('change')
    page.locator('.period input[aria-label="To date"]').fill('2026-12-31')
    page.locator('.period input[aria-label="To date"]').dispatch_event('change')
    page.wait_for_timeout(400)
    pq = build_reports(st['entries'], ACCOUNTS, validate, '2026-10-01', '2026-12-31')
    ok('period net income = python', fig(page, 'Net income') == pq['summary']['profit'], (fig(page, 'Net income'), pq['summary']['profit']))
    ok('period subtitle', '1 Oct 2026 to 31 Dec 2026' in page.locator('#pageSub').inner_text())
    page.locator('.period select').select_option('all'); page.wait_for_timeout(300)

    # --- journal: assist / AI tab
    n0 = len(state(page)['entries'])
    nav(page, 'journal')
    if MODE == 'demo':
        page.get_by_role('button', name='Try an example').click()
        page.wait_for_selector('#balanceBar')
        ok('assist draft labelled simulated', 'Demo rule matcher (simulated, not AI)' in page.locator('.provenance').inner_text())
        ok('assist split draft 3 lines', page.locator('.editor tbody tr').count() == 3)
        ok('assist draft balanced', 'Balanced' in page.locator('#balanceBar').inner_text())
        page.get_by_role('button', name='Submit for approval').click()
        page.wait_for_timeout(300)
        ok('submitted to queue', page.locator('.nav .count').inner_text() == '4')
        # unknown description
        page.locator('#in-desc').fill('Something odd happened'); page.locator('#in-amt').fill('100')
        page.get_by_role('button', name='Suggest journal').click(); page.wait_for_timeout(400)
        ok('assist refuses unknown text', page.locator('.toast.bad').count() >= 1)
    else:
        ok('AI button disabled without Ollama', page.get_by_role('button', name='Draft with AI').is_disabled())
        ok('AI unavailable notice', 'Local AI is not available' in page.locator('.notice').first.inner_text())

    # --- rule tab, edit to unbalance, then fix and approve
    page.get_by_role('tab', name='Transaction type').click()
    page.locator('#in-kind').select_option('credit_sale'); page.locator('#in-amt').fill('1000'); page.locator('#in-desc').fill('Invoice to Test Co')
    page.locator('#in-ref').fill('TEST-1')
    page.get_by_role('button', name='Draft journal').click(); page.wait_for_selector('#balanceBar')
    page.locator('input[aria-label="Debit, line 1"]').fill('900')
    ok('unbalanced indicator', 'Not balanced' in page.locator('#balanceBar').inner_text() and 'Out by SAR 100.00' in page.locator('#balanceBar').inner_text())
    page.get_by_role('button', name='Approve and post').click(); page.wait_for_timeout(400)
    ok('unbalanced approval rejected', len(state(page)['entries']) == n0, page.locator('.toast').last.inner_text())
    page.locator('input[aria-label="Debit, line 1"]').fill('1000')
    page.locator('input[aria-label="Credit, line 2"]').fill('1000')
    page.locator('input[aria-label="Debit, line 1"]').fill('1200'); page.locator('input[aria-label="Credit, line 2"]').fill('1200')
    ok('amount mismatch indicator', 'differs from the entered amount' in page.locator('#balanceBar').inner_text())
    page.get_by_role('button', name='Approve and post').click(); page.wait_for_timeout(400)
    ok('amount mismatch rejected by validator', len(state(page)['entries']) == n0)
    page.locator('input[aria-label="Debit, line 1"]').fill('1000'); page.locator('input[aria-label="Credit, line 2"]').fill('1000')
    page.get_by_role('button', name='Approve and post').click(); page.wait_for_timeout(500)
    ok('rule journal approved', len(state(page)['entries']) == n0 + 1)
    e = state(page)['entries'][-1]
    ok('posted lines correct', [(l['account'], D(l['debit']), D(l['credit'])) for l in e['lines']] == [('1100', D(1000), D(0)), ('4000', D(0), D(1000))])

    # --- duplicate warning: same draft again
    page.get_by_role('button', name='Draft journal').click(); page.wait_for_selector('#balanceBar')
    page.get_by_role('button', name='Approve and post').click(); page.wait_for_selector('dialog')
    ok('duplicate dialog', 'Possible duplicate' in page.locator('dialog').inner_text())
    page.locator('dialog .d-foot .btn').first.click()  # cancel
    page.wait_for_timeout(200)
    ok('duplicate cancelled', len(state(page)['entries']) == n0 + 1)
    page.get_by_role('button', name='Discard').click(); confirm(page)

    # --- manual compound journal with add/remove lines
    page.get_by_role('tab', name='Manual journal').click()
    page.get_by_role('button', name='Try an example').click(); page.wait_for_selector('#balanceBar')
    ok('manual example balanced', 'Balanced' in page.locator('#balanceBar').inner_text())
    page.get_by_role('button', name='Add line').click()
    ok('line added', page.locator('.editor tbody tr').count() == 4)
    page.get_by_role('button', name='Remove line 4').click()
    page.get_by_role('button', name='Submit for approval').click(); page.wait_for_timeout(400)
    q = state(page)['queue']
    ok('manual submitted', any(x['reference'] == 'MIX-12' for x in q))

    # --- approvals: unbalanced blocked, edit & fix, reject, approve
    nav(page, 'approvals')
    card = page.locator('.review-card', has_text='Printer purchase')
    ok('unbalanced card flagged', card.locator('.chip', has_text='Not balanced').count() == 1)
    ok('unbalanced approve disabled', card.get_by_role('button', name='Approve and post').is_disabled())
    card.get_by_role('button', name='Edit').click(); page.wait_for_selector('#balanceBar')
    page.locator('input[aria-label="Credit, line 2"]').fill('3300')
    page.get_by_role('button', name='Resubmit for approval').click(); page.wait_for_timeout(400)
    nav(page, 'approvals')
    card = page.locator('.review-card', has_text='Printer purchase')
    ok('fixed card balanced', card.locator('.chip', has_text='Balanced').count() == 1)
    before = len(state(page)['entries'])
    card.get_by_role('button', name='Approve and post').click(); page.wait_for_timeout(500)
    ok('queue approval posts', len(state(page)['entries']) == before + 1)
    card = page.locator('.review-card', has_text='consultancy')
    card.get_by_role('button', name='Reject').click(); page.locator('dialog textarea').fill('No invoice attached'); confirm(page); page.wait_for_timeout(300)
    ok('rejected section', page.locator('text=Rejected drafts').count() == 1 and page.locator('text=No invoice attached').count() == 1)

    # --- batch import
    nav(page, 'import')
    page.get_by_role('button', name='Load sample: full cycle').click(); page.wait_for_selector('table.t tbody tr')
    ok('import 8 rows', page.locator('table.t tbody tr').count() == 8)
    page.get_by_role('button', name='Draft all rows').click(); page.wait_for_timeout(1200 if MODE == 'local' else 2500)
    ok('all drafted', page.locator('.chip', has_text='Draft ready').count() == 8, page.locator('table.t').inner_text()[:300])
    qn = len(state(page)['queue'])
    page.get_by_role('button', name='Send all drafts to approvals').click(); page.wait_for_timeout(300)
    ok('sent to approvals', len(state(page)['queue']) == qn + 8)
    page.get_by_role('button', name='Load sample: mixed').click(); page.wait_for_timeout(300)
    if page.locator('dialog').count(): confirm(page)
    page.wait_for_timeout(500)
    ok('mixed sample 6 rows', page.locator('table.t tbody tr').count() == 6)
    page.get_by_role('button', name='Draft all rows').click(); page.wait_for_timeout(2500)
    last = page.locator('table.t tbody tr').nth(5)
    if MODE == 'demo':
        ok('row without kind drafted by demo matcher', 'Draft ready' in last.inner_text())
        last.get_by_role('button', name='Review').click(); page.wait_for_selector('#balanceBar')
        ok('imported split draft 3 lines', page.locator('.editor tbody tr').count() == 3)
        page.get_by_role('button', name='Discard').click(); confirm(page)
    else:
        ok('row without kind fails without AI', 'Failed' in last.inner_text())
    # invalid file via set_input_files
    nav(page, 'import')
    page.set_input_files('#batchFile', files=[{'name': 'bad.csv', 'mimeType': 'text/csv', 'buffer': b'date,description,amount\n2026-02-30,Bad,5\n2026-01-01,Neg,-3\n'}])
    page.wait_for_timeout(600)
    if page.locator('dialog').count(): confirm(page); page.wait_for_timeout(600)
    ok('invalid rows flagged', page.locator('.chip', has_text='Invalid input').count() == 2)

    # --- transactions: search, expand, reverse
    nav(page, 'transactions')
    page.locator('input[type=search]').fill('laptops')
    ok('search finds 3 laptop journals', page.locator('table.t tbody tr.click').count() == 3)
    page.locator('input[type=search]').fill('')
    page.locator('input[type=search]').fill('TEST-1')
    page.locator('table.t tbody tr.click').first.click()
    page.get_by_role('button', name='Reverse').click(); confirm(page); page.wait_for_selector('#balanceBar')
    ok('reversal draft swaps sides', page.locator('input[aria-label="Credit, line 1"]').input_value() == '1000.00' or page.locator('input[aria-label="Credit, line 1"]').input_value() == '1000')
    before = len(state(page)['entries'])
    page.get_by_role('button', name='Approve and post').click(); page.wait_for_timeout(500)
    if page.locator('dialog').count(): confirm(page); page.wait_for_timeout(500)
    ok('reversal posted', len(state(page)['entries']) == before + 1)
    nav(page, 'transactions')
    page.locator('input[type=search]').fill('TEST-1')
    ok('original marked reversed', page.locator('.chip', has_text='Reversed').count() == 1 and page.locator('.chip', has_text='Reversal').count() >= 1)
    page.locator('tr.click', has=page.locator('.chip', has_text='Reversed')).click()
    ok('reverse disabled after reversal', page.get_by_role('button', name='Reverse').is_disabled())
    # export CSV
    with page.expect_download() as dl: page.get_by_role('button', name='Export CSV').click()
    csv = open(dl.value.path(), encoding='utf-8-sig').read()
    ok('transactions CSV export', csv.startswith('"Journal","Date"') and 'TEST-1' in csv)

    # --- chart of accounts -> ledger
    nav(page, 'accounts')
    page.locator('tr.click', has_text='Accounts receivable').click()
    page.wait_for_timeout(300)
    ok('ledger opens for AR', '1100' in page.locator('.panel-head h2').first.inner_text(), (page.url, page.locator('.panel-head h2').first.inner_text()))
    page.locator('select[aria-label="Account"]').select_option('1000')
    st = state(page); py = build_reports(st['entries'], ACCOUNTS, validate)
    closing = page.locator('tr.total td').last.inner_text()
    ok('ledger closing cash = python', D(closing.replace(' Dr', '').replace(',', '')) == py['summary']['cash'] - sum(D(r[4]) - D(r[5]) for r in py['sheets']['Trial balance'][1:] if r[0] == '1010'), closing)

    # --- trial balance & statements
    nav(page, 'trial')
    ok('trial balance balanced notice', 'Balanced' in page.locator('.notice').first.inner_text())
    nav(page, 'statements')
    ni = page.locator('.statement tr.grand td.amt').inner_text()
    ok('income statement net = python', D(ni.replace(',', '').replace('(', '-').replace(')', '')) == py['summary']['profit'], ni)
    page.get_by_role('tab', name='Balance sheet').click()
    ok('balance sheet check zero', page.locator('.statement tr.check td.amt').inner_text() == '0.00')
    page.get_by_role('tab', name='Cash flow').click()
    ok('cash flow reconciles', page.locator('.statement tr.check td.amt').inner_text() == '0.00')
    with page.expect_download() as dl: page.get_by_role('button', name='Excel workbook').click()
    import openpyxl
    import shutil; xl = os.path.join(tempfile.mkdtemp(), 'r.xlsx'); shutil.copy(dl.value.path(), xl); ok('excel filename', dl.value.suggested_filename == 'Ledger_Desk_Reports.xlsx')
    wb = openpyxl.load_workbook(xl)
    ok('excel workbook 9 sheets', len(wb.sheetnames) == 9, wb.sheetnames)
    bs = {r[1]: r[2] for r in wb['Balance sheet'].iter_rows(min_row=2, values_only=True)}
    ok('excel balance sheet difference 0', bs['Difference'] == 0)
    ok('excel total assets = python', D(str(bs['Assets'])) == py['summary']['assets'])
    with page.expect_download() as dl: page.get_by_role('button', name='CSV').click()
    ok('statement CSV', 'Closing cash' in open(dl.value.path(), encoding='utf-8-sig').read())

    # --- controls
    nav(page, 'controls')
    ok('controls all reconciliations pass', page.locator('.chip', has_text='Pass').count() >= 4)
    li = page.locator('li', has_text='Possible duplicate').first
    ids = re.findall(r'journals (\d+) and (\d+)', li.inner_text())
    li.get_by_role('button', name='View journals').click(); page.wait_for_timeout(300)
    shown = page.locator('table.t tbody tr.click').count()
    ok('duplicate drill-down shows 2', shown == 2, (ids, shown, page.locator('table.t tbody').inner_text()[:500]))

    # --- theme
    page.click('#themeBtn')
    ok('dark theme applied', page.evaluate("document.documentElement.dataset.theme") == 'dark')
    page.reload(); page.wait_for_selector('.panel')
    ok('dark theme persists', page.evaluate("document.documentElement.dataset.theme") == 'dark')
    page.click('#themeBtn')

    # --- settings: backup, clear, restore
    nav(page, 'settings')
    with page.expect_download() as dl: page.get_by_role('button', name='Download backup').click()
    backup = dl.value.path(); count = len(state(page)['entries'])
    page.get_by_role('button', name='Clear all journals').click(); confirm(page); page.wait_for_timeout(400)
    ok('cleared', len(state(page)['entries']) == 0)
    nav(page, 'dashboard')
    ok('empty dashboard copy', page.locator('text=No activity in this period').count() == 1)
    nav(page, 'settings')
    page.set_input_files('#restoreFile', backup); page.wait_for_selector('dialog'); confirm(page); page.wait_for_timeout(600)
    ok('restored', len(state(page)['entries']) == count, (len(state(page)['entries']), count))
    if MODE == 'demo':
        page.get_by_role('button', name='Reload sample data').click(); confirm(page); page.wait_for_timeout(500)
        ok('sample reloaded', len(state(page)['entries']) == 84 and len(state(page)['queue']) == 3)
    page.get_by_role('button', name='How the two modes differ').click()
    ok('mode dialog', page.locator('dialog h2').inner_text() in ('About Demo Mode', 'About local mode'))
    confirm(page)

    # --- mobile
    page.set_viewport_size({'width': 390, 'height': 844})
    page.click('.menu-btn'); page.wait_for_timeout(350)
    ok('mobile drawer opens', page.locator('.shell.nav-open').count() == 1)
    nav(page, 'trial'); page.wait_for_timeout(350)
    ok('drawer closes on navigate', page.locator('.shell.nav-open').count() == 0)
    w = page.evaluate('document.documentElement.scrollWidth')
    ok('no horizontal page overflow on mobile', w <= 391, w)

    if MODE == 'local': errors = [e for e in errors if '400 (Bad Request)' not in e]  # deliberate invalid journals sent to /validate
    ok('no console errors', not errors, errors)
    b.close()

fails = [r for r in results if not r[1]]
print(f'\n{len(results) - len(fails)}/{len(results)} passed')
sys.exit(1 if fails else 0)
