/*
 * Ledger Desk interface. Shared by the local app (index.html served by agent.py)
 * and the GitHub Pages demo (docs/index.html).
 *
 *   window.LEDGER_MODE = 'local'  -> drafting, validation, reports, import and Excel
 *                                    export go to the Python server (and Ollama).
 *   window.LEDGER_MODE = 'demo'   -> the same calls go to docs/assets/engine.js.
 *                                    No language model is used in the demo.
 *
 * All user text is inserted with textContent (never innerHTML).
 */
(() => {
  'use strict';
  const E = window.LedgerEngine;
  const MODE = window.LEDGER_MODE === 'local' ? 'local' : 'demo';
  const KEY = MODE === 'local' ? 'ledger-desk-v1' : 'ledger-desk-demo-v1'; // local key unchanged from v1
  const QKEY = KEY + '-queue';
  const ACCOUNTS = E.ACCOUNTS;
  const DEMO_LABEL = 'Demo rule matcher (simulated, not AI)';

  // ---------------------------------------------------------------- helpers
  const SVGNS = 'http://www.w3.org/2000/svg';
  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    setAttrs(el, attrs);
    append(el, kids);
    return el;
  }
  function s(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v !== undefined && v !== null && v !== false) el.setAttribute(k, v);
    append(el, kids);
    return el;
  }
  function setAttrs(el, attrs) {
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === undefined || v === null || v === false) continue;
      if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
      else if (k === 'class') el.className = v;
      else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
      else if (k === 'value') el.value = v;
      else if (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden') el[k] = !!v;
      else el.setAttribute(k, v === true ? '' : v);
    }
  }
  function append(el, kids) {
    for (const k of kids.flat(Infinity)) {
      if (k === null || k === undefined || k === false) continue;
      el.append(k instanceof Node ? k : String(k));
    }
  }
  const $ = sel => document.querySelector(sel);

  const ICONS = {
    dashboard: 'M3 13h8V3H3zM13 21h8V11h-8zM3 21h8v-6H3zM13 9h8V3h-8z',
    pen: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    check: 'M20 6 9 17l-5-5',
    inbox: 'M22 12h-6l-2 3h-4l-2-3H2M5.5 5h13l3.5 7v6a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2v-6z',
    upload: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12',
    list: 'M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01',
    book: 'M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5zM4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5',
    ledger: 'M3 3h18v18H3zM3 9h18M9 9v12M15 9v12',
    scale: 'M12 3v18M5 21h14M6 7l-3 7a4 4 0 0 0 6 0zM18 7l-3 7a4 4 0 0 0 6 0zM4 7h16',
    report: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6M8 13h8M8 17h5',
    shield: 'M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10zM9 12l2 2 4-4',
    settings: 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z',
    menu: 'M3 6h18M3 12h18M3 18h18',
    sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
    moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
    alert: 'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0zM12 9v4M12 17h.01',
    info: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 16v-4M12 8h.01',
    x: 'M18 6 6 18M6 6l12 12',
    plus: 'M12 5v14M5 12h14',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6',
    undo: 'M3 7v6h6M3 13a9 9 0 1 0 3-7.7L3 8',
    download: 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3',
    sparkle: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8zM19 17l.8 2.2L22 20l-2.2.8L19 23l-.8-2.2L16 20l2.2-.8z',
    rule: 'M4 6h16M4 12h10M4 18h6M17 15l3 3-3 3',
    copy: 'M20 9h-9a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2v-9a2 2 0 0 0-2-2zM5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1',
    print: 'M6 9V2h12v7M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2M6 14h12v8H6z',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
    chev: 'm9 18 6-6-6-6',
    file: 'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8zM14 2v6h6',
    search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3'
  };
  function icon(name, cls) {
    return s('svg', { viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', class: cls }, s('path', { d: ICONS[name] || ICONS.info }));
  }

  const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const nf0 = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  function num(v) { const n = Number(v); return Number.isFinite(n) ? n : 0; }
  function money(v, paren = true) {
    const n = num(v); const a = nf.format(Math.abs(n));
    if (Math.abs(n) < 0.005) return nf.format(0);
    return n < 0 ? (paren ? '(' + a + ')' : '−' + a) : a;
  }
  function moneyShort(n) {
    const a = Math.abs(n), sgn = n < 0 ? '−' : '';
    if (a >= 1e6) return sgn + (a / 1e6).toFixed(a >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'm';
    if (a >= 1e3) return sgn + (a / 1e3).toFixed(a >= 1e5 ? 0 : 1).replace(/\.0$/, '') + 'k';
    return sgn + nf0.format(a);
  }
  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  function fmtDate(iso) { if (!iso) return ''; const [y, m, d] = iso.split('-'); return `${+d} ${MONTHS[+m - 1]} ${y}`; }
  function fmtMonth(ym) { const [y, m] = ym.split('-'); return `${MONTHS[+m - 1]} \u2019${y.slice(2)}`; }
  function todayISO() { const n = new Date(); return [n.getFullYear(), String(n.getMonth() + 1).padStart(2, '0'), String(n.getDate()).padStart(2, '0')].join('-'); }
  const newId = () => (globalThis.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
  const totalOf = e => e.lines.reduce((t, l) => t + num(l.debit), 0);
  const jeNo = i => 'JE ' + String(i + 1).padStart(3, '0');
  function download(blob, name) {
    const url = URL.createObjectURL(blob); const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
  const csvBlob = rows => new Blob([E.toCSV(rows)], { type: 'text/csv;charset=utf-8' });
  function b64(buf) {
    const u8 = new Uint8Array(buf); let bin = '';
    for (let i = 0; i < u8.length; i += 0x8000) bin += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000));
    return btoa(bin);
  }

  // ---------------------------------------------------------------- backend adapters
  async function post(path, payload) {
    const r = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
    let j; try { j = await r.json(); } catch (e) { throw new Error('The local server returned an unexpected response.'); }
    if (!r.ok) throw new Error(j.error || 'Request failed.');
    return j;
  }
  const localApi = {
    async config() {
      const r = await fetch('/config');
      if (!r.ok) throw new Error('Could not reach the local server.');
      return r.json();
    },
    draft: p => post('/draft', p),
    validate: (lines, amount, date) => post('/validate', { lines, amount: amount || undefined, date }).then(r => r.lines),
    reports: (entries, start, end) => post('/reports', { entries, start, end }),
    async workbook(entries, start, end) {
      const r = await fetch('/workbook', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ entries, start, end }) });
      if (!r.ok) throw new Error((await r.json()).error || 'Export failed.');
      return r.blob();
    },
    importFile: (name, buf) => post('/import', { filename: name, data: b64(buf) }).then(r => r.rows),
    restore: entries => post('/restore', { entries }).then(r => r.entries),
    sample: name => fetch('/samples/' + name).then(r => { if (!r.ok) throw new Error('Sample file not found.'); return r.arrayBuffer(); })
  };
  const demoApi = {
    async config() {
      return { accounts: ACCOUNTS, rules: Object.fromEntries(Object.entries(E.RULES).map(([k, v]) => [k, v[2]])), ai: false, demo: true, model: '' };
    },
    async draft(p) {
      await new Promise(r => setTimeout(r, 180)); // let the UI show its working state
      return p.mode === 'ai' ? E.demoAssist(p.description, p.amount) : E.draftRule(p.kind, p.amount);
    },
    async validate(lines, amount, date) { if (date !== undefined) E.isoDate(date); return E.validate(lines, amount || undefined); },
    async reports(entries, start, end) { return E.buildReports(entries, start, end); },
    async workbook(entries, start, end) {
      const rep = E.buildReports(entries, start, end);
      return new Blob([E.workbook(rep.sheets)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    },
    importFile: (name, buf) => E.parseImport(name, buf),
    async restore(entries) { return E.cleanEntries(entries); },
    sample: name => fetch('samples/' + name).then(r => { if (!r.ok) throw new Error('Sample file not found.'); return r.arrayBuffer(); })
  };
  const api = MODE === 'local' ? localApi : demoApi;

  // ---------------------------------------------------------------- state
  const state = {
    config: null, bootError: '', entries: [], queue: [], report: null, reportError: '', series: null,
    period: { preset: 'all', start: '', end: '' },
    composer: null, composerBusy: false, aiStarted: 0,
    batch: [], batchBusy: false, batchStop: false, batchName: '',
    tx: { q: '', from: '', to: '', status: 'all', open: null, ids: null, limit: 25 },
    gl: { account: '1000' }, stmt: 'Income statement',
    dash: { series: 'both', view: 'monthly', table: false },
    coa: { q: '' }
  };
  function load(key, fallback) { try { const v = JSON.parse(localStorage.getItem(key) || 'null'); return v ?? fallback; } catch (e) { return fallback; } }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(state.entries)); localStorage.setItem(QKEY, JSON.stringify(state.queue)); }
    catch (e) { throw new Error('Could not save to this browser. Download a backup and check browser storage.'); }
  }
  function setEntries(next) { const old = state.entries; state.entries = next; try { persist(); } catch (e) { state.entries = old; throw e; } }
  function setQueue(next) { const old = state.queue; state.queue = next; try { persist(); } catch (e) { state.queue = old; throw e; } }
  function seedDemo() {
    const sample = window.LEDGER_SAMPLE || { entries: [], queue: [] };
    state.entries = JSON.parse(JSON.stringify(sample.entries));
    state.queue = JSON.parse(JSON.stringify(sample.queue));
    persist();
  }
  const company = () => (MODE === 'demo' && window.LEDGER_SAMPLE ? window.LEDGER_SAMPLE.company : 'Ledger Desk workspace');

  function statusOf(e) {
    if (e.reversal_of) return 'Reversal';
    if (e.id && state.entries.some(x => x.reversal_of === e.id)) return 'Reversed';
    return 'Approved';
  }
  const STATUS_CHIP = { Approved: 'ok', Reversed: 'warn', Reversal: 'info', 'Pending review': 'brand', Rejected: 'bad' };
  function chip(text, kind) { return h('span', { class: 'chip ' + (kind || STATUS_CHIP[text] || '') }, text); }
  function sourceKind(src = '') {
    if (/^Sample entry/i.test(src)) return ['Sample', ''];
    if (/Demo rule matcher/i.test(src)) return ['Demo rules', 'warn'];
    if (/Local AI/i.test(src)) return ['Local AI', 'brand'];
    if (/Rules-assisted/i.test(src)) return ['AI + rules check', 'brand'];
    if (/reversal/i.test(src)) return ['Reversal', 'info'];
    if (/import/i.test(src)) return ['Import', ''];
    if (/Manual/i.test(src)) return ['Manual', ''];
    return ['Rules', ''];
  }

  // period
  function periodRange() {
    const p = state.period;
    if (p.preset === 'custom') return [p.start, p.end];
    if (p.preset === 'all') return ['', ''];
    const t = new Date(); const y = t.getFullYear(), m = t.getMonth();
    const iso = d => [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-');
    if (p.preset === 'month') return [iso(new Date(y, m, 1)), iso(new Date(y, m + 1, 0))];
    if (p.preset === 'quarter') return [iso(new Date(y, m - 2, 1)), iso(new Date(y, m + 1, 0))];
    if (p.preset === 'year') return [iso(new Date(y, 0, 1)), iso(new Date(y, 11, 31))];
    return ['', ''];
  }
  function periodLabel() {
    const [a, b] = periodRange();
    const dates = state.entries.map(e => e.date).sort();
    const from = a || dates[0], to = b || dates[dates.length - 1];
    if (!from) return 'No journals recorded yet';
    return `${fmtDate(from)} to ${fmtDate(to)}`;
  }

  async function refresh() {
    const [start, end] = periodRange();
    try {
      state.report = await api.reports(state.entries, start, end);
      state.reportError = '';
    } catch (e) { state.report = null; state.reportError = e.message; }
    try { state.series = E.monthly(state.entries, start, end); } catch (e) { state.series = null; }
  }

  // ---------------------------------------------------------------- dialogs & toasts
  function toast(msg, bad = false) {
    const t = h('div', { class: 'toast' + (bad ? ' bad' : ''), role: 'status' }, icon(bad ? 'alert' : 'check'), msg);
    $('#toasts').append(t); setTimeout(() => t.remove(), bad ? 6000 : 3500);
  }
  function dialog({ title, body, confirm = 'Confirm', cancel = 'Cancel', danger = false, input = null }) {
    return new Promise(resolve => {
      const field = input ? h('textarea', { rows: 3, placeholder: input.placeholder || '', 'aria-label': input.label || title }) : null;
      const d = h('dialog', { 'aria-labelledby': 'dlg-t' },
        h('div', { class: 'd-body' }, h('h2', { id: 'dlg-t' }, title), (Array.isArray(body) ? body : [body]).map(p => (p instanceof Node ? p : h('p', {}, p))), field),
        h('div', { class: 'd-foot' },
          cancel ? h('button', { class: 'btn ghost', onclick: () => close(false) }, cancel) : null,
          h('button', { class: 'btn' + (danger ? ' danger' : ''), onclick: () => close(true) }, confirm)));
      function close(ok) { d.close(); d.remove(); resolve(ok ? (field ? field.value.trim() || true : true) : false); }
      d.addEventListener('cancel', e => { e.preventDefault(); close(false); });
      document.body.append(d); d.showModal(); (field || d.querySelector('.d-foot .btn:last-child')).focus();
    });
  }
  function showModeInfo() {
    const body = MODE === 'demo' ? [
      'This is the browser demo of Ledger Desk. It runs entirely on this page with the sample data of a fictional company. Nothing is sent to a server.',
      'The “Suggest” option drafts journals with fixed keyword rules written in JavaScript. It is a simulation: no language model is involved, and drafts are labelled “Demo rule matcher (simulated, not AI)”.',
      'The local version of Ledger Desk runs a Python server on your computer and sends descriptions to the Qwen3:4b model through Ollama. Its accounting rules, validation and reports are the same ones used here; automated tests compare the two engines line by line.'
    ] : [
      'You are running the local version of Ledger Desk. Drafting, validation, reports, imports and Excel export are handled by the Python server on this computer.',
      state.config && state.config.ai ? `Local AI is available: descriptions are sent to ${state.config.model} through Ollama on 127.0.0.1. No cloud service is used.` : 'Local AI is not available. Start Ollama and download qwen3:4b, then refresh. Rule-based and manual journals still work.',
      'Journals are stored in this browser profile. Download a backup before clearing browser data.'
    ];
    dialog({ title: MODE === 'demo' ? 'About Demo Mode' : 'About local mode', body, confirm: 'Close', cancel: null });
  }

  // ---------------------------------------------------------------- shell
  const ROUTES = [
    ['Overview', [['dashboard', 'Dashboard', 'dashboard']]],
    ['Record', [['journal', 'New journal', 'pen'], ['approvals', 'Approvals', 'inbox'], ['import', 'Batch import', 'upload']]],
    ['Books', [['transactions', 'Transactions', 'list'], ['accounts', 'Chart of accounts', 'book'], ['ledger', 'General ledger', 'ledger'], ['trial', 'Trial balance', 'scale']]],
    ['Reporting', [['statements', 'Financial statements', 'report'], ['controls', 'Review and controls', 'shield']]],
    ['Workspace', [['settings', 'Data and settings', 'settings']]]
  ];
  const TITLES = Object.fromEntries(ROUTES.flatMap(([, r]) => r.map(([k, t]) => [k, t])));
  const route = () => { const r = (location.hash.match(/^#\/([\w-]+)/) || [])[1]; return TITLES[r] ? r : 'dashboard'; };

  function buildShell() {
    const pending = () => state.queue.filter(q => q.status === 'Pending review').length;
    const nav = h('nav', { class: 'nav', 'aria-label': 'Main' }, ROUTES.map(([group, items]) => h('div', { class: 'nav-group' }, h('span', {}, group),
      items.map(([k, t, ic]) => h('a', { href: '#/' + k, 'data-route': k, onclick: () => $('.shell').classList.remove('nav-open') }, icon(ic), t,
        k === 'approvals' ? h('span', { class: 'count', 'data-count': '' }) : null)))));
    const ai = state.config && state.config.ai;
    const modeCard = h('div', { class: 'mode-card' },
      h('strong', {}, h('span', { class: 'dot' + (MODE === 'local' ? (ai ? ' live' : ' off') : '') }),
        MODE === 'demo' ? 'Demo Mode' : ai ? 'Local AI ready' : 'Local rules mode'),
      MODE === 'demo' ? 'Simulated drafting with fixed rules. No AI model runs in this demo.' : ai ? `${state.config.model} via Ollama on this computer.` : 'Ollama or qwen3:4b not found. Rules and manual journals work.',
      h('button', { onclick: showModeInfo }, MODE === 'demo' ? 'How the demo differs' : 'About local mode'));
    const side = h('aside', { class: 'sidebar', id: 'sidebar' },
      h('a', { class: 'brand', href: '#/dashboard' }, brandMark(), h('span', { class: 'brand-name' }, 'Ledger Desk', h('span', { class: 'brand-sub' }, 'Accounting workspace · SAR'))),
      nav, modeCard);
    const themeBtn = h('button', { class: 'icon-btn', id: 'themeBtn', 'aria-label': 'Switch light or dark mode', onclick: toggleTheme }, icon(isDark() ? 'sun' : 'moon'));
    const presets = [['all', 'All time'], ['month', 'This month'], ['quarter', 'Last 3 months'], ['year', 'This year'], ['custom', 'Custom range']];
    const presetSel = h('select', { 'aria-label': 'Reporting period', style: { width: 'auto' }, onchange: e => { state.period.preset = e.target.value; syncPeriod(); if (state.period.preset !== 'custom') refreshAndRender(); } },
      presets.map(([v, t]) => h('option', { value: v, selected: state.period.preset === v }, t)));
    const from = h('input', { type: 'date', 'aria-label': 'From date', value: state.period.start, onchange: e => { state.period.start = e.target.value; refreshAndRender(); } });
    const to = h('input', { type: 'date', 'aria-label': 'To date', value: state.period.end, onchange: e => { state.period.end = e.target.value; refreshAndRender(); } });
    function syncPeriod() { const c = state.period.preset === 'custom'; from.hidden = to.hidden = !c; }
    syncPeriod();
    const top = h('header', { class: 'topbar' },
      h('button', { class: 'icon-btn menu-btn', 'aria-label': 'Open navigation', 'aria-controls': 'sidebar', onclick: () => $('.shell').classList.add('nav-open') }, icon('menu')),
      h('div', {}, h('h1', { id: 'pageTitle' }, ''), h('div', { class: 'crumb', id: 'pageSub' }, '')),
      h('div', { class: 'spacer' }),
      h('div', { class: 'period' }, presetSel, from, to),
      themeBtn);
    const shell = h('div', { class: 'shell' }, side, h('div', { class: 'scrim', onclick: () => $('.shell').classList.remove('nav-open') }),
      h('div', { class: 'main' }, top, h('main', { class: 'content', id: 'content', tabindex: '-1' })));
    document.body.replaceChildren(h('a', { class: 'skip', href: '#content' }, 'Skip to content'), shell, h('div', { class: 'toasts', id: 'toasts', 'aria-live': 'polite' }));
    shell.updateCount = () => { const n = pending(); const c = shell.querySelector('[data-count]'); c.textContent = n; c.hidden = !n; };
  }
  function brandMark() {
    return s('svg', { class: 'brand-mark', viewBox: '0 0 34 34', 'aria-hidden': 'true' },
      s('rect', { x: 1, y: 1, width: 32, height: 32, rx: 8, fill: '#13473A' }),
      s('path', { d: 'M9 10h16M9 15.5h16M9 21h10', stroke: '#E9EFE9', 'stroke-width': 1.8, 'stroke-linecap': 'round' }),
      s('path', { d: 'M21 24.5h4M21 26.5h4', stroke: '#6FD0A8', 'stroke-width': 1.4, 'stroke-linecap': 'round' }));
  }

  // theme
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  function applyTheme(pref) {
    const dark = pref === 'dark' || (pref !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    const b = $('#themeBtn'); if (b) b.replaceChildren(icon(dark ? 'sun' : 'moon'));
  }
  function toggleTheme() { const next = isDark() ? 'light' : 'dark'; try { localStorage.setItem('ledger-desk-theme', JSON.stringify(next)); } catch (e) { /* ignore */ } applyTheme(next); render(); }

  // ---------------------------------------------------------------- render
  const VIEWS = {};
  let rendering = 0;
  function render() {
    const r = route(); const token = ++rendering;
    document.querySelectorAll('.nav a').forEach(a => { if (a.dataset.route === r) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    $('#pageTitle').textContent = TITLES[r];
    $('#pageSub').textContent = ['dashboard', 'ledger', 'trial', 'statements', 'controls'].includes(r) ? periodLabel() : company();
    $('.shell').updateCount();
    let node;
    try { node = VIEWS[r](); } catch (e) { console.error(e); node = notice('bad', 'This page could not be displayed: ' + e.message); }
    if (token !== rendering) return;
    const c = $('#content'); c.replaceChildren(h('div', { class: 'view' }, node));
    document.title = TITLES[r] + ' · Ledger Desk' + (MODE === 'demo' ? ' demo' : '');
  }
  async function refreshAndRender() { await refresh(); render(); }
  function go(r) { if (route() === r) render(); else location.hash = '#/' + r; window.scrollTo({ top: 0 }); }

  function notice(kind, text, extra) {
    return h('div', { class: 'notice ' + kind, role: kind === 'bad' ? 'alert' : null }, icon(kind === 'ok' ? 'check' : kind === 'info' ? 'info' : 'alert'), h('div', { class: 'grow' }, h('p', {}, text), extra));
  }
  function panel(title, sub, actions, ...body) {
    return h('section', { class: 'panel' },
      h('div', { class: 'panel-head' }, h('div', {}, h('h2', {}, title), sub ? h('p', {}, sub) : null), actions ? h('div', { class: 'row' }, actions) : null),
      body);
  }
  function sheet(name) { return state.report ? state.report.sheets[name] : null; }
  function reportGuard() {
    if (state.reportError) return notice('bad', 'Reports could not be calculated: ' + state.reportError);
    if (!state.report) return notice('info', 'Calculating…');
    return null;
  }
  function table(head, rows, opts = {}) {
    const numeric = opts.numeric || [];
    return h('div', { class: 'table-wrap' }, h('table', { class: 't' + (opts.cls ? ' ' + opts.cls : '') },
      h('thead', {}, h('tr', {}, head.map((c, j) => h('th', { class: numeric.includes(j) ? 'num' : null, scope: 'col' }, c)))),
      h('tbody', {}, rows)));
  }

  // ---------------------------------------------------------------- dashboard
  VIEWS.dashboard = () => {
    const g = reportGuard(); if (g) return g;
    const r = state.report, sm = r.summary;
    const inc = sheet('Income statement');
    const tot = k => { const row = inc.find(x => x[0] === 'Total' && x[1] === k); return row ? num(row[2]) : 0; };
    const revenue = tot('Revenue'), expenses = tot('Expenses');
    const bsDiff = num((sheet('Balance sheet').find(x => x[0] === 'Check') || [0, 0, 0])[2]);
    const tbOk = Math.abs(num(sm.debit) - num(sm.credit)) < 0.005;
    const fig = (lab, val, sub, sw) => h('div', { class: 'figure' }, h('div', { class: 'lab' }, sw ? h('span', { class: 'swatch', style: { background: sw } }) : null, lab),
      h('div', { class: 'val' }, h('span', { class: 'cur' }, 'SAR'), money(val)), sub ? h('div', { class: 'sub' }, sub) : null);
    const margin = revenue ? (100 * num(sm.profit) / revenue).toFixed(1) + '% net margin' : 'No revenue in period';
    const kpis = h('section', { class: 'panel', 'aria-label': 'Key figures' },
      h('div', { class: 'figures' },
        fig('Revenue', revenue, sm.journal_count + ' approved journals', 'var(--series-rev)'),
        fig('Expenses', expenses, null, 'var(--series-exp)'),
        fig('Net income', sm.profit, margin),
        fig('Cash and bank', sm.cash, 'Closing balance')),
      h('div', { class: 'figures minor' },
        fig('Total assets', sm.assets), fig('Liabilities', sm.liabilities), fig('Equity', sm.equity),
        h('div', { class: 'figure' }, h('div', { class: 'lab' }, 'Books check'),
          h('div', { class: 'row', style: { marginTop: '7px' } },
            chip(tbOk ? 'Trial balance balanced' : 'Trial balance out', tbOk ? 'ok' : 'bad'),
            chip(Math.abs(bsDiff) < 0.005 ? 'A = L + E' : 'Balance sheet off', Math.abs(bsDiff) < 0.005 ? 'ok' : 'bad')))));

    const pending = state.queue.filter(q => q.status === 'Pending review');
    const unbalanced = pending.filter(q => !E.lineTotals(q.lines).balanced);
    const demoBanner = MODE === 'demo' && !load('ledger-desk-demo-banner', false) ? h('div', { class: 'notice info' }, icon('info'),
      h('div', { class: 'grow' }, h('p', {}, h('strong', {}, 'You are viewing the browser demo. '), 'It uses the sample books of a fictional company and drafts journals with fixed keyword rules, not a language model. Everything you do stays in this browser.')),
      h('button', { class: 'close', 'aria-label': 'Dismiss', onclick: e => { localStorage.setItem('ledger-desk-demo-banner', 'true'); e.currentTarget.closest('.notice').remove(); } }, icon('x'))) : null;

    // charts
    const months = state.series ? state.series.months : [];
    const seriesSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Series' }, [['both', 'Both'], ['rev', 'Revenue'], ['exp', 'Expenses']].map(([k, t]) =>
      h('button', { 'aria-pressed': String(state.dash.series === k), onclick: () => { state.dash.series = k; render(); } }, t)));
    const viewSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'View' }, [['monthly', 'Monthly'], ['cumulative', 'Cumulative']].map(([k, t]) =>
      h('button', { 'aria-pressed': String(state.dash.view === k), onclick: () => { state.dash.view = k; render(); } }, t)));
    const tableBtn = h('button', { class: 'btn quiet sm', 'aria-pressed': String(state.dash.table), onclick: () => { state.dash.table = !state.dash.table; render(); } }, state.dash.table ? 'Hide table' : 'Show as table');
    let data = months;
    if (state.dash.view === 'cumulative') { let a = 0, b = 0; data = months.map(m => ({ ...m, revenue: (a += m.revenue), expenses: (b += m.expenses), net: a - b })); }
    const legend = h('div', { class: 'legend' },
      state.dash.series !== 'exp' ? h('span', {}, h('span', { class: 'swatch', style: { background: 'var(--series-rev)' } }), 'Revenue') : null,
      state.dash.series !== 'rev' ? h('span', {}, h('span', { class: 'swatch', style: { background: 'var(--series-exp)' } }), 'Expenses') : null);
    const perfTable = state.dash.table ? table(['Month', 'Revenue', 'Expenses', 'Net income'], data.map(m => h('tr', {}, h('td', {}, fmtMonth(m.month)), h('td', { class: 'num' }, money(m.revenue)), h('td', { class: 'num' }, money(m.expenses)), h('td', { class: 'num' }, money(m.net)))), { numeric: [1, 2, 3] }) : null;
    const perf = panel('Revenue and expenses', state.dash.view === 'cumulative' ? 'Running totals through the period' : 'By month, approved journals only', [seriesSeg, viewSeg],
      months.length ? h('div', { class: 'chart-box' }, h('div', { class: 'row', style: { justifyContent: 'space-between', margin: '6px 0 4px' } }, legend, tableBtn), barChart(data, state.dash.series), perfTable)
        : h('div', { class: 'empty' }, h('strong', {}, 'No activity in this period'), 'Change the period or record a journal.'));
    const cash = panel('Cash and bank balance', 'Month-end, accounts 1000 and 1010', null,
      months.length ? h('div', { class: 'chart-box' }, lineChart(months)) : h('div', { class: 'empty' }, 'No cash movements in this period.'));
    const exps = state.series ? state.series.expenses : [];
    const top = exps.slice(0, 6); const rest = exps.slice(6).reduce((t, x) => t + x.amount, 0);
    if (rest) top.push({ name: 'Other expenses', amount: rest });
    const maxE = Math.max(1, ...top.map(x => x.amount));
    const breakdown = panel('Where expenses went', 'Share of total expenses in the period', null,
      top.length ? h('div', { class: 'hbar' }, top.map(x => [h('span', {}, x.name), h('div', { class: 'track', title: x.name + ': SAR ' + money(x.amount) }, h('div', { class: 'fill', style: { width: Math.max(1, 100 * x.amount / maxE) + '%' } })),
        h('span', { class: 'amt' }, money(x.amount), ' ', h('span', { class: 'muted small' }, (100 * x.amount / (expenses || 1)).toFixed(0) + '%'))]))
        : h('div', { class: 'empty' }, 'No expenses in this period.'));

    // recent + alerts
    const recent = state.entries.map((e, i) => [e, i]).sort((a, b) => (a[0].date < b[0].date ? 1 : a[0].date > b[0].date ? -1 : b[1] - a[1])).slice(0, 6);
    const recentPanel = panel('Recent transactions', null, h('a', { class: 'btn quiet sm', href: '#/transactions' }, 'View all'),
      recent.length ? table(['Journal', 'Description', 'Amount', 'Status'], recent.map(([e, i]) => h('tr', { class: 'click', tabindex: 0, onclick: () => openTx(i), onkeydown: ev => ev.key === 'Enter' && openTx(i) },
        h('td', { class: 'code' }, jeNo(i), h('small', { style: { display: 'block' } }, fmtDate(e.date))),
        h('td', { class: 'desc' }, e.description, h('small', {}, e.lines.map(l => ACCOUNTS[l.account]).join(' · '))),
        h('td', { class: 'num' }, money(totalOf(e))), h('td', {}, chip(statusOf(e))))), { numeric: [2] })
        : h('div', { class: 'empty' }, h('strong', {}, 'No journals yet'), h('a', { href: '#/journal' }, 'Record the first journal')));
    const items = [];
    if (pending.length) items.push(['inbox', 'info', `${pending.length} journal${pending.length > 1 ? 's' : ''} waiting for approval`, unbalanced.length ? `${unbalanced.length} of them do not balance and cannot be approved yet.` : 'All pending drafts balance.', '#/approvals']);
    r.alerts.forEach(a => items.push([/duplicate/i.test(a) ? 'copy' : 'alert', /unusual/i.test(a) ? 'bad' : 'warn', a, null, '#/controls']));
    const alertPanel = panel('Needs attention', null, h('a', { class: 'btn quiet sm', href: '#/controls' }, 'Open controls'),
      items.length ? h('ul', { class: 'list' }, items.map(([ic, k, t, sub, href]) => h('li', {}, h('span', { class: 'ico ' + k }, icon(ic)), h('div', { class: 'body' }, h('a', { href, style: { color: 'inherit', textDecoration: 'none' } }, t), sub ? h('small', {}, sub) : null))))
        : h('ul', { class: 'list' }, h('li', {}, h('span', { class: 'ico ok' }, icon('check')), h('div', { class: 'body' }, 'Nothing flagged', h('small', {}, 'Automated checks found no exceptions. That does not prove the entries are correct.')))));

    return h('div', { class: 'stack' }, demoBanner, kpis, h('div', { class: 'cols-2' }, h('div', { class: 'stack' }, perf, recentPanel), h('div', { class: 'stack' }, cash, alertPanel, breakdown)));
  };

  function niceScale(min, max, count = 5) {
    if (min === max) { max = max + 1; }
    const span = max - min, step0 = span / count, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(m => m * mag).find(s => span / s <= count) || 10 * mag;
    const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
    const ticks = []; for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Math.round(v * 100) / 100);
    return { lo, hi, ticks };
  }
  function tooltipFor(box) { let t = box.querySelector('.tooltip'); if (!t) { t = h('div', { class: 'tooltip', role: 'presentation' }); box.append(t); } return t; }
  function placeTip(box, tip, x, y) {
    const bw = box.clientWidth; const tw = tip.offsetWidth || 160;
    tip.style.left = Math.min(Math.max(4, x - tw / 2), bw - tw - 4) + 'px'; tip.style.top = Math.max(0, y - tip.offsetHeight - 12) + 'px';
  }

  function barChart(data, which) {
    const W = 720, H = 270, L = 54, R = 8, T = 12, B = 30;
    const keys = which === 'both' ? ['revenue', 'expenses'] : which === 'rev' ? ['revenue'] : ['expenses'];
    const color = { revenue: 'var(--series-rev)', expenses: 'var(--series-exp)' };
    const vals = data.flatMap(d => keys.map(k => d[k]));
    const sc = niceScale(Math.min(0, ...vals), Math.max(0, ...vals));
    const y = v => T + (H - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo));
    const band = (W - L - R) / Math.max(1, data.length);
    const bw = Math.min(30, (band * 0.62) / keys.length);
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Bar chart of ' + keys.join(' and ') + ' by month' });
    sc.ticks.forEach(t => { svg.append(s('line', { class: t === 0 ? 'zero' : 'gridline', x1: L, x2: W - R, y1: y(t), y2: y(t) }), s('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, moneyShort(t))); });
    data.forEach((d, i) => {
      const cx = L + band * i + band / 2;
      keys.forEach((k, j) => {
        const v = d[k]; const x = cx - (bw * keys.length + 2 * (keys.length - 1)) / 2 + j * (bw + 2);
        const y0 = y(0), y1 = y(v), top = Math.min(y0, y1), hgt = Math.max(0.5, Math.abs(y1 - y0)), r = Math.min(4, hgt, bw / 2);
        const dpath = v >= 0
          ? `M${x},${y0} V${top + r} Q${x},${top} ${x + r},${top} H${x + bw - r} Q${x + bw},${top} ${x + bw},${top + r} V${y0} Z`
          : `M${x},${y0} V${top + hgt - r} Q${x},${top + hgt} ${x + r},${top + hgt} H${x + bw - r} Q${x + bw},${top + hgt} ${x + bw},${top + hgt - r} V${y0} Z`;
        svg.append(s('path', { d: dpath, fill: color[k] }));
      });
      const step = Math.ceil(data.length / 12);
      if (i % step === 0) svg.append(s('text', { x: cx, y: H - 8, 'text-anchor': 'middle' }, fmtMonth(d.month)));
      const hit = s('rect', { x: L + band * i, y: T, width: band, height: H - T - B, fill: 'transparent', tabindex: 0, 'aria-label': `${fmtMonth(d.month)}: revenue ${money(d.revenue)}, expenses ${money(d.expenses)}` });
      const show = () => {
        const box = svg.parentNode; const tip = tooltipFor(box);
        tip.replaceChildren(h('b', {}, fmtMonth(d.month)), keys.map(k => h('div', { class: 'r' }, h('span', {}, h('span', { class: 'swatch', style: { background: color[k] } }), k === 'revenue' ? 'Revenue' : 'Expenses'), money(d[k]))),
          which === 'both' ? h('div', { class: 'r', style: { borderTop: '1px solid var(--line)', marginTop: '4px', paddingTop: '4px' } }, h('span', {}, 'Net income'), h('strong', {}, money(d.net))) : null);
        tip.classList.add('show');
        const rect = svg.getBoundingClientRect(), ratio = rect.width / W;
        placeTip(box, tip, (cx * ratio) + 18, y(Math.max(...keys.map(k => d[k]), 0)) * ratio + 8);
        hit.setAttribute('fill', 'color-mix(in srgb, var(--ink) 5%, transparent)');
      };
      const hide = () => { const t = svg.parentNode && svg.parentNode.querySelector('.tooltip'); if (t) t.classList.remove('show'); hit.setAttribute('fill', 'transparent'); };
      hit.addEventListener('mouseenter', show); hit.addEventListener('focus', show); hit.addEventListener('mouseleave', hide); hit.addEventListener('blur', hide);
      svg.append(hit);
    });
    return svg;
  }

  function lineChart(months) {
    const W = 420, H = 200, L = 46, R = 12, T = 14, B = 28;
    const vals = months.map(m => m.cash);
    const sc = niceScale(Math.min(0, ...vals), Math.max(...vals, 1), 4);
    const x = i => L + (months.length === 1 ? (W - L - R) / 2 : (W - L - R) * i / (months.length - 1));
    const y = v => T + (H - T - B) * (1 - (v - sc.lo) / (sc.hi - sc.lo));
    const svg = s('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Line chart of month-end cash and bank balance' });
    sc.ticks.forEach(t => svg.append(s('line', { class: t === 0 ? 'zero' : 'gridline', x1: L, x2: W - R, y1: y(t), y2: y(t) }), s('text', { x: L - 8, y: y(t) + 4, 'text-anchor': 'end' }, moneyShort(t))));
    const d = months.map((m, i) => (i ? 'L' : 'M') + x(i) + ',' + y(m.cash)).join(' ');
    svg.append(s('path', { d: d + ` L${x(months.length - 1)},${y(sc.lo)} L${x(0)},${y(sc.lo)} Z`, fill: 'var(--series-rev)', opacity: 0.08 }));
    svg.append(s('path', { d, fill: 'none', stroke: 'var(--series-rev)', 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
    const step = Math.ceil(months.length / 7);
    months.forEach((m, i) => { if (i % step === 0 || i === months.length - 1) svg.append(s('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, fmtMonth(m.month))); });
    const last = months[months.length - 1];
    svg.append(s('circle', { cx: x(months.length - 1), cy: y(last.cash), r: 4, fill: 'var(--series-rev)', stroke: 'var(--surface)', 'stroke-width': 2 }));
    const cross = s('line', { x1: 0, x2: 0, y1: T, y2: H - B, stroke: 'var(--line-strong)', 'stroke-dasharray': '3 3', opacity: 0 });
    const dot = s('circle', { r: 5, fill: 'var(--series-rev)', stroke: 'var(--surface)', 'stroke-width': 2, opacity: 0 });
    svg.append(cross, dot);
    const hit = s('rect', { x: L, y: T, width: W - L - R, height: H - T - B, fill: 'transparent' });
    hit.addEventListener('mousemove', ev => {
      const rect = svg.getBoundingClientRect(); const px = (ev.clientX - rect.left) * W / rect.width;
      let i = Math.round((px - L) / ((W - L - R) / Math.max(1, months.length - 1))); i = Math.max(0, Math.min(months.length - 1, i));
      const m = months[i]; cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('opacity', 1);
      dot.setAttribute('cx', x(i)); dot.setAttribute('cy', y(m.cash)); dot.setAttribute('opacity', 1);
      const box = svg.parentNode, tip = tooltipFor(box);
      tip.replaceChildren(h('b', {}, fmtMonth(m.month) + ' month-end'), h('div', { class: 'r' }, h('span', {}, 'Cash and bank'), money(m.cash)));
      tip.classList.add('show'); const ratio = rect.width / W; placeTip(box, tip, x(i) * ratio + 18, y(m.cash) * ratio + 8);
    });
    hit.addEventListener('mouseleave', () => { cross.setAttribute('opacity', 0); dot.setAttribute('opacity', 0); const t = svg.parentNode.querySelector('.tooltip'); if (t) t.classList.remove('show'); });
    svg.append(hit);
    const wrap = h('div', {}, h('div', { class: 'row', style: { justifyContent: 'space-between', margin: '6px 0' } }, h('span', { class: 'muted small' }, 'Latest month-end'), h('strong', {}, 'SAR ' + money(last.cash))), svg);
    return wrap;
  }

  // ---------------------------------------------------------------- journal composer
  function accountSelect(value, onchange, label) {
    const groups = {};
    Object.keys(ACCOUNTS).sort().forEach(k => { const t = E.accountType(k); (groups[t] = groups[t] || []).push(k); });
    return h('select', { 'aria-label': label, onchange: e => onchange(e.target.value) },
      Object.entries(groups).map(([t, codes]) => h('optgroup', { label: t }, codes.map(k => h('option', { value: k, selected: k === value }, k + '  ' + ACCOUNTS[k])))));
  }
  const CF_OPTIONS = [['', 'Automatic (review if flagged)'], ['Operating', 'Operating'], ['Investing', 'Investing'], ['Financing', 'Financing'], ['Unclassified', 'Unclassified']];
  function cfSelect(value, onchange, label = 'Cash flow category') {
    return h('select', { 'aria-label': label, onchange: e => onchange(e.target.value) }, CF_OPTIONS.map(([v, t]) => h('option', { value: v, selected: (value || '') === v }, t)));
  }
  const input = { date: todayISO(), description: '', amount: '', kind: 'credit_inventory', reference: '', tab: 'assist' };

  function startComposer(d) {
    state.composer = Object.assign({ date: input.date, description: '', reference: '', cashflow: '', lines: [], amount: '', source: 'Manual journal', note: '', reversal_of: '', origin: 'Journal entry' }, d);
    state.composer.lines = state.composer.lines.map(l => ({ account: l.account, debit: l.debit === '0' ? '' : l.debit, credit: l.credit === '0' ? '' : l.credit }));
  }
  const cleanLines = lines => lines.map(l => ({ account: l.account, debit: String(l.debit || '').trim() || '0', credit: String(l.credit || '').trim() || '0' }));

  VIEWS.journal = () => {
    const ai = state.config && state.config.ai;
    const busy = state.composerBusy;
    const setIn = k => e => { input[k] = e.target.value; };
    const tabs = [['assist', MODE === 'demo' ? 'Suggest (demo rules)' : 'Draft with AI', 'sparkle'], ['rule', 'Transaction type', 'rule'], ['manual', 'Manual journal', 'pen']];
    const tabBar = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Drafting method' }, tabs.map(([k, t]) => h('button', { role: 'tab', 'aria-selected': String(input.tab === k), onclick: () => { input.tab = k; render(); } }, t)));
    const explain = {
      assist: MODE === 'demo'
        ? notice('warn', 'Demo Mode: suggestions come from fixed keyword rules in this page, not from an AI model. The local app sends the description to Qwen3:4b through Ollama.')
        : ai ? notice('info', `The description is sent to ${state.config.model} running in Ollama on this computer. Drafts are checked for balance and, for simple cases, against an independent rule before you see them.`)
          : notice('warn', 'Local AI is not available. Start Ollama, run “ollama pull qwen3:4b”, then refresh this page. You can still use a transaction type or a manual journal.'),
      rule: notice('info', 'Pick a standard transaction and the matching two-line entry is drafted from the built-in rules.'),
      manual: notice('info', 'Start from a blank two-line journal and enter every account and amount yourself.')
    }[input.tab];
    const form = h('div', {},
      h('div', { class: 'grid-fields' },
        h('div', { class: 'field' }, h('label', { class: 'f', for: 'in-date' }, 'Date'), h('input', { id: 'in-date', type: 'date', value: input.date, oninput: setIn('date') })),
        input.tab !== 'manual' ? h('div', { class: 'field' }, h('label', { class: 'f', for: 'in-amt' }, 'Amount (SAR)'), h('input', { id: 'in-amt', type: 'number', min: '0.01', step: '0.01', placeholder: '0.00', value: input.amount, oninput: setIn('amount') })) : h('div')),
      input.tab === 'rule' ? h('div', { class: 'field' }, h('label', { class: 'f', for: 'in-kind' }, 'Transaction type'),
        h('select', { id: 'in-kind', onchange: setIn('kind') }, Object.entries(state.config.rules).map(([k, v]) => h('option', { value: k, selected: k === input.kind }, v)))) : null,
      h('div', { class: 'field' }, h('label', { class: 'f', for: 'in-desc' }, 'Description'),
        h('textarea', { id: 'in-desc', rows: 3, maxlength: 1000, placeholder: input.tab === 'assist' ? 'e.g. Bought a delivery van for SAR 90,000, paid 30,000 in cash and the rest on credit' : 'What happened, in plain words', oninput: setIn('description') }, input.description)),
      h('div', { class: 'field' }, h('label', { class: 'f', for: 'in-ref' }, 'Reference (optional)'), h('input', { id: 'in-ref', type: 'text', maxlength: 100, placeholder: 'Invoice or receipt number', value: input.reference, oninput: setIn('reference') })),
      h('div', { class: 'row' },
        input.tab === 'assist' ? h('button', { class: 'btn', disabled: busy || (MODE === 'local' && !ai), onclick: () => draftFromInput('ai') }, icon('sparkle'), busy ? 'Drafting…' : MODE === 'demo' ? 'Suggest journal' : 'Draft with AI') : null,
        input.tab === 'rule' ? h('button', { class: 'btn', disabled: busy, onclick: () => draftFromInput('rules') }, icon('rule'), 'Draft journal') : null,
        input.tab === 'manual' ? h('button', { class: 'btn', disabled: busy, onclick: manualFromInput }, icon('pen'), 'Start manual journal') : null,
        h('button', { class: 'btn ghost', disabled: busy, onclick: tryExample }, 'Try an example')),
      busy && MODE === 'local' && input.tab === 'assist' ? h('p', { class: 'muted small', id: 'aiTimer' }, 'The local model is working. This can take a minute or two on a laptop.') : null);
    const left = panel('Describe the transaction', null, null, h('div', { class: 'panel-pad stack' }, tabBar, explain, form));
    return h('div', { class: 'cols-even' }, left, composerPanel());
  };

  async function draftFromInput(mode) {
    if (state.composerBusy) return;
    try {
      if (!input.date) throw new Error('Enter a date.');
      if (mode === 'ai' && !input.description.trim()) throw new Error('Describe the transaction first.');
      state.composerBusy = true; render();
      const r = await api.draft({ mode, kind: input.kind, amount: input.amount, description: input.description });
      startComposer({ ...r, amount: input.amount, date: input.date, description: input.description.trim() || state.config.rules[input.kind], reference: input.reference.trim() });
      toast('Draft ready. Review it before submitting.');
    } catch (e) { toast(e.message, true); }
    finally { state.composerBusy = false; render(); }
  }
  function manualFromInput() {
    if (!input.date || !input.description.trim()) { toast('Enter a date and description for a manual journal.', true); return; }
    startComposer({ date: input.date, description: input.description.trim(), reference: input.reference.trim(), lines: [{ account: '1000', debit: '', credit: '' }, { account: '3000', debit: '', credit: '' }], note: 'Enter every line. Debits must equal credits.', source: 'Manual journal' });
    render();
  }
  function tryExample() {
    const ex = input.tab === 'assist'
      ? { description: 'Purchased equipment for SAR 50,000, paid 20,000 in cash and the rest on credit', amount: '50000' }
      : input.tab === 'rule' ? { kind: 'credit_sale', description: 'Invoice to Al Noor Trading for office furniture', amount: '12750' }
        : { description: 'Paid December rent and internet bill together' };
    Object.assign(input, ex, { reference: input.tab === 'manual' ? 'MIX-12' : 'EX-001' });
    if (input.tab === 'manual') {
      startComposer({ date: input.date, description: ex.description, reference: 'MIX-12', source: 'Manual journal', note: 'Compound entry with two expenses paid from cash.',
        lines: [{ account: '5100', debit: '6000', credit: '' }, { account: '5300', debit: '450', credit: '' }, { account: '1000', debit: '', credit: '6450' }] });
      render();
    } else draftFromInput(input.tab === 'assist' ? 'ai' : 'rules');
  }

  function composerPanel() {
    const c = state.composer;
    if (!c) return panel('Journal review', null, null, h('div', { class: 'empty' }, h('strong', {}, 'No draft open'),
      'Draft a journal on the left, or open one from Approvals, Batch import or Transactions.'));
    const totals = E.lineTotals(cleanLines(c.lines));
    const balanceBar = () => {
      const t = E.lineTotals(cleanLines(c.lines));
      const amountMismatch = c.amount && t.balanced && num(t.debit) !== num(c.amount);
      const ok = t.balanced && !amountMismatch;
      return h('div', { class: 'balance-bar ' + (ok ? 'ok' : 'bad'), role: 'status', id: 'balanceBar' }, icon(ok ? 'check' : 'alert'),
        h('span', {}, t.invalid ? 'Check the amounts' : ok ? 'Balanced' : amountMismatch ? 'Total differs from the entered amount' : 'Not balanced'),
        h('span', { class: 'grow' }, t.invalid ? 'Use positive numbers with up to two decimals.' : amountMismatch ? `Journal total ${money(t.debit)} vs entered ${money(c.amount)}` : t.balanced ? `Debits and credits both SAR ${money(t.debit)}` : `Out by SAR ${money(Math.abs(num(t.difference)))}`));
    };
    const foot = () => h('tr', {}, h('td', {}, 'Total'), h('td', { class: 'num' }, money(totals2().debit)), h('td', { class: 'num' }, money(totals2().credit)), h('td'));
    const totals2 = () => E.lineTotals(cleanLines(c.lines));
    const tfoot = h('tfoot', {}, foot());
    const update = () => { $('#balanceBar').replaceWith(balanceBar()); tfoot.replaceChildren(foot()); };
    const rows = c.lines.map((l, i) => h('tr', {},
      h('td', {}, accountSelect(l.account, v => { l.account = v; }, 'Account, line ' + (i + 1))),
      ['debit', 'credit'].map(k => h('td', {}, h('input', { type: 'number', min: '0', step: '0.01', value: l[k], placeholder: '0.00', 'aria-label': (k === 'debit' ? 'Debit' : 'Credit') + ', line ' + (i + 1),
        oninput: e => { l[k] = e.target.value; update(); } }))),
      h('td', {}, h('button', { class: 'rm', 'aria-label': 'Remove line ' + (i + 1), disabled: c.lines.length <= 1, onclick: () => { c.lines.splice(i, 1); render(); } }, icon('trash')))));
    const [srcLabel, srcKind] = sourceKind(c.source);
    const prov = h('div', { class: 'provenance' }, icon(/AI/.test(srcLabel) ? 'sparkle' : 'info'),
      h('div', {}, h('div', { class: 'row', style: { gap: '8px' } }, chip(srcLabel, srcKind), h('span', { class: 'muted' }, c.source)), c.note ? h('div', { style: { marginTop: '4px' } }, c.note) : null,
        c.reversal_of ? h('div', { style: { marginTop: '4px' } }, 'This reverses an approved journal. The original stays in the books.') : null));
    const valid = totals.balanced && !(c.amount && num(totals.debit) !== num(c.amount));
    return panel('Journal review', c.queueId ? 'Editing a draft from the approval queue' : c.batchIndex !== undefined ? 'Imported row ' + (state.batch[c.batchIndex] || {}).row : 'Check every line before it goes for approval', null,
      h('div', { class: 'panel-pad stack' }, prov,
        h('div', { class: 'grid-fields' },
          h('div', { class: 'field' }, h('label', { class: 'f', for: 'c-date' }, 'Journal date'), h('input', { id: 'c-date', type: 'date', value: c.date, oninput: e => { c.date = e.target.value; } })),
          h('div', { class: 'field' }, h('label', { class: 'f', for: 'c-ref' }, 'Reference'), h('input', { id: 'c-ref', type: 'text', maxlength: 100, value: c.reference || '', oninput: e => { c.reference = e.target.value; } }))),
        h('div', { class: 'field', style: { marginBottom: 0 } }, h('label', { class: 'f', for: 'c-desc' }, 'Description'), h('textarea', { id: 'c-desc', rows: 2, maxlength: 1000, oninput: e => { c.description = e.target.value; } }, c.description)),
        h('div', { class: 'table-wrap' }, h('table', { class: 't editor' }, h('thead', {}, h('tr', {}, h('th', {}, 'Account'), h('th', { class: 'num' }, 'Debit'), h('th', { class: 'num' }, 'Credit'), h('th', {}, h('span', { class: 'sr-only' }, 'Remove')))), h('tbody', {}, rows), tfoot)),
        h('div', { class: 'row' }, h('button', { class: 'btn ghost sm', disabled: c.lines.length >= 20, onclick: () => { c.lines.push({ account: '1000', debit: '', credit: '' }); render(); } }, icon('plus'), 'Add line'),
          c.amount ? h('span', { class: 'muted small' }, 'Entered amount: SAR ' + money(c.amount) + '. The journal total must match it.') : null),
        balanceBar(),
        h('div', { class: 'field', style: { marginBottom: 0 } }, h('label', { class: 'f' }, 'Cash flow category'), cfSelect(c.cashflow, v => { c.cashflow = v; })),
        h('div', { class: 'row', style: { paddingTop: '4px' } },
          h('button', { class: 'btn', disabled: state.composerBusy, onclick: submitComposer, title: valid ? null : 'The journal must balance first' }, icon('send'), c.queueId ? 'Resubmit for approval' : 'Submit for approval'),
          h('button', { class: 'btn ghost', disabled: state.composerBusy, onclick: () => approveDraft(c).then(ok => { if (ok) { state.composer = null; render(); } }) }, icon('check'), 'Approve and post'),
          h('div', { class: 'grow' }),
          h('button', { class: 'btn quiet', onclick: async () => { if (await dialog({ title: 'Discard this draft?', body: 'Nothing has been posted. The draft will be removed.', confirm: 'Discard', danger: true })) { state.composer = null; render(); } } }, 'Discard')),
        h('p', { class: 'muted small', style: { margin: 0 } }, 'Submitting sends the draft to the approval queue. Approving posts it to the books straight away. Approved journals are stored in this browser only.')));
  }

  function baseChecks(d) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.date || '')) throw new Error('Enter a valid journal date.');
    if (!String(d.description || '').trim()) throw new Error('A description is required.');
  }
  async function submitComposer() {
    const c = state.composer; if (!c || state.composerBusy) return;
    try {
      baseChecks(c);
      state.composerBusy = true;
      const lines = await api.validate(cleanLines(c.lines), c.amount, c.date);
      const item = { id: c.queueId || newId(), date: c.date, description: c.description.trim(), reference: (c.reference || '').trim(), cashflow: c.cashflow || '', amount: c.amount || '',
        status: 'Pending review', source: c.source, note: c.note || '', lines, submitted: new Date().toISOString().slice(0, 19), origin: c.origin || 'Journal entry', reversal_of: c.reversal_of || '' };
      const others = state.queue.filter(q => q.id !== item.id);
      setQueue([...others, item]);
      if (c.batchIndex !== undefined && state.batch[c.batchIndex]) state.batch[c.batchIndex].state = 'Sent to approvals';
      state.composer = null;
      toast('Sent to the approval queue.');
    } catch (e) { toast(e.message, true); }
    finally { state.composerBusy = false; render(); }
  }

  /** Posts a draft to the books after validation. Returns true when posted. */
  async function approveDraft(d, queueId) {
    if (state.composerBusy) return false;
    state.composerBusy = true;
    try {
      baseChecks(d);
      if (d.reversal_of && state.entries.some(x => x.reversal_of === d.reversal_of)) throw new Error('That journal has already been reversed.');
      const lines = await api.validate(cleanLines(d.lines), d.amount, d.date);
      const entry = { date: d.date, description: d.description.trim(), lines, source: d.source || 'Manual journal', reference: (d.reference || '').trim(), cashflow: d.cashflow || '', id: newId(), reversal_of: d.reversal_of || '' };
      if (state.entries.length >= 5000) throw new Error('This workspace holds at most 5,000 journals.');
      const sig = E.signature(entry);
      const dup = state.entries.findIndex(x => E.signature(x) === sig);
      const refDup = entry.reference && !entry.reversal_of ? state.entries.findIndex(x => x.reference === entry.reference) : -1;
      if (dup >= 0 || refDup >= 0) {
        const which = dup >= 0 ? `${jeNo(dup)} has the same date, accounts and amounts.` : `${jeNo(refDup)} already uses reference “${entry.reference}”.`;
        const ok = await dialog({ title: 'Possible duplicate', body: [which, 'Check the supporting document before posting. Post it anyway?'], confirm: 'Post anyway' });
        if (!ok) return false;
      }
      setEntries([...state.entries, entry]);
      const qid = queueId || d.queueId;
      if (qid) setQueue(state.queue.filter(q => q.id !== qid));
      if (d.batchIndex !== undefined && state.batch[d.batchIndex]) state.batch[d.batchIndex].state = 'Approved';
      toast(`${jeNo(state.entries.length - 1)} approved and posted.`);
      await refresh();
      return true;
    } catch (e) { toast(e.message, true); return false; }
    finally { state.composerBusy = false; render(); }
  }

  // ---------------------------------------------------------------- approvals
  VIEWS.approvals = () => {
    const pending = state.queue.filter(q => q.status === 'Pending review');
    const rejected = state.queue.filter(q => q.status === 'Rejected');
    const intro = h('div', { class: 'notice info' }, icon('shield'), h('p', {}, 'Nothing reaches the ledger until it is approved here or in the journal screen. Each draft is validated again at approval. In a multi-user system the approver would be a different person from the preparer; in this single-browser app one person plays both roles.'));
    const card = q => {
      const t = E.lineTotals(q.lines);
      const [srcLabel, srcKind] = sourceKind(q.source);
      return h('article', { class: 'review-card' },
        h('header', {}, h('div', { class: 'grow' }, h('h3', {}, q.description), h('div', { class: 'meta' }, fmtDate(q.date), q.reference ? ' · Ref ' + q.reference : '', ' · Submitted ', fmtDate(q.submitted.slice(0, 10)), ' from ', q.origin)),
          h('div', { class: 'row' }, chip(srcLabel, srcKind), t.balanced ? chip('Balanced', 'ok') : chip('Not balanced', 'bad'), q.status === 'Rejected' ? chip('Rejected') : null)),
        table(['Account', 'Debit', 'Credit'], [
          ...q.lines.map(l => h('tr', {}, h('td', {}, h('span', { class: 'code' }, l.account + '  '), ACCOUNTS[l.account] || 'Unknown account'), h('td', { class: 'num' }, num(l.debit) ? money(l.debit) : ''), h('td', { class: 'num' }, num(l.credit) ? money(l.credit) : ''))),
          h('tr', { class: 'total' }, h('td', {}, t.balanced ? 'Total' : `Total (out by ${money(Math.abs(num(t.difference)))})`), h('td', { class: 'num' }, money(t.debit)), h('td', { class: 'num' }, money(t.credit)))], { numeric: [1, 2] }),
        q.note || q.rejection ? h('div', { class: 'panel-pad small', style: { paddingTop: '12px', paddingBottom: '12px' } }, q.note ? h('div', {}, h('strong', {}, 'Preparer note: '), q.note) : null, q.rejection ? h('div', { style: { color: 'var(--bad)' } }, h('strong', {}, 'Rejected: '), q.rejection) : null) : null,
        h('footer', {},
          q.status === 'Pending review' ? h('button', { class: 'btn', disabled: !t.balanced || state.composerBusy, title: t.balanced ? null : 'Fix the lines before approving', onclick: () => approveDraft(q, q.id) }, icon('check'), 'Approve and post') : null,
          h('button', { class: 'btn ghost', onclick: () => { startComposer({ ...q, queueId: q.id }); go('journal'); } }, icon('pen'), q.status === 'Rejected' ? 'Edit and resubmit' : 'Edit'),
          q.status === 'Pending review' ? h('button', { class: 'btn danger', onclick: () => rejectItem(q) }, icon('x'), 'Reject') : h('button', { class: 'btn danger', onclick: () => removeItem(q) }, icon('trash'), 'Delete'),
          !t.balanced ? h('span', { class: 'muted small' }, 'Approval is blocked until debits equal credits.') : null));
    };
    return h('div', { class: 'stack' }, intro,
      pending.length ? h('div', { class: 'stack' }, pending.map(card)) : panel('Approval queue', null, null, h('div', { class: 'empty' }, h('strong', {}, 'Nothing waiting for approval'), 'Submitted drafts will appear here.')),
      rejected.length ? h('div', { class: 'stack' }, h('h2', { style: { fontSize: '15.5px', margin: '10px 0 0' } }, 'Rejected drafts'), rejected.map(card)) : null);
  };
  async function rejectItem(q) {
    const reason = await dialog({ title: 'Reject this draft?', body: 'It stays in the queue as rejected so the preparer can correct it. Add a short reason.', confirm: 'Reject draft', danger: true, input: { placeholder: 'e.g. Missing supplier invoice', label: 'Reason' } });
    if (!reason) return;
    setQueue(state.queue.map(x => (x.id === q.id ? { ...x, status: 'Rejected', rejection: reason === true ? 'No reason given' : reason } : x)));
    toast('Draft rejected.'); render();
  }
  async function removeItem(q) {
    if (!await dialog({ title: 'Delete rejected draft?', body: 'The draft is removed from the queue. Posted journals are not affected.', confirm: 'Delete', danger: true })) return;
    setQueue(state.queue.filter(x => x.id !== q.id)); render();
  }

  // ---------------------------------------------------------------- batch import
  VIEWS.import = () => {
    const ai = state.config && state.config.ai;
    const fileIn = h('input', { type: 'file', accept: '.xlsx,.csv', id: 'batchFile', class: 'sr-only', onchange: e => e.target.files[0] && importFile(e.target.files[0]) });
    const drop = h('div', { class: 'drop' }, icon('upload'), h('p', { style: { margin: '8px 0 4px', fontWeight: 600 } }, 'Drop an .xlsx or .csv file here'),
      h('p', { class: 'muted small', style: { margin: '0 0 12px' } }, 'Columns: date, description, amount, and an optional kind. Up to 100 rows and 2 MB. Formulas are never executed.'),
      h('div', { class: 'row', style: { justifyContent: 'center' } },
        h('label', { class: 'btn', for: 'batchFile', tabindex: 0, onkeydown: e => (e.key === 'Enter' || e.key === ' ') && fileIn.click() }, 'Choose file'),
        h('button', { class: 'btn ghost', onclick: () => importSample('sample_full_cycle.csv') }, 'Load sample: full cycle'),
        h('button', { class: 'btn ghost', onclick: () => importSample('sample_transactions.csv') }, 'Load sample: mixed')), fileIn);
    ['dragenter', 'dragover'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(ev => drop.addEventListener(ev, e => { e.preventDefault(); drop.classList.remove('over'); }));
    drop.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) importFile(f); });
    const b = state.batch;
    const counts = k => b.filter(r => r.state === k).length;
    const draftable = b.filter(r => r.state === 'Ready to draft' || r.state === 'Failed').length;
    const noKindNote = b.some(r => !r.kind && !r.error) ? (MODE === 'demo' ? 'Rows without a kind are drafted by the demo keyword matcher (not AI).' : ai ? `Rows without a kind are drafted by ${state.config.model}.` : 'Rows without a kind need local AI; start Ollama or add a kind.') : '';
    const rows = b.map((r, i) => h('tr', {},
      h('td', { class: 'code' }, r.row), h('td', {}, r.date ? fmtDate(r.date) : ''), h('td', { class: 'desc' }, r.description, r.kind ? h('small', {}, 'kind: ' + r.kind) : h('small', {}, MODE === 'demo' ? 'no kind: demo matcher' : 'no kind: local AI')),
      h('td', { class: 'num' }, r.amount ? money(r.amount) : ''),
      h('td', {}, chip(r.state, { 'Draft ready': 'brand', Failed: 'bad', 'Invalid input': 'bad', 'Sent to approvals': 'info', Approved: 'ok', Drafting: 'warn' }[r.state]), r.error ? h('small', { style: { display: 'block', color: 'var(--bad)', marginTop: '4px' } }, r.error) : null),
      h('td', {}, r.state === 'Draft ready' ? h('div', { class: 'row', style: { gap: '6px' } },
        h('button', { class: 'btn ghost sm', disabled: state.batchBusy, onclick: () => { startComposer({ ...r.result, amount: r.amount, date: r.date, description: r.description, origin: 'Batch import', batchIndex: i, source: r.result.source }); state.composer.batchIndex = i; go('journal'); } }, 'Review'),
        h('button', { class: 'btn quiet sm', disabled: state.batchBusy, onclick: () => sendRows([i]) }, 'Send to approvals')) : null)));
    return h('div', { class: 'stack' }, panel('Import transactions', 'Each row becomes a draft. Nothing is posted until it is approved.', null, h('div', { class: 'panel-pad' }, drop)),
      b.length ? panel(state.batchName || 'Imported rows', `${b.length} rows · ${counts('Invalid input')} invalid · ${counts('Draft ready')} drafts ready`,
        [h('button', { class: 'btn', disabled: state.batchBusy || !draftable, onclick: draftBatch }, icon('sparkle'), 'Draft all rows'),
          state.batchBusy ? h('button', { class: 'btn ghost', onclick: () => { state.batchStop = true; toast('Stopping after the current row.'); } }, 'Stop') : null,
          h('button', { class: 'btn ghost', disabled: state.batchBusy || !counts('Draft ready'), onclick: () => sendRows(b.map((r, i) => (r.state === 'Draft ready' ? i : -1)).filter(i => i >= 0)) }, icon('send'), 'Send all drafts to approvals')],
        noKindNote ? h('div', { class: 'panel-pad', style: { paddingBottom: 0 } }, notice(MODE === 'demo' || !ai ? 'warn' : 'info', noKindNote)) : null,
        table(['Row', 'Date', 'Description', 'Amount', 'Status', 'Action'], rows, { numeric: [3] })) : null);
  };
  async function importFile(f) {
    try {
      if (state.batchBusy) return;
      if (f.size > 2000000) throw new Error('The file is larger than 2 MB.');
      if (state.batch.some(r => r.state === 'Draft ready') && !await dialog({ title: 'Replace imported rows?', body: 'Drafts from the previous file that were not sent to approvals will be discarded.', confirm: 'Replace' })) return;
      const rows = await api.importFile(f.name, await f.arrayBuffer());
      state.batch = rows.map(r => ({ ...r, state: r.error ? 'Invalid input' : 'Ready to draft' }));
      state.batchName = f.name;
      toast(`Imported ${rows.length} rows from ${f.name}.`);
    } catch (e) { toast(e.message, true); }
    render();
  }
  async function importSample(name) {
    try { const buf = await api.sample(name); await importFile(new File([buf], name, { type: 'text/csv' })); }
    catch (e) { toast(e.message, true); }
  }
  async function draftBatch() {
    if (state.batchBusy) return;
    state.batchBusy = true; state.batchStop = false; render();
    try {
      for (const r of state.batch) {
        if (state.batchStop) break;
        if (r.state !== 'Ready to draft' && r.state !== 'Failed') continue;
        r.state = 'Drafting'; r.error = ''; render();
        try {
          if (!r.kind && MODE === 'local' && !(state.config && state.config.ai)) throw new Error('Local AI is unavailable. Add a kind in the file or start Ollama and refresh.');
          r.result = await api.draft({ mode: r.kind ? 'rules' : 'ai', kind: r.kind, description: r.description, amount: r.amount });
          r.state = 'Draft ready';
        } catch (e) { r.state = 'Failed'; r.error = e.message; }
      }
    } finally { state.batchBusy = false; render(); }
  }
  function sendRows(idx) {
    try {
      const items = idx.map(i => { const r = state.batch[i]; return { id: newId(), date: r.date, description: r.description, reference: 'IMP-' + r.row, cashflow: '', amount: r.amount, status: 'Pending review', source: r.result.source, note: r.result.note, lines: r.result.lines, submitted: new Date().toISOString().slice(0, 19), origin: 'Batch import (row ' + r.row + ')' }; });
      setQueue([...state.queue, ...items]);
      idx.forEach(i => { state.batch[i].state = 'Sent to approvals'; });
      toast(`${items.length} draft${items.length > 1 ? 's' : ''} sent to approvals.`);
    } catch (e) { toast(e.message, true); }
    render();
  }

  // ---------------------------------------------------------------- transactions
  function openTx(i) { state.tx = { q: '', from: '', to: '', status: 'all', open: i, ids: null, limit: Math.max(25, state.entries.length) }; go('transactions'); }
  VIEWS.transactions = () => {
    const f = state.tx;
    const all = state.entries.map((e, i) => ({ e, i, st: statusOf(e) }));
    const q = f.q.trim().toLowerCase();
    const rowsData = all.filter(({ e, i, st }) =>
      (!f.ids || f.ids.includes(i + 1)) &&
      (f.status === 'all' || st === f.status) &&
      (!f.from || e.date >= f.from) && (!f.to || e.date <= f.to) &&
      (!q || [jeNo(i), e.description, e.reference, e.source, money(totalOf(e)), String(totalOf(e)), ...e.lines.map(l => l.account + ' ' + ACCOUNTS[l.account])].join(' ').toLowerCase().includes(q)))
      .sort((a, b) => (a.e.date < b.e.date ? 1 : a.e.date > b.e.date ? -1 : b.i - a.i));
    const filters = h('div', { class: 'row panel-pad', style: { paddingBottom: '14px', borderBottom: '1px solid var(--line)' } },
      h('div', { class: 'grow', style: { minWidth: '220px', position: 'relative' } }, h('input', { type: 'search', placeholder: 'Search description, reference, account or amount', 'aria-label': 'Search transactions', value: f.q, oninput: e => { f.q = e.target.value; f.open = null; f.limit = 25; rerenderList(); } })),
      h('input', { type: 'date', 'aria-label': 'From date', style: { width: '160px' }, value: f.from, onchange: e => { f.from = e.target.value; render(); } }),
      h('input', { type: 'date', 'aria-label': 'To date', style: { width: '160px' }, value: f.to, onchange: e => { f.to = e.target.value; render(); } }),
      h('select', { 'aria-label': 'Status', style: { width: '150px' }, onchange: e => { f.status = e.target.value; render(); } }, [['all', 'All statuses'], ['Approved', 'Approved'], ['Reversed', 'Reversed'], ['Reversal', 'Reversals']].map(([v, t]) => h('option', { value: v, selected: f.status === v }, t))),
      f.ids ? h('button', { class: 'btn ghost sm', onclick: () => { f.ids = null; render(); } }, icon('x'), 'Showing journals ' + f.ids.join(', ')) : null);
    const body = h('tbody');
    function rerenderList() {
      const fresh = VIEWS.transactions(); $('#content .view').replaceChildren(fresh);
      const s = $('#content input[type=search]'); if (s) { s.focus(); s.setSelectionRange(s.value.length, s.value.length); }
    }
    rowsData.slice(0, f.limit || 25).forEach(({ e, i, st }) => {
      const open = f.open === i;
      const [srcLabel, srcKind] = sourceKind(e.source);
      body.append(h('tr', { class: 'click' + (open ? ' expanded' : ''), tabindex: 0, 'aria-expanded': String(open), onclick: () => { f.open = open ? null : i; render(); }, onkeydown: ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); f.open = open ? null : i; render(); } } },
        h('td', { class: 'code' }, jeNo(i)), h('td', { style: { whiteSpace: 'nowrap' } }, fmtDate(e.date)),
        h('td', { class: 'desc' }, e.description, h('small', {}, e.reference ? 'Ref ' + e.reference + ' · ' : '', e.lines.map(l => ACCOUNTS[l.account]).join(' · '))),
        h('td', {}, chip(srcLabel, srcKind)), h('td', { class: 'num' }, money(totalOf(e))), h('td', {}, chip(st))));
      if (open) body.append(h('tr', { class: 'detail' }, h('td', { colspan: 6 }, txDetail(e, i, st))));
    });
    const exportBtn = h('button', { class: 'btn ghost sm', disabled: !rowsData.length, onclick: () => {
      const rows = [['Journal', 'Date', 'Description', 'Reference', 'Account code', 'Account name', 'Debit SAR', 'Credit SAR', 'Source', 'Cash flow', 'Status']];
      rowsData.slice().reverse().forEach(({ e, i, st }) => e.lines.forEach(l => rows.push([i + 1, e.date, e.description, e.reference || '', l.account, ACCOUNTS[l.account], l.debit, l.credit, e.source, e.cashflow || '', st])));
      download(csvBlob(rows), 'journal_entries.csv');
    } }, icon('download'), 'Export CSV');
    return panel('Approved journals', `${rowsData.length} of ${all.length} journals`, [exportBtn, h('a', { class: 'btn sm', href: '#/journal' }, icon('plus'), 'New journal')], filters,
      rowsData.length ? h('div', { class: 'table-wrap' }, h('table', { class: 't' }, h('thead', {}, h('tr', {}, ['Journal', 'Date', 'Description', 'Source', 'Amount', 'Status'].map((t, j) => h('th', { class: j === 4 ? 'num' : null }, t)))), body))
        : h('div', { class: 'empty' }, h('strong', {}, all.length ? 'No journals match these filters' : 'No journals yet'), all.length ? 'Clear the search or widen the dates.' : h('a', { href: '#/journal' }, 'Record a journal')),
      rowsData.length > (f.limit || 25) ? h('div', { class: 'panel-pad row', style: { justifyContent: 'center', borderTop: '1px solid var(--line)' } },
        h('span', { class: 'muted small' }, `Showing ${f.limit || 25} of ${rowsData.length}`),
        h('button', { class: 'btn ghost sm', onclick: () => { f.limit = (f.limit || 25) + 25; render(); } }, 'Show 25 more'),
        h('button', { class: 'btn quiet sm', onclick: () => { f.limit = rowsData.length; render(); } }, 'Show all')) : null);
  };
  function txDetail(e, i, st) {
    const reversedBy = state.entries.findIndex(x => x.reversal_of && x.reversal_of === e.id);
    const original = e.reversal_of ? state.entries.findIndex(x => x.id === e.reversal_of) : -1;
    return h('div', { class: 'stack', style: { gap: '12px', paddingTop: '4px' } },
      h('div', { class: 'panel', style: { boxShadow: 'none' } }, table(['Account', 'Debit', 'Credit'], [
        ...e.lines.map(l => h('tr', {}, h('td', {}, h('span', { class: 'code' }, l.account + '  '), ACCOUNTS[l.account]), h('td', { class: 'num' }, num(l.debit) ? money(l.debit) : ''), h('td', { class: 'num' }, num(l.credit) ? money(l.credit) : ''))),
        h('tr', { class: 'total' }, h('td', {}, 'Total'), h('td', { class: 'num' }, money(totalOf(e))), h('td', { class: 'num' }, money(e.lines.reduce((t, l) => t + num(l.credit), 0))))], { numeric: [1, 2] })),
      h('div', { class: 'row small' }, h('span', { class: 'muted' }, 'Source: ' + e.source),
        reversedBy >= 0 ? h('span', {}, '· Reversed by ', h('a', { href: '#', onclick: ev => { ev.preventDefault(); state.tx.open = reversedBy; render(); } }, jeNo(reversedBy))) : null,
        original >= 0 ? h('span', {}, '· Reverses ', h('a', { href: '#', onclick: ev => { ev.preventDefault(); state.tx.open = original; render(); } }, jeNo(original))) : null),
      h('div', { class: 'row' },
        h('label', { class: 'small muted', style: { display: 'flex', alignItems: 'center', gap: '8px' } }, 'Cash flow', cfSelect(e.cashflow, v => {
          try { setEntries(state.entries.map((x, j) => (j === i ? { ...x, cashflow: v } : x))); toast('Cash flow category updated.'); refreshAndRender(); } catch (err) { toast(err.message, true); }
        }, 'Cash flow category for ' + jeNo(i))),
        h('div', { class: 'grow' }),
        h('button', { class: 'btn ghost sm', disabled: st !== 'Approved', title: st === 'Approved' ? null : st === 'Reversed' ? 'Already reversed' : 'Reversals cannot be reversed here', onclick: async ev => {
          ev.stopPropagation();
          if (!await dialog({ title: 'Prepare a reversing journal?', body: [`A draft with debits and credits swapped will open for review. ${jeNo(i)} stays in the books unchanged.`], confirm: 'Prepare reversal' })) return;
          startComposer({ lines: e.lines.map(l => ({ account: l.account, debit: l.credit, credit: l.debit })), date: todayISO() > e.date ? todayISO() : e.date, description: `Reversal of journal ${i + 1}: ${e.description}`.slice(0, 1000), reference: e.reference || '', cashflow: e.cashflow || '', source: 'Manual reversal', note: 'Check the reversal date and amounts before approval.', reversal_of: e.id, origin: 'Reversal' });
          go('journal');
        } }, icon('undo'), 'Reverse')));
  }

  // ---------------------------------------------------------------- chart of accounts
  VIEWS.accounts = () => {
    const bal = E.balances(state.entries);
    const q = state.coa.q.trim().toLowerCase();
    const groups = ['Assets', 'Liabilities', 'Equity', 'Revenue', 'Expenses'];
    const normal = t => (t === 'Assets' || t === 'Expenses' ? 'Debit' : 'Credit');
    const rows = [];
    groups.forEach(gp => {
      const codes = Object.keys(ACCOUNTS).sort().filter(k => E.accountType(k) === gp && (!q || (k + ' ' + ACCOUNTS[k]).toLowerCase().includes(q)));
      if (!codes.length) return;
      rows.push(h('tr', { class: 'sub' }, h('td', { colspan: 5, style: { fontStyle: 'normal', fontWeight: 650, color: 'var(--ink)', background: 'var(--surface-2)' } }, gp)));
      codes.forEach(k => {
        const b = bal[k]; const v = b ? num(b.balance) : 0;
        const natural = normal(gp) === 'Debit' ? v : -v;
        const unusual = b && natural < 0 && k !== '1510';
        rows.push(h('tr', { class: 'click', tabindex: 0, onclick: () => { state.gl.account = k; go('ledger'); }, onkeydown: e => { if (e.key === 'Enter') { state.gl.account = k; go('ledger'); } } },
          h('td', { class: 'code' }, k), h('td', {}, ACCOUNTS[k], k === '1510' ? h('small', { class: 'muted', style: { display: 'block' } }, 'Contra asset: normal credit balance') : null),
          h('td', {}, normal(gp) + (k === '1510' ? ' (contra)' : '')), h('td', { class: 'num' }, b ? b.postings : '—'),
          h('td', { class: 'num' + (unusual ? ' neg' : '') }, b ? money(Math.abs(v)) + ' ' + (v >= 0 ? 'Dr' : 'Cr') : '—', unusual ? h('small', { style: { display: 'block' } }, 'Unusual balance') : null)));
      });
    });
    return panel('Chart of accounts', `${Object.keys(ACCOUNTS).length} accounts. All-time balances. Select an account to open its ledger.`,
      h('input', { type: 'search', placeholder: 'Find an account', 'aria-label': 'Find an account', style: { width: '220px' }, value: state.coa.q, oninput: e => { state.coa.q = e.target.value; const v = VIEWS.accounts(); $('#content .view').replaceChildren(v); const s = $('#content input[type=search]'); s.focus(); s.setSelectionRange(s.value.length, s.value.length); } }),
      h('div', { class: 'panel-pad', style: { paddingBottom: '6px' } }, h('p', { class: 'muted small', style: { margin: 0 } }, MODE === 'local' ? 'The chart is defined in agent.py so the AI prompt, validation and reports share one list.' : 'The chart is fixed so drafting rules, validation and reports share one list, the same one the local app uses.')),
      table(['Code', 'Account', 'Normal balance', 'Postings', 'Balance'], rows, { numeric: [3, 4] }));
  };

  // ---------------------------------------------------------------- general ledger
  VIEWS.ledger = () => {
    const g = reportGuard(); if (g) return g;
    const acc = state.gl.account;
    const tb = sheet('Trial balance').find(r => r[0] === acc);
    const openBal = tb ? num(tb[2]) - num(tb[3]) : 0, closeBal = tb ? num(tb[4]) - num(tb[5]) : 0;
    const rows = sheet('Ledger').slice(1).filter(r => r[0] === acc);
    const side = v => (Math.abs(v) < 0.005 ? '0.00' : money(Math.abs(v)) + (v > 0 ? ' Dr' : ' Cr'));
    let dr = 0, cr = 0;
    const body = [h('tr', { class: 'sub' }, h('td', {}), h('td', {}), h('td', {}, 'Opening balance'), h('td'), h('td'), h('td', { class: 'num' }, side(openBal)))];
    rows.forEach(r => {
      dr += num(r[5]); cr += num(r[6]);
      const run = num(r[7]) - num(r[8]);
      body.push(h('tr', { class: 'click', tabindex: 0, onclick: () => openTx(r[2] - 1) }, h('td', { style: { whiteSpace: 'nowrap' } }, fmtDate(r[3])), h('td', { class: 'code' }, jeNo(r[2] - 1)), h('td', { class: 'desc' }, r[4]),
        h('td', { class: 'num' }, num(r[5]) ? money(r[5]) : ''), h('td', { class: 'num' }, num(r[6]) ? money(r[6]) : ''), h('td', { class: 'num' }, side(run))));
    });
    body.push(h('tr', { class: 'total' }, h('td'), h('td'), h('td', {}, 'Closing balance'), h('td', { class: 'num' }, money(dr)), h('td', { class: 'num' }, money(cr)), h('td', { class: 'num' }, side(closeBal))));
    const sel = accountSelect(acc, v => { state.gl.account = v; render(); }, 'Account');
    sel.style.width = '280px';
    const exp = h('button', { class: 'btn ghost sm', onclick: () => download(csvBlob([['Date', 'Journal', 'Description', 'Debit SAR', 'Credit SAR', 'Running debit', 'Running credit'], ...rows.map(r => [r[3], r[2], r[4], r[5], r[6], r[7], r[8]])]), `ledger_${acc}.csv`) }, icon('download'), 'Export CSV');
    return panel(acc + '  ' + ACCOUNTS[acc], `${E.accountType(acc)} · ${rows.length} postings in the period · running balance includes earlier periods`, [sel, exp],
      table(['Date', 'Journal', 'Description', 'Debit', 'Credit', 'Balance'], body, { numeric: [3, 4, 5] }));
  };

  // ---------------------------------------------------------------- trial balance
  VIEWS.trial = () => {
    const g = reportGuard(); if (g) return g;
    const tb = sheet('Trial balance');
    const rows = tb.slice(1);
    const total = rows[rows.length - 1];
    const ok = Math.abs(num(total[4]) - num(total[5])) < 0.005;
    const cell = v => h('td', { class: 'num' }, num(v) ? money(v) : '');
    const body = rows.map(r => r[1] === 'Total' && r[0] === ''
      ? h('tr', { class: 'total' }, h('td'), h('td', {}, 'Total'), cell(r[2]), cell(r[3]), cell(r[4]), cell(r[5]))
      : h('tr', { class: 'click', tabindex: 0, onclick: () => { state.gl.account = r[0]; go('ledger'); } }, h('td', { class: 'code' }, r[0]), h('td', {}, r[1]), cell(r[2]), cell(r[3]), cell(r[4]), cell(r[5])));
    return h('div', { class: 'stack' },
      notice(ok ? 'ok' : 'bad', ok ? `Balanced: closing debits and credits are both SAR ${money(total[4])}. A balanced trial balance does not prove every entry is correct.` : 'The trial balance does not balance. Review recent journals.'),
      panel('Trial balance', 'Opening balances come from journals dated before the period', [
        h('button', { class: 'btn ghost sm', onclick: () => download(csvBlob(tb), 'trial_balance.csv') }, icon('download'), 'Export CSV'),
        h('button', { class: 'btn ghost sm', onclick: exportExcel }, icon('download'), 'Excel workbook')],
        table(['Code', 'Account', 'Opening Dr', 'Opening Cr', 'Closing Dr', 'Closing Cr'], body, { numeric: [2, 3, 4, 5] })));
  };

  // ---------------------------------------------------------------- statements
  async function exportExcel() {
    try {
      const [start, end] = periodRange();
      download(await api.workbook(state.entries, start, end), 'Ledger_Desk_Reports.xlsx');
      toast('Excel workbook downloaded.');
    } catch (e) { toast(e.message, true); }
  }
  VIEWS.statements = () => {
    const g = reportGuard(); if (g) return g;
    const which = state.stmt;
    const tabs = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'Statement' }, ['Income statement', 'Balance sheet', 'Cash flow'].map(t =>
      h('button', { role: 'tab', 'aria-selected': String(which === t), onclick: () => { state.stmt = t; render(); } }, t)));
    const [start, end] = periodRange();
    const dates = state.entries.map(e => e.date).sort();
    const from = start || dates[0], to = end || dates[dates.length - 1];
    const per = !from ? 'No journals recorded' : which === 'Balance sheet' ? 'As at ' + fmtDate(to) : `For the period ${fmtDate(from)} to ${fmtDate(to)}`;
    const amt = v => h('td', { class: 'amt' }, money(v));
    const tr = (cls, label, v) => h('tr', { class: cls }, h('td', {}, label), v === undefined ? h('td', { class: 'amt' }) : amt(v));
    let rows = [];
    if (which === 'Income statement') {
      const d = sheet('Income statement').slice(1);
      const t = k => d.find(r => r[0] === 'Total' && r[1] === k)[2];
      rows = [tr('sec', 'Revenue'), ...d.filter(r => r[0] === 'Revenue').map(r => tr('item', r[1], r[2])), tr('subtotal', 'Total revenue', t('Revenue')),
        tr('sec', 'Expenses'), ...d.filter(r => r[0] === 'Expenses').map(r => tr('item', r[1], r[2])), tr('subtotal', 'Total expenses', t('Expenses')),
        tr('grand', num(t('Net income')) < 0 ? 'Net loss' : 'Net income', t('Net income'))];
    } else if (which === 'Balance sheet') {
      const d = sheet('Balance sheet').slice(1);
      const t = k => (d.find(r => r[0] === 'Total' && r[1] === k) || [0, 0, 0])[2];
      const chk = d.find(r => r[0] === 'Check')[2];
      rows = [tr('sec', 'Assets'), ...d.filter(r => r[0] === 'Assets').map(r => tr('item', r[1], r[2])), tr('grand', 'Total assets', t('Assets')),
        tr('sec', 'Liabilities'), ...d.filter(r => r[0] === 'Liabilities').map(r => tr('item', r[1], r[2])), tr('subtotal', 'Total liabilities', t('Liabilities')),
        tr('sec', 'Equity'), ...d.filter(r => r[0] === 'Equity').map(r => tr('item', r[1], r[2])), tr('subtotal', 'Total equity', t('Equity')),
        tr('grand', 'Total liabilities and equity', t('Liabilities + equity')),
        h('tr', { class: 'check' }, h('td', {}, 'Check: assets less liabilities and equity'), amt(chk))];
    } else {
      const d = Object.fromEntries(sheet('Cash flow').slice(1));
      rows = [tr('', 'Opening cash and bank', d['Opening cash']), tr('sec', 'Net cash from'),
        ...['Operating', 'Investing', 'Financing'].map(k => tr('item', k + ' activities', d[k])),
        num(d.Unclassified) ? tr('item', 'Not yet classified', d.Unclassified) : null,
        tr('subtotal', 'Net change in cash', d['Net change']), tr('grand', 'Closing cash and bank', d['Closing cash']),
        h('tr', { class: 'check' }, h('td', {}, 'Reconciliation difference'), amt(d['Reconciliation difference']))];
    }
    const foot = {
      'Income statement': 'Management report prepared from approved journals. Not a statutory financial statement.',
      'Balance sheet': 'Profit for all periods is shown as cumulative unclosed earnings; no closing entries are posted.',
      'Cash flow': 'Direct-method summary. Supplier payments and other mixed entries need a category before they count as operating, investing or financing.'
    }[which];
    const actions = [
      h('button', { class: 'btn ghost sm', onclick: () => download(csvBlob(sheet(which === 'Cash flow' ? 'Cash flow' : which)), which.toLowerCase().replace(/ /g, '_') + '.csv') }, icon('download'), 'CSV'),
      h('button', { class: 'btn ghost sm', onclick: () => window.print() }, icon('print'), 'Print'),
      h('button', { class: 'btn sm', onclick: exportExcel }, icon('download'), 'Excel workbook')];
    return h('div', { class: 'stack' },
      h('div', { class: 'row no-print' }, tabs, h('div', { class: 'grow' }), actions),
      h('article', { class: 'panel' }, h('div', { class: 'statement' },
        h('header', {}, h('div', { class: 'co' }, company()), h('h2', {}, which === 'Cash flow' ? 'Statement of cash flows' : which), h('div', { class: 'per' }, per + ' · Saudi riyals')),
        h('table', {}, h('tbody', {}, rows)), h('p', { class: 'foot' }, foot))));
  };

  // ---------------------------------------------------------------- controls
  VIEWS.controls = () => {
    const g = reportGuard(); if (g) return g;
    const r = state.report;
    const total = sheet('Trial balance').slice(-1)[0];
    const tbDiff = num(total[4]) - num(total[5]);
    const bsDiff = num(sheet('Balance sheet').find(x => x[0] === 'Check')[2]);
    const cfDiff = num(Object.fromEntries(sheet('Cash flow').slice(1))['Reconciliation difference']);
    const pending = state.queue.filter(q => q.status === 'Pending review');
    const unbalanced = pending.filter(q => !E.lineTotals(q.lines).balanced);
    const reversals = state.entries.filter(e => e.reversal_of).length;
    const aiPosted = state.entries.filter(e => /^(Local AI|Demo rule matcher|Rules-assisted)/.test(e.source)).length;
    const checks = [
      ['Trial balance agrees', Math.abs(tbDiff) < 0.005, `Difference SAR ${money(tbDiff)}`],
      ['Balance sheet balances (A = L + E)', Math.abs(bsDiff) < 0.005, `Difference SAR ${money(bsDiff)}`],
      ['Cash flow reconciles to cash and bank', Math.abs(cfDiff) < 0.005, `Difference SAR ${money(cfDiff)}`],
      ['Every posted journal balances', true, 'Enforced at approval: debits must equal credits, accounts must exist'],
      ['No unbalanced drafts awaiting approval', !unbalanced.length, unbalanced.length ? `${unbalanced.length} draft${unbalanced.length > 1 ? 's' : ''} out of balance in the queue` : `${pending.length} pending, all balanced`]
    ];
    const checkList = h('ul', { class: 'list' }, checks.map(([t, ok, sub]) => h('li', {}, h('span', { class: 'ico ' + (ok ? 'ok' : 'bad') }, icon(ok ? 'check' : 'alert')), h('div', { class: 'body' }, t, h('small', {}, sub)), chip(ok ? 'Pass' : 'Review', ok ? 'ok' : 'bad'))));
    const journalsIn = a => { const m = a.match(/journals? (\d+) and (\d+)/i) || a.match(/journal\(s\) ([\d, ]+)/i); if (!m) return null; return (m[2] && /and/.test(m[0]) ? [m[1], m[2]] : m[1].split(',')).map(x => parseInt(x, 10)).filter(Boolean); };
    const flags = r.alerts.map(a => {
      const ids = journalsIn(a);
      const kind = /duplicate/i.test(a) ? ['copy', 'warn', 'Possible duplicate'] : /unusual/i.test(a) ? ['alert', 'bad', 'Unusual balance'] : /cash flow/i.test(a) ? ['info', 'info', 'Cash flow classification'] : ['alert', 'warn', 'Review'];
      return h('li', {}, h('span', { class: 'ico ' + kind[1] }, icon(kind[0])), h('div', { class: 'body' }, h('strong', { style: { fontWeight: 600 } }, kind[2]), h('small', {}, a)),
        ids ? h('button', { class: 'btn ghost sm', onclick: () => { state.tx = { q: '', from: '', to: '', status: 'all', open: null, ids, limit: 25 }; go('transactions'); } }, 'View journals') : null);
    });
    const figs = [['Approved journals', state.entries.length], ['Drafted by AI or demo rules', aiPosted], ['Reversals posted', reversals], ['Awaiting approval', pending.length]];
    return h('div', { class: 'stack' },
      h('section', { class: 'panel' }, h('div', { class: 'figures' }, figs.map(([l, v]) => h('div', { class: 'figure' }, h('div', { class: 'lab' }, l), h('div', { class: 'val' }, v))))),
      h('div', { class: 'cols-even' },
        panel('Reconciliation checks', 'Recalculated whenever the books or the period change', null, checkList),
        panel('Review flags', 'Observations for a reviewer, not proof of error or fraud', null,
          flags.length ? h('ul', { class: 'list' }, flags) : h('div', { class: 'empty' }, h('strong', {}, 'No flags in this period'), 'Duplicates, unusual balances and unclassified cash movements are checked automatically.'))),
      panel('Controls built into the workflow', null, null, h('ul', { class: 'list' }, [
        ['shield', 'Human approval before posting', 'AI, demo and imported drafts go to review. Nothing is posted automatically.'],
        ['scale', 'Balance and amount validation', 'Each line needs one side, totals must match, and an AI draft must equal the amount entered.'],
        ['sparkle', 'Independent check on simple AI drafts', MODE === 'local' ? 'Customer collections are compared with a separate rule; conflicting AI output is rejected.' : 'In the local app, customer collections drafted by Qwen3 are compared with a separate rule.'],
        ['undo', 'Reversal instead of deletion', 'Approved journals cannot be edited or deleted. Corrections are posted as reversing entries, so the history is kept.'],
        ['copy', 'Duplicate warning at approval', 'Same date, accounts and amounts, or a reused reference, asks for confirmation before posting.']
      ].map(([ic, t, sub]) => h('li', {}, h('span', { class: 'ico info' }, icon(ic)), h('div', { class: 'body' }, t, h('small', {}, sub)))))));
  };

  // ---------------------------------------------------------------- settings
  VIEWS.settings = () => {
    const pref = load('ledger-desk-theme', 'system');
    const themeSeg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Theme' }, [['system', 'Match system'], ['light', 'Light'], ['dark', 'Dark']].map(([k, t]) =>
      h('button', { 'aria-pressed': String(pref === k), onclick: () => { try { localStorage.setItem('ledger-desk-theme', JSON.stringify(k)); } catch (e) { /* ignore */ } applyTheme(k); render(); } }, t)));
    const restoreIn = h('input', { type: 'file', accept: '.json', id: 'restoreFile', class: 'sr-only', onchange: e => e.target.files[0] && restore(e.target.files[0]) });
    return h('div', { class: 'stack', style: { maxWidth: '860px' } },
      panel(MODE === 'demo' ? 'Demo Mode' : 'Local mode', null, null, h('div', { class: 'panel-pad stack' },
        MODE === 'demo'
          ? [h('p', { class: 'lead' }, 'This page runs the Ledger Desk accounting engine in your browser so it can be tried without installing anything. The sample books belong to a fictional company.'),
            h('p', { class: 'lead' }, 'Drafting uses fixed keyword rules and is labelled “Demo rule matcher (simulated, not AI)”. The full application runs locally with Python, Ollama and the Qwen3:4b model; see the README for setup.')]
          : [h('p', { class: 'lead' }, 'Drafting, validation, reports, imports and Excel export run in the Python server on this computer.'),
            h('p', { class: 'lead' }, state.config.ai ? `Local AI: ${state.config.model} via Ollama (127.0.0.1:11434).` : 'Local AI is not available. Start Ollama and pull qwen3:4b, then refresh.')],
        h('div', {}, h('button', { class: 'btn ghost', onclick: showModeInfo }, icon('info'), 'How the two modes differ')))),
      panel('Appearance', null, null, h('div', { class: 'panel-pad row' }, h('span', { class: 'grow' }, 'Theme'), themeSeg)),
      panel('Backup and restore', 'Journals and the approval queue live in this browser profile only', null, h('div', { class: 'panel-pad stack' },
        h('div', { class: 'row' },
          h('button', { class: 'btn', onclick: () => download(new Blob([JSON.stringify({ format: 'ledger-desk-backup-v1', entries: state.entries, queue: state.queue }, null, 2)], { type: 'application/json' }), 'Ledger_Desk_backup.json') }, icon('download'), 'Download backup'),
          h('label', { class: 'btn ghost', for: 'restoreFile', tabindex: 0, onkeydown: e => (e.key === 'Enter' || e.key === ' ') && restoreIn.click() }, icon('upload'), 'Restore from backup'), restoreIn),
        h('p', { class: 'muted small', style: { margin: 0 } }, 'Backups use the same format as Ledger Desk v1, so older backup files still restore. Restoring replaces the current journals after you confirm.'))),
      panel('Reset', null, null, h('div', { class: 'panel-pad row' },
        MODE === 'demo' ? h('button', { class: 'btn ghost', onclick: async () => { if (await dialog({ title: 'Reload the sample books?', body: 'Your changes in this demo will be replaced with the original sample journals and approval queue.', confirm: 'Reload sample data' })) { seedDemo(); state.batch = []; state.composer = null; await refresh(); toast('Sample data reloaded.'); render(); } } }, icon('undo'), 'Reload sample data') : null,
        h('button', { class: 'btn danger', onclick: async () => { if (await dialog({ title: 'Clear all journals?', body: ['Every approved journal and queued draft in this browser will be deleted. Download a backup first if you may need them.'], confirm: 'Clear everything', danger: true })) { setEntries([]); setQueue([]); state.composer = null; await refresh(); toast('Workspace cleared.'); render(); } } }, icon('trash'), 'Clear all journals'))));
  };
  async function restore(f) {
    try {
      if (f.size > 14000000) throw new Error('Choose a JSON backup under 14 MB.');
      const data = JSON.parse(await f.text());
      if (data.format !== 'ledger-desk-backup-v1') throw new Error('This is not a Ledger Desk backup file.');
      const entries = await api.restore(data.entries);
      const queue = Array.isArray(data.queue) ? data.queue.filter(q => q && Array.isArray(q.lines) && q.date && q.description) : [];
      if (!await dialog({ title: 'Replace the current books?', body: `${state.entries.length} journals will be replaced with ${entries.length} from the backup.`, confirm: 'Restore backup' })) return;
      setEntries(entries.map(e => ({ ...e, id: e.id || newId() })));
      setQueue(queue);
      state.composer = null; state.batch = [];
      await refresh(); toast('Backup restored.'); render();
    } catch (e) { toast(e.message, true); }
  }

  // ---------------------------------------------------------------- boot
  async function boot() {
    let pref = load('ledger-desk-theme', 'system'); if (typeof pref !== 'string') pref = 'system';
    applyTheme(pref);
    matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => { if (load('ledger-desk-theme', 'system') === 'system') { applyTheme('system'); render(); } });
    try { state.config = await api.config(); }
    catch (e) {
      document.body.replaceChildren(h('main', { class: 'content', style: { maxWidth: '640px', margin: '10vh auto' } }, notice('bad', 'Ledger Desk could not reach its local server.', h('p', { style: { marginTop: '8px' } }, 'Start it with “python agent.py” (or START_WINDOWS.bat) and open http://127.0.0.1:8765. To try the app without installing anything, use the GitHub Pages demo.'))));
      return;
    }
    if (MODE === 'demo' && localStorage.getItem(KEY) === null) seedDemo();
    else {
      state.entries = load(KEY, []); if (!Array.isArray(state.entries)) state.entries = [];
      state.queue = load(QKEY, []); if (!Array.isArray(state.queue)) state.queue = [];
      if (state.entries.some(e => !e.id)) { try { setEntries(state.entries.map(e => ({ ...e, id: e.id || newId() }))); } catch (e) { /* keep in memory */ } }
    }
    buildShell();
    await refresh();
    window.addEventListener('hashchange', () => { render(); $('#content').focus({ preventScroll: true }); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') $('.shell').classList.remove('nav-open'); });
    render();
  }
  // expose a tiny hook for automated UI tests
  window.LedgerDesk = { state, refresh, render, mode: MODE };
  boot();
})();
