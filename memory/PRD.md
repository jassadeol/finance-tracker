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
- **FREE local statement parsing (no AI, no account/subscription/credits):** CSV via pandas, PDF via pdfplumber, rule-based keyword categorizer + auto sign-detection. Replaced the paid Gemini LLM. VERIFIED 7/7 sample CSV categorized correctly.
- Color-coded 4-segment draggable budget allocation slider + monthly income, persisted.
- Spending breakdown (pie + subcategory rows) with drill-down drawer (transaction table).
- Re-categorization with merchant-rule learning + retroactive apply.
- **Period toggles (daily/weekly/monthly/annual/all)** filtering summary cards & spending breakdown.
- **Manual Add-Transaction dialog.**
- Debt tracker, multi-platform investments w/ uninvested-cash alert, projections (1/5/10/20/30y), retirement $1M progress.
- Tests: 16/16 backend pass, all critical frontend flows pass (iteration_1 & iteration_2).

## Backlog / Next
- P2: recategorize/period filter via Mongo update_many/indexed date query (perf at scale).
- P2: statement-history list + de-dup on re-upload; surface "rules_applied" count.
- P2: investment contribution-vs-uninvested prediction insights.
