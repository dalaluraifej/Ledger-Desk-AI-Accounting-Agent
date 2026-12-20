/*
 * Ledger Desk browser accounting engine.
 *
 * A JavaScript port of the rules in agent.py, reports.py and batch_import.py,
 * used by the GitHub Pages demo so it runs without Python or Ollama.
 * Amounts are held as BigInt halalas (cents) so every sum is exact.
 * tests/engine_parity.test.js checks the results against the Python engine.
 *
 * The local application keeps using the Python server for drafting,
 * validation, reports and Excel export. In local mode this file is only used
 * for chart aggregation and client-side helpers.
 */
(function (root) {
  'use strict';

  const ACCOUNTS = {"1000":"Cash","1100":"Accounts receivable","1200":"Inventory","1300":"Prepaid expenses","1500":"Equipment","2000":"Accounts payable","2100":"Accrued expenses","2300":"Loans payable","3000":"Owner capital","4000":"Sales revenue","5000":"Cost of goods sold","5100":"Rent expense","5200":"Salaries expense","5300":"Utilities expense","5400":"Office expense","5500":"Other expense","1010":"Bank","1400":"VAT receivable","1510":"Accumulated depreciation","1600":"Intangible assets","2200":"VAT payable","2250":"Income tax payable","3100":"Owner drawings","3200":"Retained earnings","4100":"Other income","5600":"Depreciation expense","5700":"Interest expense","5800":"Tax expense"};
  const RULES = {"cash_sale":["1000","4000","Cash sale"],"credit_sale":["1100","4000","Credit sale"],"cash_inventory":["1200","1000","Inventory purchase paid in cash"],"credit_inventory":["1200","2000","Inventory purchase on credit"],"collect_receivable":["1000","1100","Customer payment"],"pay_supplier":["2000","1000","Supplier payment"],"rent":["5100","1000","Rent paid"],"salary":["5200","1000","Salaries paid"],"utilities":["5300","1000","Utilities paid"],"equipment":["1500","1000","Equipment purchased"],"capital":["1000","3000","Owner contribution"],"loan":["1000","2300","Loan proceeds"],"cogs":["5000","1200","Recognize cost of goods sold"],"prepaid":["1300","1000","Prepayment"],"office":["5400","1000","Office expense paid"],"accrued":["5500","2100","Other expense accrued"],"depreciation":["5600","1510","Record depreciation"],"drawings":["3100","1000","Owner withdrawal"],"loan_repayment":["2300","1000","Repay loan principal"],"prepaid_rent_expense":["5100","1300","Recognize prepaid rent"],"bank_deposit":["1010","1000","Transfer cash to bank"],"interest":["5700","1000","Pay interest"],"tax_accrual":["5800","2250","Record tax expense"]};
  const CASH = new Set(['1000', '1010']);
  const CATEGORIES = ['Operating', 'Investing', 'Financing', 'Unclassified'];
  const TYPES = { '1': 'Assets', '2': 'Liabilities', '3': 'Equity', '4': 'Revenue', '5': 'Expenses' };
  const MAX_AMOUNT = 10000000000000n; // SAR 100,000,000,000 in halalas

  const accountType = code => TYPES[String(code)[0]];
  const sortedCodes = () => Object.keys(ACCOUNTS).sort();

  // ---------- exact decimal helpers ----------
  const DEC_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;
  function toCents(value) {
    const s = String(value).trim();
    if (!DEC_RE.test(s)) throw new Error('Invalid amount');
    const neg = s[0] === '-';
    const body = s.replace(/^[+-]/, '');
    let [i, f = ''] = body.split('.');
    if (f.replace(/0+$/, '').length > 2) return null; // more than 2 significant decimals
    f = (f + '00').slice(0, 2);
    const c = BigInt(i || '0') * 100n + BigInt(f);
    return neg ? -c : c;
  }
  function amount(value) {
    let c;
    try { c = toCents(value); } catch (e) { throw new Error('Invalid amount'); }
    if (c === null || c <= 0n || c > MAX_AMOUNT) throw new Error('Enter a positive amount with up to 2 decimals.');
    return c;
  }
  function fmt(c) { // cents -> plain decimal string, e.g. "-1234.50"
    const neg = c < 0n; const a = neg ? -c : c;
    return (neg ? '-' : '') + (a / 100n).toString() + '.' + (a % 100n).toString().padStart(2, '0');
  }
  const fmtNice = c => fmt(c).replace(/\B(?=(\d{3})+(?!\d))(?=\d*\.)/g, ',');
  const max0 = c => (c > 0n ? c : 0n);
  const sum = arr => arr.reduce((s, x) => s + x, 0n);

  // ---------- drafting and validation ----------
  function draftRule(kind, value) {
    const a = amount(value);
    if (!(kind in RULES)) throw new Error('Choose a transaction type.');
    const [d, c, n] = RULES[kind];
    return {
      lines: [{ account: d, debit: fmt(a), credit: '0' }, { account: c, debit: '0', credit: fmt(a) }],
      note: n + (kind === 'cash_sale' || kind === 'credit_sale' ? '. Enter a separate COGS entry if applicable.' : ''),
      source: 'Rule-based draft'
    };
  }

  function lineValue(v) {
    if (v === undefined || v === null) v = '0';
    const s = String(v);
    if (s === '0' || s === '0.0' || s === '0.00' || s === '') return 0n;
    return amount(s);
  }

  /** Mirrors agent.validate: 2-20 lines, known accounts, one side per line, balanced. */
  function validate(lines, expected) {
    if (!Array.isArray(lines) || lines.length < 2 || lines.length > 20) throw new Error('Use 2–20 lines.');
    const out = []; let ds = 0n, cs = 0n;
    for (const l of lines) {
      const acc = String((l && l.account) ?? '');
      if (!(acc in ACCOUNTS)) throw new Error('Unknown account.');
      const d = lineValue(l.debit), c = lineValue(l.credit);
      if ((d > 0n) === (c > 0n)) throw new Error('Each line needs either a debit or a credit.');
      ds += d; cs += c;
      out.push({ account: acc, debit: d ? fmt(d) : '0', credit: c ? fmt(c) : '0' });
    }
    if (ds !== cs || ds <= 0n) throw new Error('Debits and credits must balance.');
    if (expected !== undefined && expected !== null && expected !== '' && ds !== amount(expected)) throw new Error('Draft does not match entered amount. Review manually.');
    return out;
  }

  /** Non-throwing balance check for live indicators in the editor. */
  function lineTotals(lines) {
    let d = 0n, c = 0n, bad = false;
    for (const l of lines || []) {
      for (const k of ['debit', 'credit']) {
        try { const v = toCents(l[k] === '' || l[k] == null ? '0' : l[k]); if (v === null || v < 0n) bad = true; else if (k === 'debit') d += v; else c += v; }
        catch (e) { bad = true; }
      }
    }
    return { debit: fmt(d), credit: fmt(c), difference: fmt(d - c), balanced: !bad && d === c && d > 0n, invalid: bad };
  }

  // ---------- demo assistant (deterministic, not AI) ----------
  const MATCHERS = [
    [/\b(owner|shareholder|partner)\b.*\b(invest|contribut|capital|inject)/, 'capital'],
    [/\b(invest|contribut|inject)\w*\b.*\b(owner|capital)/, 'capital'],
    [/\bloan\b.*\b(repay|repaid|principal)|\b(repay|repaid)\w*\b.*\bloan/, 'loan_repayment'],
    [/\binterest\b/, 'interest'],
    [/\b(borrow|loan (received|proceeds)|received (a )?loan|bank loan)/, 'loan'],
    [/\b(withdr[ae]w|drawing)/, 'drawings'],
    [/\bdepreciat/, 'depreciation'],
    [/\b(cost of goods|cogs)\b/, 'cogs'],
    [/\b(deposit\w*|transfer\w*)\b.*\bbank\b/, 'bank_deposit'],
    [/\b(received|collected|receipt)\b.*\bcustomer\b|\bcustomer\b.*\b(paid|settled|payment)/, 'collect_receivable'],
    [/\b(paid|pay|settled?)\b.*\b(supplier|vendor|creditor)/, 'pay_supplier'],
    [/\b(sold|sale|sales|invoiced)\b.*\b(on credit|on account|credit terms|invoice)/, 'credit_sale'],
    [/\b(sold|sale|sales)\b/, 'cash_sale'],
    [/\b(inventory|stock|merchandise|goods)\b.*\b(on credit|on account|credit terms)/, 'credit_inventory'],
    [/\b(bought|purchased?|buy)\b.*\b(inventory|stock|merchandise|goods)/, 'cash_inventory'],
    [/\b(equipment|machine|computer|laptop|vehicle|furniture)\b/, 'equipment'],
    [/\bprepa(id|y)/, 'prepaid'],
    [/\brent\b/, 'rent'],
    [/\b(salar|wage|payroll)/, 'salary'],
    [/\b(electric|water|utilit|internet|telecom)/, 'utilities'],
    [/\b(office|stationery|supplies)\b/, 'office'],
    [/\baccru/, 'accrued'],
    [/\btax\b/, 'tax_accrual']
  ];
  const NUM = String.raw`(?:sar\s*)?([\d,]+(?:\.\d{1,2})?)`;

  /**
   * Demo Mode drafting. Deterministic keyword rules, never a language model.
   * Handles one split pattern (part cash, rest on credit) for asset purchases.
   */
  function demoAssist(description, value) {
    const a = amount(value);
    const text = String(description || '').toLowerCase().trim();
    if (!text) throw new Error('Describe the transaction.');
    const label = 'Demo rule matcher (simulated, not AI)';
    if (/\b(not|never|refund|discount|vat|return|bad debt)\b/.test(text)) {
      throw new Error('The demo matcher does not handle refunds, discounts, VAT or negations. Write a manual journal, or run the local version with Qwen3.');
    }
    const split = text.match(new RegExp(String.raw`(?:paid|paying|pay)\s+${NUM}\s+(?:in\s+)?cash`));
    const restOnCredit = /\b(rest|remaining|balance)\b.*\b(credit|later|owed|payable|account)\b|\bon credit\b|\bowed\b/.test(text);
    if (split && restOnCredit) {
      const cash = amount(split[1].replace(/,/g, ''));
      if (cash < a) {
        const asset = /\b(inventory|stock|merchandise|goods)\b/.test(text) ? '1200' : '1500';
        return {
          lines: [{ account: asset, debit: fmt(a), credit: '0' }, { account: '1000', debit: '0', credit: fmt(cash) }, { account: '2000', debit: '0', credit: fmt(a - cash) }],
          note: 'Split payment: SAR ' + fmtNice(cash) + ' paid in cash, SAR ' + fmtNice(a - cash) + ' on account. Matched by keyword rules; check the supplier invoice.',
          source: label
        };
      }
    }
    for (const [re, kind] of MATCHERS) {
      if (re.test(text)) {
        const d = draftRule(kind, fmt(a));
        d.note = 'Matched “' + RULES[kind][2].toLowerCase() + '” by keyword rules. ' + d.note.replace(/^[^.]*\.?\s*/, '');
        d.note = d.note.trim();
        d.source = label;
        d.matched_rule = kind;
        return d;
      }
    }
    throw new Error('The demo matcher could not classify this description. Pick a transaction type, write a manual journal, or run the local version with Qwen3.');
  }

  // ---------- dates ----------
  function isoDate(v) {
    if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error('Use dates in YYYY-MM-DD format.');
    const [y, m, d] = v.split('-').map(Number);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (y < 1 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) throw new Error('Use dates in YYYY-MM-DD format.');
    return v;
  }

  // ---------- reports (mirrors reports.build_reports) ----------
  function cleanEntries(entries) {
    if (!Array.isArray(entries) || entries.length > 5000) throw new Error('Expected at most 5,000 journals.');
    return entries.map((e, i) => {
      isoDate(e.date);
      const desc = e.description ?? '';
      if (typeof desc !== 'string' || !desc.trim() || desc.length > 1000) throw new Error('Invalid description in journal ' + (i + 1) + '.');
      const category = e.cashflow ?? '';
      if (category !== '' && !CATEGORIES.includes(category)) throw new Error('Invalid cash flow classification.');
      return {
        date: e.date, description: desc, lines: validate(e.lines), source: String(e.source ?? 'Imported').slice(0, 300),
        cashflow: category, reference: String(e.reference ?? '').slice(0, 100), id: String(e.id ?? '').slice(0, 100),
        reversal_of: String(e.reversal_of ?? '').slice(0, 100)
      };
    });
  }
  const cents = l => [toCents(l.debit), toCents(l.credit)];
  function signature(e) {
    const ls = e.lines.map(l => { const [d, c] = cents(l); return [l.account, d, c]; });
    ls.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : x[1] < y[1] ? -1 : x[1] > y[1] ? 1 : x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0));
    return e.date + '|' + ls.map(x => x.join(':')).join(',');
  }
  function cashCategory(e) {
    let net = 0n;
    for (const l of e.lines) if (CASH.has(l.account)) { const [d, c] = cents(l); net += d - c; }
    if (!net) return [0n, ''];
    if (e.cashflow) return [net, e.cashflow];
    const groups = new Set();
    for (const l of e.lines) {
      if (CASH.has(l.account)) continue;
      const [d, c] = cents(l);
      if ((d - c) * net >= 0n) continue;
      const a = l.account;
      if (['2000', '2100', '2200', '2250'].includes(a)) groups.add('Unclassified');
      else if (['1500', '1510', '1600'].includes(a)) groups.add('Investing');
      else if (a[0] === '3' || a === '2300') groups.add('Financing');
      else if (['1100', '1200', '1300', '1400'].includes(a) || a[0] === '4' || a[0] === '5') groups.add('Operating');
      else groups.add('Unclassified');
    }
    return [net, groups.size === 1 ? [...groups][0] : 'Unclassified'];
  }

  function buildReports(entries, start = '', end = '') {
    const es = cleanEntries(entries);
    if (start) isoDate(start);
    if (end) isoDate(end);
    if (start && end && start > end) throw new Error('Start date must be before end date.');
    const inPeriod = e => (!start || e.date >= start) && (!end || e.date <= end);
    const prior = es.filter(e => start && e.date < start);
    const period = es.filter(inPeriod);
    const opening = {}, closing = {}, movement = {}, flows = {};
    const g = (o, k) => o[k] || 0n;
    const add = (o, e) => { for (const l of e.lines) { const [d, c] = cents(l); o[l.account] = g(o, l.account) + d - c; } };
    prior.forEach(e => add(opening, e));
    Object.assign(closing, opening);
    const journals = [], ledger = [], alerts = [], unclassified = [];
    const seen = {};
    es.forEach((e, idx) => {
      const i = idx + 1;
      if (end && e.date > end) return;
      const key = signature(e);
      if (key in seen && inPeriod(e)) alerts.push(`Possible duplicate: journals ${seen[key]} and ${i}. Verify supporting documents.`);
      seen[key] = i;
    });
    const running = Object.assign({}, opening);
    const indexed = es.map((e, idx) => [idx + 1, e]).sort((x, y) => (x[1].date < y[1].date ? -1 : x[1].date > y[1].date ? 1 : x[0] - y[0]));
    for (const [i, e] of indexed) {
      if (!inPeriod(e)) continue;
      add(movement, e); add(closing, e);
      const [cf, cat] = cashCategory(e);
      if (cat) flows[cat] = g(flows, cat) + cf;
      if (cat === 'Unclassified') unclassified.push(i);
      for (const l of e.lines) {
        const a = l.account; const [d, c] = cents(l);
        running[a] = g(running, a) + d - c;
        journals.push([i, e.date, e.description, e.reference, a, ACCOUNTS[a], fmt(d), fmt(c), e.source, cat]);
        ledger.push([a, ACCOUNTS[a], i, e.date, e.description, fmt(d), fmt(c), fmt(max0(running[a])), fmt(max0(-running[a]))]);
      }
    }
    ledger.sort((x, y) => (x[0] < y[0] ? -1 : x[0] > y[0] ? 1 : 0)); // stable, like Python
    const tb = [], income = [], bs = [];
    let rev = 0n, exp = 0n, assets = 0n, liabilities = 0n, equity = 0n;
    for (const a of sortedCodes()) {
      const name = ACCOUNTS[a], b = g(closing, a), m = g(movement, a), o = g(opening, a), typ = accountType(a);
      if (b || o || m) tb.push([a, name, max0(o), max0(-o), max0(b), max0(-b)]);
      if (typ === 'Revenue' && m) { income.push([typ, name, -m]); rev -= m; }
      if (typ === 'Expenses' && m) { income.push([typ, name, m]); exp += m; }
      if (typ === 'Assets' && b) { bs.push([typ, name, b]); assets += b; }
      if (typ === 'Liabilities' && b) { bs.push([typ, name, -b]); liabilities -= b; }
      if (typ === 'Equity' && b) { bs.push([typ, name, -b]); equity -= b; }
      if (typ === 'Assets' && b < 0n && a !== '1510') alerts.push(`${name} has an unusual credit balance.`);
      if (typ === 'Liabilities' && b > 0n) alerts.push(`${name} has an unusual debit balance.`);
    }
    const profit = rev - exp;
    income.sort((x, y) => (x[0] === 'Revenue' ? 0 : 1) - (y[0] === 'Revenue' ? 0 : 1));
    income.push(['Total', 'Revenue', rev], ['Total', 'Expenses', exp], ['Total', 'Net income', profit]);
    let cumulative = 0n;
    for (const [a, v] of Object.entries(closing)) if (a[0] === '4' || a[0] === '5') cumulative -= v;
    bs.push(['Equity', 'Cumulative unclosed earnings', cumulative]); equity += cumulative;
    const order = ['Assets', 'Liabilities', 'Equity'];
    bs.sort((x, y) => order.indexOf(x[0]) - order.indexOf(y[0]));
    bs.push(['Total', 'Assets', assets], ['Total', 'Liabilities', liabilities], ['Total', 'Equity', equity], ['Total', 'Liabilities + equity', liabilities + equity], ['Check', 'Difference', assets - liabilities - equity]);
    const oc = sum([...CASH].map(a => g(opening, a))), cc = sum([...CASH].map(a => g(closing, a)));
    const cf = [['Opening cash', oc], ...CATEGORIES.map(c => [c, g(flows, c)]), ['Net change', cc - oc], ['Closing cash', cc], ['Reconciliation difference', cc - oc - sum(Object.values(flows))]];
    if (unclassified.length) alerts.push('Cash flow classification requires review: journal(s) ' + unclassified.join(', ') + '. Set category in journal review or history.');
    const has = (acc, side) => period.some(e => e.lines.some(l => l.account === acc && toCents(l[side]) > 0n));
    if (has('4000', 'credit') && !has('5000', 'debit')) alerts.push('Sales exist without cost of goods sold. Confirm whether a separate COGS entry is needed.');
    const deb = sum(tb.map(r => r[4])), cre = sum(tb.map(r => r[5]));
    tb.push(['', 'Total', sum(tb.map(r => r[2])), sum(tb.map(r => r[3])), deb, cre]);
    const F = rows => rows.map(r => r.map(v => (typeof v === 'bigint' ? fmt(v) : v)));
    const sheets = {
      'Journal': [['ID', 'Date', 'Description', 'Reference', 'Code', 'Account', 'Debit SAR', 'Credit SAR', 'Source', 'Cash flow'], ...journals],
      'Ledger': [['Code', 'Account', 'Journal', 'Date', 'Description', 'Debit SAR', 'Credit SAR', 'Running debit', 'Running credit'], ...ledger],
      'Trial balance': [['Code', 'Account', 'Opening debit', 'Opening credit', 'Closing debit', 'Closing credit'], ...F(tb)],
      'Income statement': [['Section', 'Account', 'SAR'], ...F(income)],
      'Balance sheet': [['Section', 'Account', 'SAR'], ...F(bs)],
      'Cash flow': [['Category', 'SAR'], ...F(cf)],
      'Review flags': [['Observation'], ...alerts.map(a => [a])],
      'Chart of accounts': [['Code', 'Account', 'Category'], ...sortedCodes().map(k => [k, ACCOUNTS[k], accountType(k)])],
      'Report information': [['Item', 'Value'], ['Start', start || 'All history'], ['End', end || 'Latest recorded'], ['Currency', 'SAR'], ['Scope', 'Educational management reports; not statutory financial statements.'], ['Cash flow', 'Direct method summary; review all unclassified entries and confirm classifications.'], ['Accounting', 'No automatic VAT, closing entries or depreciation schedules.']]
    };
    return {
      sheets,
      summary: { profit: fmt(profit), cash: fmt(cc), assets: fmt(assets), liabilities: fmt(liabilities), equity: fmt(equity), debit: fmt(deb), credit: fmt(cre), journal_count: period.length },
      alerts
    };
  }

  /** Monthly series for dashboard charts (client-side aggregation in both modes). */
  function monthly(entries, start = '', end = '') {
    const months = {};
    const sorted = entries.map((e, i) => [i, e]).sort((x, y) => (x[1].date < y[1].date ? -1 : x[1].date > y[1].date ? 1 : x[0] - y[0]));
    let cash = 0n;
    const expenseByAccount = {};
    for (const [, e] of sorted) {
      const inP = (!start || e.date >= start) && (!end || e.date <= end);
      const m = e.date.slice(0, 7);
      for (const l of e.lines) {
        const [d, c] = cents(l);
        if (CASH.has(l.account)) cash += d - c;
        if (!inP) continue;
        months[m] = months[m] || { month: m, revenue: 0n, expenses: 0n, cash: 0n };
        if (l.account[0] === '4') months[m].revenue += c - d;
        if (l.account[0] === '5') { months[m].expenses += d - c; expenseByAccount[l.account] = (expenseByAccount[l.account] || 0n) + d - c; }
      }
      if (inP && months[m]) months[m].cash = cash;
      else if (inP) months[m] = { month: m, revenue: 0n, expenses: 0n, cash };
    }
    const rows = Object.values(months).sort((a, b) => (a.month < b.month ? -1 : 1));
    // carry closing cash for months that had no cash movement
    return {
      months: rows.map(r => ({ month: r.month, revenue: Number(fmt(r.revenue)), expenses: Number(fmt(r.expenses)), net: Number(fmt(r.revenue - r.expenses)), cash: Number(fmt(r.cash)) })),
      expenses: Object.entries(expenseByAccount).filter(([, v]) => v !== 0n).map(([a, v]) => ({ account: a, name: ACCOUNTS[a], amount: Number(fmt(v)) })).sort((a, b) => b.amount - a.amount)
    };
  }

  /** Balances per account for the chart of accounts page (signed, debit positive). */
  function balances(entries) {
    const out = {}, count = {};
    for (const e of entries) for (const l of e.lines) {
      const [d, c] = cents(l);
      out[l.account] = (out[l.account] || 0n) + d - c; count[l.account] = (count[l.account] || 0) + 1;
    }
    const res = {};
    for (const k of Object.keys(out)) res[k] = { balance: fmt(out[k]), postings: count[k] };
    return res;
  }

  // ---------- CSV ----------
  function parseCSV(text) {
    const rows = []; let row = [], f = '', q = false, i = 0;
    while (i < text.length) {
      const ch = text[i];
      if (q) {
        if (ch === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; }
        else f += ch;
      } else if (ch === '"') q = true;
      else if (ch === ',') { row.push(f); f = ''; }
      else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
      else f += ch;
      i++;
    }
    if (q) throw new Error('Save the CSV as UTF-8.');
    if (f !== '' || row.length) { row.push(f); rows.push(row); }
    return rows;
  }
  function toCSV(rows) {
    const esc = v => { let s = String(v ?? ''); if (/^[=+\-@\t\r]/.test(s) && !/^-?\d+(\.\d+)?$/.test(s)) s = "'" + s; return '"' + s.replace(/"/g, '""') + '"'; };
    return '\uFEFF' + rows.map(r => r.map(esc).join(',')).join('\r\n');
  }

  // ---------- minimal ZIP (read: stored/deflate; write: stored) ----------
  const CRC_TABLE = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(buf) { let c = 0xFFFFFFFF; for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  const utf8 = s => new TextEncoder().encode(s);

  function zipStore(files) { // files: [[name, string]]
    const parts = [], central = []; let offset = 0;
    for (const [name, content] of files) {
      const nameB = utf8(name), data = utf8(content), crc = crc32(data);
      const h = new DataView(new ArrayBuffer(30));
      h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(6, 0x0800, true); h.setUint16(8, 0, true);
      h.setUint16(10, 0, true); h.setUint16(12, 0x21, true); h.setUint32(14, crc, true); h.setUint32(18, data.length, true);
      h.setUint32(22, data.length, true); h.setUint16(26, nameB.length, true); h.setUint16(28, 0, true);
      parts.push(new Uint8Array(h.buffer), nameB, data);
      const c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true);
      c.setUint16(10, 0, true); c.setUint16(12, 0, true); c.setUint16(14, 0x21, true); c.setUint32(16, crc, true);
      c.setUint32(20, data.length, true); c.setUint32(24, data.length, true); c.setUint16(28, nameB.length, true);
      c.setUint32(42, offset, true);
      central.push(new Uint8Array(c.buffer), nameB);
      offset += 30 + nameB.length + data.length;
    }
    const cdSize = central.reduce((s, p) => s + p.length, 0);
    const e = new DataView(new ArrayBuffer(22));
    e.setUint32(0, 0x06054b50, true); e.setUint16(8, files.length, true); e.setUint16(10, files.length, true);
    e.setUint32(12, cdSize, true); e.setUint32(16, offset, true);
    const all = [...parts, ...central, new Uint8Array(e.buffer)];
    const out = new Uint8Array(all.reduce((s, p) => s + p.length, 0)); let p = 0;
    for (const a of all) { out.set(a, p); p += a.length; }
    return out;
  }

  async function inflateRaw(data) {
    const ds = new DecompressionStream('deflate-raw');
    const stream = new Blob([data]).stream().pipeThrough(ds);
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }
  async function unzip(buf) {
    const u8 = new Uint8Array(buf), dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
    let eocd = -1;
    for (let i = u8.length - 22; i >= Math.max(0, u8.length - 65557); i--) if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
    if (eocd < 0) throw new Error('Could not read XLSX workbook.');
    const count = dv.getUint16(eocd + 10, true); let p = dv.getUint32(eocd + 16, true);
    if (count > 300) throw new Error('Workbook is too large.');
    const entries = {}; let total = 0;
    for (let n = 0; n < count; n++) {
      if (dv.getUint32(p, true) !== 0x02014b50) throw new Error('Could not read XLSX workbook.');
      const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true), usize = dv.getUint32(p + 24, true);
      const nlen = dv.getUint16(p + 28, true), xlen = dv.getUint16(p + 30, true), clen = dv.getUint16(p + 32, true), off = dv.getUint32(p + 42, true);
      const name = new TextDecoder().decode(u8.subarray(p + 46, p + 46 + nlen));
      total += usize;
      if (total > 15000000) throw new Error('Workbook is too large.');
      entries[name] = { method, csize, off };
      p += 46 + nlen + xlen + clen;
    }
    return {
      names: Object.keys(entries),
      async read(name) {
        const e = entries[name]; if (!e) throw new Error('Could not read XLSX workbook.');
        const nlen = dv.getUint16(e.off + 26, true), xlen = dv.getUint16(e.off + 28, true);
        const data = u8.subarray(e.off + 30 + nlen + xlen, e.off + 30 + nlen + xlen + e.csize);
        const raw = e.method === 0 ? data : e.method === 8 ? await inflateRaw(data) : null;
        if (!raw) throw new Error('Could not read XLSX workbook.');
        const text = new TextDecoder().decode(raw);
        if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw new Error('XML declarations are not accepted.');
        return text;
      }
    };
  }

  // tiny, purpose-built XML helpers (spreadsheet parts only)
  const unesc = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&amp;/g, '&');
  const attr = (tag, name) => { const m = tag.match(new RegExp('\\s' + name + '\\s*=\\s*"([^"]*)"')); return m ? unesc(m[1]) : null; };
  const tagsOf = (xml, name) => xml.match(new RegExp('<(?:\\w+:)?' + name + '\\b[^>]*?(?:/>|>[\\s\\S]*?</(?:\\w+:)?' + name + '>)', 'g')) || [];
  const texts = xml => (xml.match(/<(?:\w+:)?t\b[^>]*?(?:\/>|>([\s\S]*?)<\/(?:\w+:)?t>)/g) || []).map(t => { const m = t.match(/>([\s\S]*?)</); return m ? unesc(m[1]) : ''; }).join('');

  async function readXlsx(buf) {
    const z = await unzip(buf);
    const wb = await z.read('xl/workbook.xml');
    const sheet = tagsOf(wb, 'sheet')[0];
    if (!sheet) throw new Error('Workbook has no sheets.');
    const rid = (sheet.match(/\s[\w]+:id\s*=\s*"([^"]*)"/) || [])[1];
    const rels = tagsOf(await z.read('xl/_rels/workbook.xml.rels'), 'Relationship');
    const rel = rels.find(r => attr(r, 'Id') === rid);
    if (!rel || attr(rel, 'TargetMode') === 'External') throw new Error('Invalid sheet reference.');
    const target = attr(rel, 'Target') || '';
    const parts = (target.startsWith('/') ? target.slice(1) : 'xl/' + target).split('/');
    const norm = []; for (const s of parts) { if (s === '..') norm.pop(); else if (s && s !== '.') norm.push(s); }
    const path = norm.join('/');
    if (!path.startsWith('xl/worksheets/')) throw new Error('Invalid worksheet path.');
    let shared = [];
    if (z.names.includes('xl/sharedStrings.xml')) shared = tagsOf(await z.read('xl/sharedStrings.xml'), 'si').map(texts);
    const pr = tagsOf(wb, 'workbookPr')[0];
    const epoch1904 = !!pr && ['1', 'true'].includes(attr(pr, 'date1904') || '0');
    const result = [];
    const ws = await z.read(path);
    for (const row of tagsOf(ws, 'row')) {
      const cells = {};
      for (const c of tagsOf(row, 'c')) {
        const open = c.match(/^<[^>]*>/)[0];
        const m = (attr(open, 'r') || '').match(/^([A-Z]+)/);
        if (!m) continue;
        let col = 0; for (const ch of m[1]) col = col * 26 + ch.charCodeAt(0) - 64;
        if (col > 32) continue;
        let val;
        if (/<(?:\w+:)?f\b/.test(c)) val = null;
        else {
          const typ = attr(open, 't') || 'n';
          const vm = c.match(/<(?:\w+:)?v\b[^>]*>([\s\S]*?)<\/(?:\w+:)?v>/); const v = vm ? unesc(vm[1]) : '';
          if (typ === 's') { val = shared[parseInt(v, 10)]; if (val === undefined) throw new Error('Could not read XLSX workbook.'); }
          else if (typ === 'inlineStr') val = texts(c);
          else if (typ === 'e' || typ === 'b') val = null;
          else val = v;
        }
        cells[col - 1] = val;
      }
      const keys = Object.keys(cells).map(Number);
      if (keys.length) { const mx = Math.max(...keys); const arr = []; for (let i = 0; i <= mx; i++) arr.push(i in cells ? cells[i] : ''); result.push([parseInt(attr(row.match(/^<[^>]*>/)[0], 'r') || '0', 10), arr]); }
      if (result.length > 115) throw new Error('Import at most 100 transactions per file.');
    }
    return [result, epoch1904];
  }

  function parseDate(v, epoch1904, excel) {
    if (v === null || v === undefined || String(v).trim() === '') throw new Error('Date is missing.');
    const s = String(v).trim();
    const head = s.length >= 10 && (s.length === 10 || s[10] === 'T') ? s.slice(0, 10) : s;
    try { return isoDate(head); } catch (e) {
      if (excel && /^\d+(\.0*)?$/.test(s)) {
        const n = parseInt(s, 10);
        if (n >= 1 && n <= 100000) {
          const base = epoch1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30);
          return new Date(base + n * 86400000).toISOString().slice(0, 10);
        }
      }
      throw new Error('Use an Excel date or YYYY-MM-DD.');
    }
  }

  /** Mirrors batch_import.parse_import. Accepts an ArrayBuffer or Uint8Array. */
  async function parseImport(filename, buf) {
    const raw = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
    if (raw.length > 2000000) throw new Error('Maximum file size is 2 MB.');
    const lower = String(filename).toLowerCase();
    const excel = lower.endsWith('.xlsx');
    let data, epoch = false;
    if (excel) {
      try { [data, epoch] = await readXlsx(raw); }
      catch (e) { if (/too large|declarations|no sheets|Invalid sheet|Invalid worksheet|at most 100/.test(e.message)) throw e; throw new Error('Could not read XLSX workbook.'); }
    } else if (lower.endsWith('.csv')) {
      let text;
      try { text = new TextDecoder('utf-8', { fatal: true }).decode(raw); } catch (e) { throw new Error('Save the CSV as UTF-8.'); }
      if (text.charCodeAt(0) === 0xFEFF) text = text.slice(1);
      data = parseCSV(text).map((r, i) => [i + 1, r]);
    } else throw new Error('Choose a .xlsx or .csv file.');
    const rows = data.filter(([, r]) => r.some(v => v === null || String(v).trim()));
    if (!rows.length) throw new Error('File is empty.');
    const header = rows[0][1].map(x => String(x ?? '').trim().toLowerCase().replace(/ /g, '_'));
    if (new Set(header).size !== header.length) throw new Error('Column names must be unique.');
    const required = ['date', 'description', 'amount'];
    if (!required.every(k => header.includes(k))) throw new Error('Header must contain date, description, amount; kind is optional.');
    if (rows.length - 1 > 100) throw new Error('Import at most 100 transactions per file.');
    if (rows.length === 1) throw new Error('There are no transactions under the header.');
    return rows.slice(1).map(([rownum, vals]) => {
      const rec = { row: rownum, date: '', description: '', amount: '', kind: '', error: '' };
      const get = k => { const i = header.indexOf(k); return i >= 0 && i < vals.length ? vals[i] : ''; };
      try {
        if ([...required, 'kind'].some(k => get(k) === null)) throw new Error('Formula or error cell; replace it with a literal value.');
        rec.date = String(get('date')); rec.description = String(get('description')).trim(); rec.amount = String(get('amount')); rec.kind = String(get('kind')).trim().toLowerCase();
        rec.date = parseDate(rec.date, epoch, excel);
        if (!rec.description || rec.description.length > 1000) throw new Error('Description must be 1–1000 characters.');
        const ra = rec.amount.trim();
        if (ra.includes(',') && !/^[+-]?\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(ra)) throw new Error('Invalid thousands separators; use a decimal point.');
        rec.amount = fmt(amount(ra.replace(/,/g, '')));
        if (rec.kind && !(rec.kind in RULES)) throw new Error('Unknown kind; use a supported code or leave blank for AI.');
      } catch (e) { rec.error = e.message; }
      return rec;
    });
  }

  // ---------- XLSX export (mirrors reports.workbook) ----------
  function workbook(sheets) {
    const safe = s => String(s).replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const col = n => { let s = ''; while (n) { const r = (n - 1) % 26; s = String.fromCharCode(65 + r) + s; n = Math.floor((n - 1) / 26); } return s; };
    const ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', pkg = 'http://schemas.openxmlformats.org/package/2006/relationships';
    const names = Object.keys(sheets);
    const files = [];
    files.push(['[Content_Types].xml', `<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${names.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`]);
    files.push(['_rels/.rels', `<Relationships xmlns="${pkg}"><Relationship Id="rId1" Type="${rel}/officeDocument" Target="xl/workbook.xml"/></Relationships>`]);
    files.push(['xl/workbook.xml', `<workbook xmlns="${ns}" xmlns:r="${rel}"><sheets>${names.map((n, i) => `<sheet name="${safe(n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`]);
    files.push(['xl/_rels/workbook.xml.rels', `<Relationships xmlns="${pkg}">${names.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${rel}/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}<Relationship Id="rId${names.length + 1}" Type="${rel}/styles" Target="styles.xml"/></Relationships>`]);
    files.push(['xl/styles.xml', `<styleSheet xmlns="${ns}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0F3D33"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="3"><xf/><xf fontId="1" fillId="2" applyFill="1" applyFont="1"/><xf numFmtId="4" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`]);
    names.forEach((n, si) => {
      const rows = sheets[n];
      const numericCol = rows[0].map(h => /SAR|debit|credit/i.test(String(h)));
      const widths = rows[0].map((h, j) => Math.min(56, Math.max(14, String(h).length + 3, Math.max(0, ...rows.filter(r => j < r.length).map(r => Math.min(53, String(r[j]).length))) + 3)));
      const cols = widths.map((w, j) => `<col min="${j + 1}" max="${j + 1}" width="${w}" customWidth="1"/>`).join('');
      const data = rows.map((row, ri) => {
        const rn = ri + 1;
        return `<row r="${rn}">${row.map((v, ci) => {
          const ref = col(ci + 1) + rn;
          if (rn > 1 && typeof v === 'number' && Number.isFinite(v)) return `<c r="${ref}" s="0"><v>${v}</v></c>`;
          if (rn > 1 && numericCol[ci] && typeof v === 'string' && DEC_RE.test(v)) return `<c r="${ref}" s="2"><v>${v}</v></c>`;
          return `<c r="${ref}" t="inlineStr" s="${rn === 1 ? 1 : 0}"><is><t xml:space="preserve">${safe(v ?? '')}</t></is></c>`;
        }).join('')}</row>`;
      }).join('');
      files.push([`xl/worksheets/sheet${si + 1}.xml`, `<worksheet xmlns="${ns}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${cols}</cols><sheetData>${data}</sheetData></worksheet>`]);
    });
    return zipStore(files);
  }

  const api = {
    ACCOUNTS, RULES, CATEGORIES, accountType, amount, toCents, fmt, draftRule, validate, lineTotals, demoAssist,
    isoDate, cleanEntries, signature, cashCategory, buildReports, monthly, balances, parseCSV, toCSV, parseImport,
    workbook, zipStore, crc32
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LedgerEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
