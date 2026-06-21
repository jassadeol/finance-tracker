# Meridian — Personal Wealth Console (PRD)

## Original Problem Statement
Single-user personal finance dashboard. Monitor biweekly income (~$2600), upload monthly credit/checking/savings statements (PDF/CSV) that get AI-parsed & auto-categorized. Color-coded budget allocation slider (Savings 30-40%, Investment ~10%, Expenses ~20%, Spending rest). Spending broken into subcategories (coffee, gas, groceries) with drill-down transaction spreadsheets. Smart re-categorization that learns merchant→category mappings. Daily/weekly/monthly/annual views. Debt tracker (student loans). Long-term projections (savings/investments/debt/net worth at 1/5/10/20/30 yrs). Consolidated investments across platforms with uninvested-cash alerts. Retirement $1M goal.

## Architecture
- FastAPI + MongoDB backend, React frontend. No auth (single-user).
- AI: Gemini (gemini-2.5-flash) via EMERGENT_LLM_KEY using emergentintegrations FileContentWithMimeType to parse PDF/CSV statements into structured transactions.
- Design: "Organic & Earthy" light theme (sage/slate/terracotta/ochre), Work Sans + IBM Plex Sans/Mono.

## User Persona
Working professional, biweekly pay, scattered small investments, student-loan debt, wants a calm consolidated view + long-term outlook.

## Implemented (2026-06-21)
- Statement upload → AI extraction + auto-categorization (PDF/CSV) — VERIFIED working with Gemini.
- Color-coded 4-segment draggable budget allocation slider + monthly income, persisted.
- Spending breakdown (pie + subcategory rows) with drill-down drawer (transaction table).
- Re-categorization with merchant-rule learning + retroactive apply.
- Debt tracker (CRUD, paid-off progress bar).
- Investments (CRUD across platforms, inline edit, uninvested-cash alert).
- Projections (area chart + horizon cards for 1/5/10/20/30 yrs, line toggles).
- Retirement $1M progress + assumptions settings.
- Net worth + summary KPI cards.
- All endpoints tested: 100% backend (10/10), all critical frontend flows pass.

## Backlog / Next
- P1: Period filters (daily/weekly/monthly/annual toggles) on spending & cash-flow — backend currently aggregates all loaded data.
- P1: Manual transaction add UI (endpoint exists).
- P2: Recategorize via single update_many (perf at scale).
- P2: Investment contribution-vs-uninvested prediction insights.
- P2: Statement history list & de-dup on re-upload.
