# Meridian — Knowledge Transfer & Project Documentation

> Prepared by the lead developer / product manager for **Meridian**, a private, local-first personal wealth console.
> This document has two parts:
> 1. **Replication Prompt** — a complete, self-contained brief to rebuild the app exactly, plus a mandate to critically close design/UX gaps.
> 2. **Client Requirements Dossier** — every technical and financial requirement the client asked for, organized for context.

---

# PART 1 — Replication Prompt

> Copy everything in this section into a capable coding agent to reproduce the application.

## Mission
Build **Meridian**, a **single-user, local-first personal finance dashboard** that ingests monthly bank/credit/savings statements, categorizes spending intelligently **without any paid AI or external service**, and gives the owner a calm, consolidated picture of budgeting, spending, debt, investments, long-term projections, and retirement progress. **Strong preference: it must run entirely on the user's own computer** (local web app), with **no financial data ever sent to any third-party or external database**.

## Non-Negotiable Principles
1. **Privacy / Local-first:** All processing is local. Uploaded statements are parsed in a temporary file that is **deleted immediately** after reading; only the extracted, structured transactions persist in a **local MongoDB**. No raw documents are stored. No external API is contacted for parsing or categorization.
2. **Zero-cost intelligence:** No LLM, no account, no subscription, no API keys for the core experience. Categorization is **deterministic and rule-based** + a **self-learning merchant memory**.
3. **Single user, no auth** (runs on the owner's machine).
4. **Calm, premium, non-generic UI** — avoid "AI slop". Earthy/organic light theme.

## Tech Stack
- **Frontend:** React 19, React Router, Tailwind CSS, shadcn/ui, Recharts, lucide-react, sonner (toasts), framer-motion optional.
- **Backend:** FastAPI (Python 3.11), Motor (async MongoDB), **pandas** (CSV parsing), **pdfplumber** (PDF text extraction).
- **DB:** MongoDB (local). All config via environment variables; backend reads `MONGO_URL`, `DB_NAME`; frontend reads `REACT_APP_BACKEND_URL`. All backend routes are prefixed `/api`.

## Design System
- **Theme:** "Organic & Earthy", light. Page bg `#F7F6F3`, cards `#FFFFFF`, never pure black/white.
- **Category color coding (consistent everywhere):** Savings `#84A98C` (sage), Investment `#3D5A80` (slate), Expenses `#E07A5F` (terracotta), Spending `#F4A261` (ochre), Uncategorized/Other `#A8A29E`.
- **Typography:** Headings = Work Sans; body = IBM Plex Sans; **all monetary values & tables = IBM Plex Mono** (tabular alignment). Right-align amounts, left-align text.
- **Components:** flat cards with 1px stone borders + subtle shadow; sticky glass nav (backdrop blur); drill-downs use a Sheet/Dialog so the dashboard context is never lost; micro-interactions on hover; respect `prefers-reduced-motion`.
- **Every interactive/important element needs a stable `data-testid`.** Required form fields show a **red asterisk**.

## Core Data Model (MongoDB collections)
- `transactions`: `{id, date(YYYY-MM-DD), description, merchant, amount(+), type(income|expense), category, subcategory, account(checking|credit|savings|manual), source, created_at}`
- `merchant_rules`: `{keyword, category, subcategory}` — learned mappings (upserted by merchant/description).
- `budget` (single doc): `{monthly_income, categories:[{name, color, target_pct}]}` — dynamic buckets summing to 100%.
- `config` (single doc): `{transaction_categories: { CategoryName: [subcategories...] }}` — powers all dropdowns.
- `debts`: `{id, name, balance, original_amount, interest_rate, monthly_payment}`
- `investments`: `{id, platform, name, value, monthly_contribution, uninvested_cash, last_updated}`
- `recurring`: `{id, name, amount, type, category, subcategory, frequency(monthly|one-time)}` — income streams & bills not on statements.
- `views`: `{id, name, categories:[...]}` — saved spending filters.
- `settings` (single doc): `{retirement_goal, current_savings, savings_return, investment_return}`

## Statement Parsing (free, local)
- Accept **CSV** and **PDF**.
- **CSV:** read with pandas; auto-detect Date / Description / Amount columns (also handle separate Debit/Credit columns). Parse amounts robustly (`$`, commas, parentheses/negatives).
- **PDF:** pdfplumber text extraction; regex each line for a date + the trailing money amount; rest of the line is the description.
- **Sign convention auto-detection:** the majority sign across a file = the expense sign (statements are mostly purchases); minority + income keywords = income. This avoids mislabeling banks vs. credit-card sign conventions.
- **Merchant cleaning:** strip digits/noise tokens, Title Case, cap length.
- **Categorization:** keyword rule table → `(category, subcategory)`. Examples: cafés/coffee→Spending/Coffee, fuel→Spending/Gas, supermarkets→Spending/Groceries, restaurants/delivery→Spending/Dining, streaming→Spending/Subscriptions, rent/utilities/phone/insurance/transport→Expenses/*, student loans→Debt/Loan Payment, paychecks→Income/Salary.
- **No match ⇒ `category="Uncategorized", subcategory="Needs Review"`** (do NOT silently dump into "Other").
- On ingest, apply stored `merchant_rules` so previously-taught merchants are auto-filed. Temp file deleted in a `finally`.

## Self-Learning Categorization
- Re-categorizing any transaction (from the drill-down or the Backlog) PATCHes it and **upserts a `merchant_rule`** keyed on its merchant/description, then **retroactively** updates all existing transactions matching that keyword. Teach once, never again.

## Features / Screens
1. **Top nav:** logo, live **Net Worth**, and a **Settings gear**.
2. **KPI cards:** Savings (cash), Investments (+ uninvested note), Total Debt, Cash Flow (In/Out) — respect the active period.
3. **Period toggle:** Day / Week / Month / Year / All — filters KPI cards, spending breakdown, and the budget "actual" bar (point-in-time balances like net worth are NOT period-filtered).
4. **Add Transaction** dialog: date, amount, description, merchant, type, account, dynamic category; red asterisks on required fields; **dialog only closes on outside-tap / X, never on a successful row action elsewhere.**
5. **Budget Allocation (dual):**
   - **Target** (the ideal): a color-coded, draggable multi-handle slider over dynamic categories, **plus manual % and $ inputs per category that rebalance to 100%**. Persisted.
   - **Actual** (reality): a second stacked bar computed from real spending in the period, with per-category **over/under vs. target** deltas.
6. **Monthly Data Load:** dashed dropzone; pick account; upload PDF/CSV; shows imported count. Copy must reassure it's local & free.
7. **Spending Breakdown:** donut by big category + scrollable subcategory rows. **Click a subcategory → Sheet** with a transaction spreadsheet (date, merchant, account, amount), inline **Recategorize** select (learns merchant), and per-row delete. **Filters:** category checkboxes + **named Saved Views** (create/apply/delete). Breakdown is **statement/transaction based** (do not auto-inject investment/debt-tab figures).
8. **Backlog tab** (with count badge): lists every "Uncategorized" transaction; assign a category once → auto-learned and removed from backlog.
9. **Debt tracker:** CRUD debts; total remaining, paid-off progress bar, monthly outflow.
10. **Investments:** CRUD across platforms; inline-editable value/contribution/uninvested; **alert when uninvested cash > 0** (money sitting idle).
11. **Projections:** area chart of Savings / Investments / Debt / Net Worth at **1, 5, 10, 20, 30 years** with toggles; horizon summary cards. Math: monthly-compounded future value of current balances + monthly contributions (savings & investment returns from settings); debt amortized down by monthly payments at blended APR.
12. **Retirement:** progress toward a **$1,000,000** goal (editable), estimated years-to-goal from the projection series, editable return assumptions.
13. **Global Settings dialog (3 tabs):**
    - **Budget Categories:** add/remove buckets, color, target % (must total 100%).
    - **Transaction Categories:** add/remove categories & subcategories (drives every dropdown).
    - **Income & Bills:** add recurring/one-time **income** (freelance, part-time, gifts) and **bills** (rent, utilities) not on statements; each **posts a transaction**; re-post and delete supported.

## API Surface (all under `/api`)
`POST /upload-statement?account=` · `GET/POST /transactions` · `PATCH /transactions/{id}` (recategorize+learn) · `DELETE /transactions/{id}` · `GET /summary?period=` · `GET/PUT /budget` · `GET /budget/actual?period=` · `GET/PUT /categories` · `GET /backlog` · `GET/POST/DELETE /recurring` + `POST /recurring/{id}/post` · `GET/POST/DELETE /views` · CRUD `/debts` · CRUD `/investments` · `GET/PUT /settings` · `GET /projections` · `GET /dashboard?period=` (includes `uncategorized_count`).

## Local Run (must be documented in README)
- MongoDB local (or Docker). Backend: venv → `pip install -r requirements.txt` → `uvicorn server:app --port 8001 --reload`. Frontend: `yarn install` → `yarn start` (port 3000) with `REACT_APP_BACKEND_URL=http://localhost:8001`. No third-party keys.

## Quality Bar
- Comprehensive `data-testid` coverage; backend covered by automated tests (parsing, period filters, recategorize-learning, backlog, recurring auto-post, CRUDs, projections). Money formatting consistent. No console errors.

## ⚠️ Now think critically — close the gaps
After replicating the above, **do not stop**. Act as a senior product engineer and proactively identify and propose (and, where low-risk, implement) improvements for gaps the original may have missed, including but not limited to:
- **Duplicate-upload / re-import protection** (statement history + de-dup so the same month isn't double-counted); a "rules applied on import" summary.
- **Recurring auto-post guard:** track `last_posted` so a monthly bill can't be accidentally posted twice; optional scheduled posting.
- **Edit existing transactions** (not just add/delete/recategorize); bulk recategorize; undo for destructive actions.
- **Server-side invariants:** enforce budget targets summing to 100% on the API, not just the UI; index `transactions.category`/`date`; replace per-row loops with `update_many`.
- **Data portability & safety:** export/backup to local JSON/CSV; import; clear-all with confirmation — all staying local.
- **Better PDF robustness** (tables, multi-line transactions) and CSV dialect/locale handling (date formats, thousands separators, currencies).
- **Trends over time** (month-over-month spend by category), anomaly flags, and budget breach alerts.
- **Accessibility** (focus traps, ARIA on custom slider/progress, keyboard drag), empty/error/loading states, and mobile layout.
- **Onboarding** for first-time empty state. 
- Question any assumption that harms clarity, privacy, or the local-first preference, and surface trade-offs explicitly.

---

# PART 2 — Client Requirements Dossier

> Verbatim intent captured and organized. This is the source-of-truth context for *why* each feature exists.

## A. Financial Context & Profile
- Paid **biweekly**, average **$2,600** per paycheck (~$5,200/mo baseline; the app treats monthly income as configurable).
- Income is **not only the 9–5**: wants to record **freelancing, part-time work, and gifts** as additional streams.
- Will provide **3 months** of statements (deliberately not 7–8 years) because lifestyle has changed; the model should reflect *current* life, not deep history.

## B. Data Load Workflow
- **Foundation load:** credit card + savings + checking statements.
- **Monthly maintenance load:** thereafter, credit card + checking statements are enough.
- **Privacy requirement (explicit):** financial statements must **not be uploaded to external databases**; copies stay **local** for now. (Drove the local-first, no-external-service architecture.)
- Cost requirement (explicit): make it **as intelligent as possible without spending a dime** → no paid AI; deterministic parsing + learned rules.

## C. Budgeting & Allocation
- A **color-coded slider** to allocate income across **~4 categories**: **Savings 30–40%**, **Investment ~10%**, **Expenses ~20%**, **Spending = the rest**.
- Must support **manual entry of percentages OR dollar amounts**, not just dragging.
- Must support **adding/removing budget categories**.
- Wants **two sliders to compare**: a **Target/ideal** allocation (what they *want* to spend monthly) **vs.** an **Actual** allocation **calculated from real spending**. (Clarified the earlier single slider "switching" confusion.)

## D. Spending, Categories & Drill-down
- Break any spending category into **subcategories** (e.g., coffee, gas, groceries).
- **Smart re-categorization:** if e.g. a *Williams Café* charge was filed under Gas, the user re-files it to Coffee and the app must **remember that this merchant always goes to that category** — **never teach it twice**.
- Transactions that **don't match a predefined category** must sit in a **backlog** for **manual review & categorization** (not silently mis-filed).
- **Add/remove categories from the dropdown** via a **global Settings** page.
- Clicking a subcategory must open an **easy-to-read, scrollable spreadsheet** (popup/dialog/second view/under-dashboard) showing **dates, source, and amounts** of those transactions.
- Spending breakdown should be **based on financial statements** (the user did **not** want investment/debt-tab payments auto-injected into the spending breakdown).
- Ability to **filter by big categories** and **save different views** using checkboxes / a modern UI element.

## E. Time Views
- View on **daily, weekly, monthly, and annual** bases.

## F. Recurring / One-time Items
- Add **one-time or recurring expenses** (e.g., rent, utilities) that **may not appear on statements**, so the picture is complete.

## G. Debt Tracking
- Track **debt** (notably **student loans** with ongoing monthly payments) to see the **big-picture** total.

## H. Long-term Projections (Trend Lines)
- Show how **savings** evolve if current lifestyle continues at **1, 5, 10, 20, and 30 years**.
- Also plot **investments, debt, and expenses** lines (not just savings).

## I. Investments
- **Do not rebuild a brokerage** — the institution already has dashboards. Instead, give a **consolidated view of small investment pockets across multiple platforms**.
- Enter data **~once a month**.
- **Predictions/insights:** e.g., consistently contributing **$50/mo** — how much is actually invested vs. transferred-but-**sitting idle**. **Alert on unused/uninvested cash**. Provide an **overall portfolio picture**.

## J. Retirement
- A dedicated section targeting a **$1,000,000** goal; "how that happens, I don't know" → app should show **progress and a realistic path/estimate**.

## K. Cross-cutting UX / Quality Requests
- Make the tracker **as intelligent as possible for free**.
- **Edit cash flow** to include multiple income streams (see A).
- **Required fields** must show a **red asterisk** before saving.
- Keep the experience **easy to read and scroll**.
- (Reported issue) Drill-down dialog must **not close on a row action** (e.g., delete) and must only close on **outside-tap or the X**; row deletes must **update the spending breakdown** values live.

## L. Operational / Deployment
- Provide a **README** and the ability to **run locally** on a personal computer.
- Preserve a deployment credit budget (~50) when scoping optional work; **defer** nice-to-haves (e.g., statement-history de-dup) if they threaten that budget.
- Local web-app preference is **high**.
