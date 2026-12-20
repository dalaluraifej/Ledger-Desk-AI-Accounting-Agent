# Ledger Desk | Local AI Accounting Assistant

An accounting portfolio project by **Dalal Aluraifej** exploring how local generative AI and rule-based automation can support bookkeeping, financial reporting, and review controls.

Ledger Desk turns plain-language transactions into proposed double-entry journals. A user reviews and approves each journal before it is included in the ledger and financial reports. AI inference runs locally through Ollama and Qwen3:4b, without a paid cloud API.

## Features

- Journal drafting from natural-language descriptions, predefined transaction rules, or manual entries.
- Compound entries, adjusting entries, account validation, and debit/credit balance checks.
- Batch import of Excel (.xlsx) and CSV transaction files (up to 100 rows).
- General ledger, trial balance, income statement, balance sheet, and direct cash-flow summary.
- Possible duplicate journal warnings, unusual balance checks, and manual reversal workflow.
- Excel export with nine report worksheets, plus JSON backup and restore.

## How it works

```mermaid
flowchart LR
    A[Transaction or Excel file] --> B[Local AI or rules]
    B --> C[Draft and validation]
    C --> D[Human review]
    D -->|Approve| E[Journal and ledger]
    E --> F[Financial reports]
    E --> G[Review flags]
    F --> H[Excel export]
```

## Technology

Python (standard library), HTML, CSS, JavaScript, Ollama, Qwen3:4b, browser localStorage, and Office Open XML (.xlsx). The application runs on localhost; no external accounting platform is connected.

## Run locally

1. Install Python 3.10 or later.
2. For the local AI option, install Ollama and download the model:
   ```bash
   ollama pull qwen3:4b
   ```
3. Download or clone this repository and open its folder.
4. On Windows, double-click `START_WINDOWS.bat`. Alternatively:
   ```bash
   python agent.py
   ```
5. Open `http://127.0.0.1:8765`. If AI is unavailable, the rules and manual modes remain usable.
6. Try `sample_full_cycle.csv` in a fresh ledger. Review each draft before approving.

## Demonstration and validation

[View the exported Excel report](Demo_Accounting_Reports.xlsx) from a real local test session using fictional transaction data.

| Validation item | Observed result |
| --- | ---: |
| Approved journals (including a reversal) | 7 |
| Exported report worksheets | 9 |
| Trial balance — debits | SAR 330,000 |
| Trial balance — credits | SAR 330,000 |
| Closing cash | SAR 165,000 |
| Assets (net of flagged receivable balance) | SAR 315,000 |
| Liabilities + equity | SAR 315,000 |
| Balance sheet difference | SAR 0 |
| Cash flow reconciliation difference | SAR 0 |

The test deliberately retained the accounting history of an incorrect AI journal for an owner contribution, its reversing entry, and the corrected journal. This demonstrates why human approval is essential even when an entry balances. The report also flags a credit balance in accounts receivable from a collection without an existing receivable balance and a potential duplicate between the reversal and corrected journal. These are review observations, not proof of fraud or accounting error.

Automated tests: run `python -m unittest -v`. The project includes 18 tests covering validation, mocked AI responses, batch import, reporting, reversal arithmetic, and Excel export.

## File structure

- `agent.py` — local Python server, journal drafting, and validation
- `batch_import.py` — transaction spreadsheet import
- `reports.py` — report calculations and Excel workbook generation
- `index.html` — browser interface
- `sample_full_cycle.csv`, `sample_transactions.csv` — fictional example transactions
- `Demo_Accounting_Reports.xlsx` — actual exported demonstration report
- `test_*.py` — automated tests

## Limitations

This is an educational prototype, not an ERP or an IFRS-compliant production accounting system. AI-generated accounts must be reviewed. Cash-flow classifications are provisional and sometimes require manual adjustment. VAT, inventory costing, and depreciation schedules are not automatically calculated. Journals are stored in the browser, not a secured multi-user database; retain JSON backups. The duplicate check can flag legitimate reversals and corrected entries. Reports assume an unclosed ledger and are exported as values, not live spreadsheet formulas.

## Skills demonstrated

Double-entry bookkeeping · Financial statement preparation · Accounting controls · AI-assisted workflow design · Python-based automation · Excel reporting · Testing and reconciliation
## Application Screenshots

### Dashboard
![Dashboard](Dashboard.png)

### AI Journal Entry
![AI Journal Entry](AI_Journal_Entry.png)

### Financial Reports
![Financial Reports](Financial_Reports.png)
