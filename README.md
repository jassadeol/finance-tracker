# Meridian — Personal Wealth Console

A calm, single‑user personal finance dashboard. Upload your monthly **credit card / checking / savings** statements (PDF or CSV), and Meridian extracts and categorizes every transaction **100% locally** — no AI service, no account, no subscription, no credits. Track income, allocate your budget with a color‑coded slider, drill into spending subcategories, watch your debt, consolidate scattered investments, project your net worth 1–30 years out, and march toward a $1M retirement goal.

> 🔒 **Privacy first.** Your financial statements are **never sent to any external service or database.** Uploaded files are parsed in a temporary file that is **deleted immediately** after reading; only the extracted transactions are saved to your **local MongoDB**. All processing happens on your machine.

---

## ✨ Features

- **Free local statement parsing** — CSV (pandas) and PDF (pdfplumber) with a rule‑based categorizer. No LLM/AI, no API keys.
- **Smart re‑categorization** — move a transaction (e.g. *Williams Café* from Gas → Coffee) and the app remembers that merchant and retroactively fixes matching transactions.
- **Color‑coded budget slider** — drag to allocate income across Savings / Investment / Expenses / Spending (auto‑sums to 100%).
- **Spending breakdown + drill‑down** — pie + subcategory list; click a subcategory to open a transaction spreadsheet (date, merchant, amount).
- **Period toggles** — view Daily / Weekly / Monthly / Annual / All.
- **Manual entry** — add a transaction by hand anytime.
- **Debt tracker** — student loans, cards, payoff progress.
- **Consolidated investments** — multiple platforms, monthly contributions, and an **uninvested‑cash alert**.
- **Projections** — Savings / Investments / Debt / Net Worth trend lines at 1, 5, 10, 20, 30 years.
- **Retirement goal** — progress toward $1,000,000 with editable assumptions.

---

## 🧱 Tech Stack

| Layer     | Technology |
|-----------|------------|
| Frontend  | React 19, React Router, Tailwind CSS, shadcn/ui, Recharts, lucide‑react |
| Backend   | FastAPI (Python 3.11), Motor (async MongoDB), pandas, pdfplumber |
| Database  | MongoDB (local) |

---

## 📋 Prerequisites

Install these on your computer first:

- **Node.js** 18+ and **Yarn** (`npm install -g yarn`)
- **Python** 3.11+
- **MongoDB** 6+ running locally (`mongodb://localhost:27017`)
  - macOS: `brew install mongodb-community && brew services start mongodb-community`
  - Ubuntu: follow the official MongoDB apt guide, then `sudo systemctl start mongod`
  - Windows: install MongoDB Community Server and run it as a service
  - Or use Docker: `docker run -d -p 27017:27017 --name mongo mongo:6`

---

## 🚀 Run Locally

Clone the repo, then set up the two services.

### 1) Backend (FastAPI)

```bash
cd backend

# create & activate a virtual environment
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# install dependencies
pip install -r requirements.txt

# create your env file
cp .env.example .env               # Windows: copy .env.example .env

# start the API on port 8001
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

The API is now at `http://localhost:8001` (all routes are prefixed with `/api`).

### 2) Frontend (React)

In a **new terminal**:

```bash
cd frontend

# install dependencies
yarn install

# create your env file (points the app at your local backend)
cp .env.example .env               # Windows: copy .env.example .env

# start the dev server on port 3000
yarn start
```

Open **http://localhost:3000** in your browser.

---

## 🔧 Environment Variables

### `backend/.env`
```
MONGO_URL="mongodb://localhost:27017"
DB_NAME="meridian"
CORS_ORIGINS="http://localhost:3000"
```

### `frontend/.env`
```
REACT_APP_BACKEND_URL=http://localhost:8001
```

> No third‑party / LLM keys are required — statement parsing is fully local.

---

## 📁 Project Structure

```
.
├── backend/
│   ├── server.py            # FastAPI app: routes, local CSV/PDF parsers, categorizer
│   ├── requirements.txt
│   └── .env.example
├── frontend/
│   ├── src/
│   │   ├── App.js
│   │   ├── lib/api.js       # axios + REACT_APP_BACKEND_URL
│   │   └── components/      # Dashboard, BudgetSlider, UploadStatement,
│   │       │                # SpendingBreakdown, TransactionDrawer, AddTransaction,
│   │       │                # DebtTracker, Investments, Projections, Retirement
│   │       └── ui/          # shadcn/ui primitives
│   ├── package.json
│   └── .env.example
└── README.md
```

---

## 📤 Uploading a Statement

1. Export a **CSV** from your bank/credit card (most reliable) or grab a **PDF** statement.
2. On the **Overview** tab, pick the account type (checking / credit / savings) and drop the file in **Monthly Data Load**.
3. Transactions are extracted, auto‑categorized, and added to your dashboard. Re‑categorize any row from the spending drill‑down — the app learns it for next time.

> **Tip:** A clean CSV with `Date`, `Description`, and `Amount` columns parses most accurately. PDF parsing is heuristic; if a PDF doesn't import well, export a CSV.

---

## 🔌 API Reference (selected)

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST   | `/api/upload-statement?account=` | Parse & import a PDF/CSV (local only) |
| GET    | `/api/transactions` | List/filter transactions |
| POST   | `/api/transactions` | Add a manual transaction |
| PATCH  | `/api/transactions/{id}` | Re‑categorize (+ learn merchant rule) |
| GET    | `/api/summary?period=` | Spending aggregates by category/subcategory |
| GET/PUT| `/api/budget` | Budget allocation |
| CRUD   | `/api/debts`, `/api/investments` | Debt & investment tracking |
| GET    | `/api/projections` | 1–30 year projections |
| GET    | `/api/dashboard?period=` | Net worth & KPI summary |
| GET/PUT| `/api/settings` | Retirement goal & return assumptions |

---

## 🛡️ Data & Security Notes

- Statements are processed **in memory / temp file only** and the temp file is removed right after parsing.
- Only structured transaction records (date, merchant, amount, category) live in your **local MongoDB** — never the original document.
- No external APIs are contacted during parsing or categorization.
- This is a **single‑user** app with no authentication by design; run it on your own machine.

---

## 📝 License

Personal use. Add a license of your choice before publishing.
