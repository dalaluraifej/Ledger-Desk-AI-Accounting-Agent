# Ledger Desk

An accounting workspace by **Dalal Aluraifej** that drafts double-entry journals from plain-language descriptions, holds every draft for human approval, and produces a general ledger, trial balance and financial statements from the approved entries. Drafting can use a local language model (Qwen3:4b through Ollama), fixed transaction rules, or manual entry. No paid API or cloud service is involved.

**[Try the browser demo](https://dalaluraifej.github.io/Ledger-Desk-AI-Accounting-Agent/)**, which needs nothing installed. The link works once GitHub Pages is switched on for the `docs` folder (see [Deploying the demo](#deploying-the-demo)).

![Dashboard with revenue, expenses, cash balance and review alerts](docs/screenshots/dashboard.png)

## Two ways to run it

| | Local app | Browser demo (Demo Mode) |
| --- | --- | --- |
| Runs on | Python server on your computer | Any browser, hosted on GitHub Pages |
| Drafting from a description | Qwen3:4b via Ollama on 127.0.0.1 | Fixed keyword rules in JavaScript. **Not AI.** |
| Rules, validation, reports, Excel export | Python (`agent.py`, `reports.py`) | JavaScript port of the same logic (`docs/assets/engine.js`) |
| Data | Your own journals, stored in the browser | Sample books of a fictional company, reset at any time |

The demo exists so a visitor can click through the full workflow in a minute. It never presents simulated output as model output: drafts it suggests are labelled "Demo rule matcher (simulated, not AI)", the sidebar shows a Demo Mode badge, and the drafting screen explains that the local app is the one that uses Qwen3. Two journals in the sample books show what an AI-style draft looks like; they were written by hand and are labelled as such.

The two engines are kept in step by tests. `tests/test_engine_parity.py` runs 40 randomised ledgers (duplicates, compound entries, date filters, cash-flow categories) through both and requires every report cell, summary figure and review flag to match. It also checks validation errors, CSV and XLSX import, and that the browser's Excel export opens identically to the Python one.

## What it does

**Recording**
- Draft a journal three ways: describe it (local AI, or demo rules in the browser), pick one of 23 standard transaction types, or write a manual compound entry.
- Edit any account, debit or credit. A bar under the lines shows at all times whether the journal balances and, for drafted entries, whether the total still matches the amount you entered.
- Submit to the approval queue, or approve and post directly. Validation runs again at approval: 2 to 20 lines, known accounts, one side per line, debits equal to credits.
- Batch import up to 100 rows from `.xlsx` or `.csv`. Rows are checked for dates, amounts and transaction codes, drafted, and sent to the queue for review. Formulas in spreadsheets are never executed.

**Controls**
- Approval queue with approve, edit and reject (with a reason). An unbalanced draft cannot be approved.
- Duplicate warning at approval when a journal matches an existing one on date, accounts and amounts, or reuses a reference.
- Approved journals are never edited or deleted. Corrections go through a reversing entry, and the original is marked as reversed.
- Review page with reconciliation checks (trial balance, A = L + E, cash flow against cash and bank), flags for possible duplicates, accounts with unusual balances, unclassified cash movements and sales without cost of goods sold, each linked to the journals behind it.

**Books and reports**
- Transactions list with search, date and status filters, line detail, cash-flow category and CSV export.
- Chart of accounts (28 accounts) with normal balance, postings and current balance.
- General ledger by account with opening, running and closing balances.
- Trial balance with opening and closing columns.
- Income statement, balance sheet and direct-method cash flow summary, set out like a printed report with single rules over subtotals and double rules under totals. Negative amounts appear in parentheses.
- Excel workbook export with nine sheets, plus CSV for each report.
- Dashboard with revenue, expenses, net income, cash, assets, liabilities and equity, monthly and cumulative charts, expense breakdown, recent journals and open items. A period filter at the top applies to every report.

**Interface**
- Sidebar navigation, light and dark themes, layouts for desktop, tablet and phone, keyboard focus states and reduced-motion support.
- Fonts are bundled in the repository, so the app makes no third-party requests.

| | |
| --- | --- |
| ![Journal entry with a demo draft](docs/screenshots/journal-entry.png) | ![Approval queue with a blocked unbalanced draft](docs/screenshots/approvals.png) |
| ![Balance sheet](docs/screenshots/balance-sheet.png) | ![Review and controls](docs/screenshots/controls.png) |
| ![Dashboard in dark mode](docs/screenshots/dashboard-dark.png) | ![Income statement on a phone](docs/screenshots/mobile-statement.png) |

## Running the local app

1. Install Python 3.10 or later. The app uses only the standard library.
2. For AI drafting, install [Ollama](https://ollama.com) and download the model:
   ```bash
   ollama pull qwen3:4b
   ```
3. Clone this repository and open its folder.
4. On Windows, double-click `START_WINDOWS.bat`. Otherwise run:
   ```bash
   python agent.py
   ```
5. Open `http://127.0.0.1:8765`. The sidebar shows "Local AI ready" when Ollama and the model are found. Without them, rule-based and manual journals still work.
6. To try a full cycle, open Batch import and load the sample file, or import `sample_full_cycle.csv`.

Journals stay in the browser profile under the same storage key as version 1, so existing journals and backup files carry over.

## Running the demo locally

```bash
python -m http.server 8000 --directory docs
```

Then open `http://127.0.0.1:8000`.

## Deploying the demo

The demo is static files in `docs/`. In the repository on GitHub, go to Settings, then Pages, choose "Deploy from a branch", select the `main` branch and the `/docs` folder, and save. The demo is then served at `https://dalaluraifej.github.io/Ledger-Desk-AI-Accounting-Agent/`.

## How it works

```mermaid
flowchart LR
    A[Description, rule or spreadsheet] --> B{Drafting}
    B -->|Local app| C[Qwen3:4b via Ollama]
    B -->|Demo| D[Keyword rules, not AI]
    B --> E[Transaction rules or manual entry]
    C --> F[Validation]
    D --> F
    E --> F
    F --> G[Approval queue]
    G -->|Approve| H[Journal]
    G -->|Reject| G
    H --> I[Ledger, trial balance, statements]
    H --> J[Review flags]
    I --> K[Excel and CSV export]
    H -->|Correction| L[Reversing entry] --> H
```

One interface (`docs/assets/app.js`) serves both versions. A small adapter sends drafting, validation, reports, import and export to the Python server in the local app and to `engine.js` in the demo. Amounts are exact in both: Python uses `Decimal`, and the JavaScript engine works in whole halalas with `BigInt`.

When the local model drafts a customer collection, the server also builds the entry from an independent rule and rejects AI output that disagrees. AI drafts must balance and equal the amount entered, and the model gets one retry before the app asks for a clearer description.

## Project structure

```
agent.py                 Local server, chart of accounts, rules, Ollama drafting, validation
reports.py               Ledger, trial balance, statements, review flags, Excel workbook
batch_import.py          CSV and XLSX transaction import
index.html               Local app page (loads the shared interface from docs/assets)
docs/index.html          Browser demo page
docs/assets/app.js       Interface shared by both versions
docs/assets/engine.js    JavaScript port of the accounting engine for the demo
docs/assets/styles.css   Styles, light and dark themes
docs/assets/sample-data.js   Fictional sample books for the demo
docs/assets/fonts/       Hanken Grotesk and Newsreader (SIL Open Font License)
docs/samples/            Sample import files
tools/build_demo_data.py Builds and checks the sample books
test_*.py, tests/        Automated tests
Demo_Accounting_Reports.xlsx   Workbook exported from a real local session in version 1
```

## Tests

```bash
python -m unittest -v
```

26 tests: the original 18 for validation, mocked AI responses, batch import, reports, reversals and Excel export; six that compare the Python and JavaScript engines (they need Node.js 18 or later and skip without it); and two for the static file routes.

`tests/e2e/ui_flow.py` is an optional browser test (Playwright) that clicks through every screen: drafting, editing, approval, rejection, duplicate warnings, batch import, reversal, filters, exports, themes, backup and restore, and the phone layout. It checks the figures on screen against the Python engine and opens the exported workbook. It passes in both modes (72 checks in the demo, 66 in the local app).

## Limitations

- This is an educational prototype, not an ERP system and not IFRS-compliant reporting. Statements are management reports.
- AI drafts can be wrong even when they balance. The version 1 workbook includes a real example: an owner contribution drafted with the sides swapped, its reversal and the corrected entry.
- The demo's keyword rules handle common single-purpose descriptions and one split-payment pattern. They refuse refunds, discounts, VAT and negations rather than guess.
- VAT, inventory costing, depreciation schedules and closing entries are not calculated. Profit stays in "cumulative unclosed earnings".
- Cash flow categories are inferred where possible. Supplier payments and other mixed entries need a category set by hand.
- Data lives in one browser profile with no user accounts, so the approver and preparer are the same person. Keep JSON backups.
- The duplicate check can flag legitimate repeats, such as a reversal followed by a corrected entry.
- Exports contain values, not live spreadsheet formulas.

## Skills demonstrated

Double-entry bookkeeping, financial statement preparation, internal controls (approval, validation, reversal, reconciliation, exception review), AI-assisted workflow design with human oversight, Python and JavaScript, spreadsheet import and export, automated testing.
