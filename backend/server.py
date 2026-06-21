from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException, Body
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import json
import logging
import tempfile
import uuid
from pathlib import Path
from pydantic import BaseModel, Field
from typing import List, Optional
from datetime import datetime, timezone

import re
import pdfplumber
import pandas as pd
from io import StringIO
from datetime import timedelta

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI()
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

# ---------------- Models ----------------
DEFAULT_CATEGORIES = {
    "Income": ["Salary", "Other Income"],
    "Spending": ["Coffee", "Gas", "Groceries", "Dining", "Shopping", "Entertainment", "Subscriptions", "Other"],
    "Expenses": ["Rent", "Utilities", "Insurance", "Phone", "Transport"],
    "Savings": ["Transfer to Savings"],
    "Investment": ["Transfer to Investment"],
    "Debt": ["Loan Payment", "Credit Card Payment"],
}


def now_iso():
    return datetime.now(timezone.utc).isoformat()


class Transaction(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    date: str
    description: str
    merchant: str = ""
    amount: float
    type: str = "expense"  # income | expense
    category: str = "Spending"
    subcategory: str = "Other"
    account: str = "checking"
    source: str = "manual"
    created_at: str = Field(default_factory=now_iso)


class RecategorizeInput(BaseModel):
    category: str
    subcategory: str
    apply_to_merchant: bool = True


class BudgetCategory(BaseModel):
    name: str
    color: str = "#84A98C"
    target_pct: float = 0.0


class BudgetConfig(BaseModel):
    monthly_income: float = 5200.0
    categories: List[BudgetCategory] = []


DEFAULT_BUDGET_CATEGORIES = [
    {"name": "Savings", "color": "#84A98C", "target_pct": 35.0},
    {"name": "Investment", "color": "#3D5A80", "target_pct": 10.0},
    {"name": "Expenses", "color": "#E07A5F", "target_pct": 20.0},
    {"name": "Spending", "color": "#F4A261", "target_pct": 35.0},
]


class Recurring(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    amount: float
    type: str = "expense"  # income | expense
    category: str = "Expenses"
    subcategory: str = "Rent"
    frequency: str = "monthly"  # monthly | one-time
    created_at: str = Field(default_factory=now_iso)


class SavedView(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    categories: List[str] = []


class Debt(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    name: str
    balance: float
    original_amount: float = 0.0
    interest_rate: float = 0.0
    monthly_payment: float = 0.0
    created_at: str = Field(default_factory=now_iso)


class Investment(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4()))
    platform: str
    name: str = ""
    value: float = 0.0
    monthly_contribution: float = 0.0
    uninvested_cash: float = 0.0
    last_updated: str = Field(default_factory=now_iso)


class Settings(BaseModel):
    retirement_goal: float = 1000000.0
    current_savings: float = 0.0
    savings_return: float = 4.0
    investment_return: float = 7.0


# ---------------- Helpers ----------------
async def get_settings_doc():
    doc = await db.settings.find_one({"_id": "main"})
    if not doc:
        s = Settings().model_dump()
        s["_id"] = "main"
        await db.settings.insert_one(s)
        return s
    return doc


async def get_config_doc():
    doc = await db.config.find_one({"_id": "main"})
    if not doc:
        doc = {"_id": "main", "transaction_categories": DEFAULT_CATEGORIES}
        await db.config.insert_one(doc)
    return doc


async def apply_merchant_rules(txns: List[dict]):
    rules = await db.merchant_rules.find({}, {"_id": 0}).to_list(1000)
    for t in txns:
        desc = (t.get("description", "") + " " + t.get("merchant", "")).lower()
        for r in rules:
            if r["keyword"].lower() in desc:
                t["category"] = r["category"]
                t["subcategory"] = r["subcategory"]
                break
    return txns


def period_start(period):
    if not period or period == "all":
        return None
    now = datetime.now(timezone.utc)
    if period == "daily":
        return now.replace(hour=0, minute=0, second=0, microsecond=0)
    if period == "weekly":
        return now - timedelta(days=7)
    if period == "monthly":
        return now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    if period == "annual":
        return now.replace(month=1, day=1, hour=0, minute=0, second=0, microsecond=0)
    return None


def filter_by_period(txns, period):
    start = period_start(period)
    if start is None:
        return txns
    sd = start.date()
    out = []
    for t in txns:
        dt = pd.to_datetime(t.get("date"), errors="coerce")
        if pd.isna(dt) or dt.date() >= sd:
            out.append(t)
    return out


# ---------------- Free local statement parsing (no AI, no account) ----------------
# Keyword rules: (keywords, category, subcategory). First match wins.
CATEGORY_RULES = [
    (["payroll", "salary", "paycheck", "direct dep", "direct deposit", "payout"], "Income", "Salary"),
    (["interest paid", "dividend", "refund", "reimburse", "cashback", "e-transfer received"], "Income", "Other Income"),
    (["student loan", "loan pmt", "loan payment", "osap", "sallie", "nelnet"], "Debt", "Loan Payment"),
    (["credit card payment", "card payment", "payment - thank you", "payment thank you", "autopay"], "Debt", "Credit Card Payment"),
    (["transfer to savings", "to savings", "savings deposit"], "Savings", "Transfer to Savings"),
    (["wealthsimple", "questrade", "robinhood", "vanguard", "fidelity", "to investment", "brokerage"], "Investment", "Transfer to Investment"),
    (["starbucks", "tim horton", "coffee", "cafe", "café", "espresso", "williams", "dunkin", "second cup"], "Spending", "Coffee"),
    (["petro", "shell", "esso", "chevron", "exxon", "gas ", "fuel", "bp ", "mobil", "husky"], "Spending", "Gas"),
    (["loblaws", "whole foods", "walmart", "costco", "safeway", "supermarket", "trader joe", "aldi", "grocery", "groceries", "no frills", "metro grocery", "sobeys", "kroger"], "Spending", "Groceries"),
    (["uber eats", "doordash", "grubhub", "skip the dishes", "restaurant", "mcdonald", "pizza", "olive garden", "chipotle", "diner", "bar ", "pub ", "kitchen", "sushi", "burger", "dinner"], "Spending", "Dining"),
    (["netflix", "spotify", "hulu", "disney", "prime video", "apple.com/bill", "youtube premium", "subscription", "patreon"], "Spending", "Subscriptions"),
    (["amazon", "target", "best buy", "walmart.com", "ebay", "etsy", "shop", "store", "ikea", "the bay"], "Spending", "Shopping"),
    (["cinema", "movie", "theatre", "theater", "steam", "playstation", "xbox", "concert", "spotify", "ticketmaster"], "Spending", "Entertainment"),
    (["rent", "landlord", "property mgmt", "apartment"], "Expenses", "Rent"),
    (["hydro", "electric", "water bill", "utility", "enbridge", "gas bill", "energy"], "Expenses", "Utilities"),
    (["rogers", "bell ", "telus", "at&t", "verizon", "t-mobile", "fido", "koodo", "phone bill"], "Expenses", "Phone"),
    (["insurance", "geico", "allstate", "intact", "sunlife", "manulife"], "Expenses", "Insurance"),
    (["uber", "lyft", "transit", "parking", "ttc", "metro card", "go transit", "presto", "via rail"], "Expenses", "Transport"),
]

INCOME_KEYWORDS = ["payroll", "salary", "paycheck", "direct dep", "direct deposit", "deposit",
                   "interest paid", "dividend", "refund", "reimburse", "cashback", "e-transfer received", "payout"]


def categorize(text: str):
    t = (text or "").lower()
    for kws, cat, sub in CATEGORY_RULES:
        for kw in kws:
            if kw in t:
                return cat, sub
    return "Uncategorized", "Needs Review"


def clean_merchant(desc: str):
    if not desc:
        return ""
    m = re.sub(r'[0-9#*]+', ' ', desc)
    m = re.sub(r'\b(POS|PURCHASE|DEBIT|VISA|MASTERCARD|PAYMENT|WWW|COM|INC|LTD)\b', '', m, flags=re.I)
    m = re.sub(r'\s{2,}', ' ', m).strip(" -.,*")
    return (m.title()[:40] if m else desc.strip()[:40])


def parse_amount(val):
    if val is None:
        return None
    s = str(val).replace('$', '').replace(',', '').strip()
    if s == '' or s.lower() == 'nan':
        return None
    neg = False
    if s.startswith('(') and s.endswith(')'):
        neg, s = True, s[1:-1]
    if s.endswith('-'):
        neg, s = True, s[:-1]
    if s.startswith('-'):
        neg, s = True, s[1:]
    try:
        f = float(s)
    except ValueError:
        return None
    return -f if neg else f


def norm_date(s):
    try:
        dt = pd.to_datetime(s, errors='coerce', dayfirst=False)
        return dt.strftime('%Y-%m-%d') if pd.notna(dt) else str(s)
    except Exception:
        return str(s)


def build_txn(date, desc, raw, account, source, expense_when_negative):
    is_income_text = any(k in (desc or "").lower() for k in INCOME_KEYWORDS)
    if expense_when_negative:
        ttype = "expense" if raw < 0 else "income"
    else:
        ttype = "expense" if raw > 0 else "income"
    if is_income_text:
        ttype = "income"
    if ttype == "income":
        cat, sub = ("Income", "Salary") if any(k in (desc or "").lower() for k in ["payroll", "salary", "paycheck"]) else ("Income", "Other Income")
    else:
        cat, sub = categorize(desc)
    return Transaction(
        date=norm_date(date), description=str(desc)[:120], merchant=clean_merchant(desc),
        amount=round(abs(raw), 2), type=ttype, category=cat, subcategory=sub,
        account=account, source=source,
    ).model_dump()


def parse_csv(content: bytes, account: str, source: str):
    df = pd.read_csv(StringIO(content.decode('utf-8', errors='ignore')))
    df.columns = [str(c) for c in df.columns]
    low = {c.lower().strip(): c for c in df.columns}

    def find(keys):
        for k in low:
            if any(x in k for x in keys):
                return low[k]
        return None

    date_col = find(['date', 'posted', 'transaction date'])
    desc_col = find(['description', 'narration', 'detail', 'payee', 'name', 'memo', 'merchant', 'transaction'])
    amt_col = find(['amount', 'amt', 'value'])
    debit_col = find(['debit', 'withdraw', 'paid out'])
    credit_col = find(['credit', 'deposit', 'paid in'])

    rows = []
    for _, row in df.iterrows():
        desc = str(row[desc_col]) if desc_col else ''
        raw = None
        if amt_col is not None and pd.notna(row.get(amt_col)):
            raw = parse_amount(row[amt_col])
        if raw is None and (debit_col or credit_col):
            d = parse_amount(row[debit_col]) if debit_col and pd.notna(row.get(debit_col)) else 0
            c = parse_amount(row[credit_col]) if credit_col and pd.notna(row.get(credit_col)) else 0
            raw = (c or 0) - abs(d or 0)
        if raw is None or raw == 0:
            continue
        date = row[date_col] if date_col else ''
        rows.append((date, desc, raw))

    expense_when_negative = _detect_expense_sign(rows)
    return [build_txn(d, ds, r, account, source, expense_when_negative) for d, ds, r in rows]


def _detect_expense_sign(rows):
    # The bulk of any statement is purchases/expenses; the majority sign is the expense sign.
    pos = sum(1 for _, _, r in rows if r > 0)
    neg = sum(1 for _, _, r in rows if r < 0)
    return neg >= pos


def parse_pdf(path: str, account: str, source: str):
    with pdfplumber.open(path) as pdf:
        text = '\n'.join((p.extract_text() or '') for p in pdf.pages)
    amt_re = re.compile(r'-?\$?\(?\d[\d,]*\.\d{2}\)?-?')
    date_re = re.compile(r'(\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4}|[A-Z][a-z]{2}\.?\s+\d{1,2})')
    rows = []
    for line in text.split('\n'):
        dm = date_re.search(line)
        amts = amt_re.findall(line)
        if not dm or not amts:
            continue
        raw = parse_amount(amts[-1])
        if raw is None or raw == 0:
            continue
        desc = line[dm.end():]
        desc = amt_re.sub('', desc).strip(" -.,*")
        if not desc:
            desc = line.strip()
        rows.append((dm.group(0), desc, raw))
    expense_when_negative = _detect_expense_sign(rows)
    return [build_txn(d, ds, r, account, source, expense_when_negative) for d, ds, r in rows]


# ---------------- Routes ----------------
@api_router.get("/")
async def root():
    return {"message": "Finance Dashboard API"}


@api_router.post("/upload-statement")
async def upload_statement(file: UploadFile = File(...), account: str = "checking"):
    suffix = Path(file.filename).suffix.lower()
    content = await file.read()

    if suffix in (".csv", ".txt"):
        try:
            txns = parse_csv(content, account, file.filename)
        except Exception as e:
            logger.error(f"CSV parse error: {e}")
            raise HTTPException(status_code=422, detail="Could not read this CSV. Ensure it has Date, Description and Amount columns.")
    elif suffix == ".pdf":
        with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
            tmp.write(content)
            tmp_path = tmp.name
        try:
            txns = parse_pdf(tmp_path, account, file.filename)
        except Exception as e:
            logger.error(f"PDF parse error: {e}")
            raise HTTPException(status_code=422, detail="Could not extract transactions from this PDF. A CSV export usually works best.")
        finally:
            os.unlink(tmp_path)
    else:
        raise HTTPException(status_code=400, detail="Upload a PDF or CSV file.")

    if not txns:
        raise HTTPException(status_code=422, detail="No transactions found. For PDFs, a CSV export is more reliable.")

    txns = await apply_merchant_rules(txns)
    await db.transactions.insert_many([dict(t) for t in txns])
    return {"count": len(txns), "transactions": txns}


@api_router.get("/transactions")
async def get_transactions(category: Optional[str] = None, subcategory: Optional[str] = None,
                           type: Optional[str] = None, period: Optional[str] = None):
    q = {}
    if category:
        q["category"] = category
    if subcategory:
        q["subcategory"] = subcategory
    if type:
        q["type"] = type
    txns = await db.transactions.find(q, {"_id": 0}).sort("date", -1).to_list(5000)
    return filter_by_period(txns, period)


@api_router.post("/transactions")
async def create_transaction(t: Transaction):
    doc = t.model_dump()
    await db.transactions.insert_one(dict(doc))
    return doc


@api_router.patch("/transactions/{txn_id}")
async def recategorize(txn_id: str, body: RecategorizeInput):
    txn = await db.transactions.find_one({"id": txn_id}, {"_id": 0})
    if not txn:
        raise HTTPException(status_code=404, detail="Transaction not found")
    await db.transactions.update_one(
        {"id": txn_id}, {"$set": {"category": body.category, "subcategory": body.subcategory}}
    )
    if body.apply_to_merchant:
        keyword = (txn.get("merchant") or txn.get("description") or "").strip()
        if keyword:
            await db.merchant_rules.update_one(
                {"keyword": keyword},
                {"$set": {"keyword": keyword, "category": body.category, "subcategory": body.subcategory}},
                upsert=True,
            )
            # retroactively apply to similar transactions
            similar = await db.transactions.find({}, {"_id": 0}).to_list(5000)
            for s in similar:
                desc = (s.get("description", "") + " " + s.get("merchant", "")).lower()
                if keyword.lower() in desc:
                    await db.transactions.update_one(
                        {"id": s["id"]},
                        {"$set": {"category": body.category, "subcategory": body.subcategory}},
                    )
    return {"status": "ok"}


@api_router.delete("/transactions/{txn_id}")
async def delete_transaction(txn_id: str):
    await db.transactions.delete_one({"id": txn_id})
    return {"status": "ok"}


@api_router.get("/summary")
async def summary(period: Optional[str] = None):
    txns = await db.transactions.find({}, {"_id": 0}).to_list(5000)
    txns = filter_by_period(txns, period)
    income = sum(t["amount"] for t in txns if t["type"] == "income")
    by_cat = {}
    by_sub = {}
    for t in txns:
        if t["type"] == "income":
            continue
        by_cat[t["category"]] = by_cat.get(t["category"], 0) + t["amount"]
        key = f'{t["category"]}|{t["subcategory"]}'
        by_sub[key] = by_sub.get(key, 0) + t["amount"]
    spending = sum(t["amount"] for t in txns if t["type"] == "expense")
    subcats = [{"category": k.split("|")[0], "subcategory": k.split("|")[1], "total": round(v, 2)}
               for k, v in sorted(by_sub.items(), key=lambda x: -x[1])]
    return {
        "total_income": round(income, 2),
        "total_spending": round(spending, 2),
        "net": round(income - spending, 2),
        "by_category": [{"category": k, "total": round(v, 2)} for k, v in sorted(by_cat.items(), key=lambda x: -x[1])],
        "by_subcategory": subcats,
        "transaction_count": len(txns),
    }


@api_router.get("/budget")
async def get_budget():
    doc = await db.budget.find_one({"_id": "main"}, {"_id": 0})
    if not doc or "categories" not in doc:
        income = (doc or {}).get("monthly_income", 5200.0)
        b = {"monthly_income": income, "categories": [dict(c) for c in DEFAULT_BUDGET_CATEGORIES]}
        await db.budget.replace_one({"_id": "main"}, {"_id": "main", **b}, upsert=True)
        return b
    return doc


@api_router.put("/budget")
async def update_budget(b: BudgetConfig):
    await db.budget.replace_one({"_id": "main"}, {"_id": "main", **b.model_dump()}, upsert=True)
    return b.model_dump()


@api_router.get("/budget/actual")
async def budget_actual(period: Optional[str] = None):
    budget = await get_budget()
    cat_names = [c["name"] for c in budget["categories"]]
    colors = {c["name"]: c["color"] for c in budget["categories"]}
    txns = await db.transactions.find({}, {"_id": 0}).to_list(5000)
    txns = filter_by_period(txns, period)
    totals = {n: 0.0 for n in cat_names}
    other = 0.0
    for t in txns:
        if t["type"] == "income":
            continue
        c = t["category"]
        if c in totals:
            totals[c] += t["amount"]
        else:
            other += t["amount"]
    total = sum(totals.values()) + other
    result = [{"name": n, "amount": round(totals[n], 2),
               "pct": round(totals[n] / total * 100, 1) if total else 0, "color": colors[n]} for n in cat_names]
    if other > 0:
        result.append({"name": "Other", "amount": round(other, 2),
                       "pct": round(other / total * 100, 1) if total else 0, "color": "#A8A29E"})
    return {"categories": result, "total": round(total, 2)}


@api_router.get("/debts")
async def get_debts():
    return await db.debts.find({}, {"_id": 0}).to_list(1000)


@api_router.post("/debts")
async def add_debt(d: Debt):
    doc = d.model_dump()
    await db.debts.insert_one(dict(doc))
    return doc


@api_router.put("/debts/{debt_id}")
async def update_debt(debt_id: str, d: Debt):
    doc = d.model_dump()
    doc["id"] = debt_id
    await db.debts.update_one({"id": debt_id}, {"$set": doc}, upsert=True)
    return doc


@api_router.delete("/debts/{debt_id}")
async def delete_debt(debt_id: str):
    await db.debts.delete_one({"id": debt_id})
    return {"status": "ok"}


@api_router.get("/investments")
async def get_investments():
    return await db.investments.find({}, {"_id": 0}).to_list(1000)


@api_router.post("/investments")
async def add_investment(inv: Investment):
    doc = inv.model_dump()
    await db.investments.insert_one(dict(doc))
    return doc


@api_router.put("/investments/{inv_id}")
async def update_investment(inv_id: str, inv: Investment):
    doc = inv.model_dump()
    doc["id"] = inv_id
    doc["last_updated"] = now_iso()
    await db.investments.update_one({"id": inv_id}, {"$set": doc}, upsert=True)
    return doc


@api_router.delete("/investments/{inv_id}")
async def delete_investment(inv_id: str):
    await db.investments.delete_one({"id": inv_id})
    return {"status": "ok"}


@api_router.get("/settings")
async def get_settings():
    doc = await get_settings_doc()
    doc.pop("_id", None)
    return doc


@api_router.put("/settings")
async def update_settings(s: Settings):
    await db.settings.update_one({"_id": "main"}, {"$set": s.model_dump()}, upsert=True)
    return s.model_dump()


@api_router.get("/projections")
async def projections():
    settings = await get_settings_doc()
    budget = await get_budget()
    investments = await db.investments.find({}, {"_id": 0}).to_list(1000)
    debts = await db.debts.find({}, {"_id": 0}).to_list(1000)

    income = budget.get("monthly_income", 5200)

    def bpct(name, default):
        for c in budget.get("categories", []):
            if c["name"].lower() == name:
                return c["target_pct"]
        return default

    monthly_savings = income * bpct("savings", 35) / 100
    monthly_invest = income * bpct("investment", 10) / 100
    expenses_pct = bpct("expenses", 20)

    cur_savings = settings.get("current_savings", 0)
    cur_invest = sum(i.get("value", 0) for i in investments)
    total_debt = sum(d.get("balance", 0) for d in debts)
    monthly_debt_pay = sum(d.get("monthly_payment", 0) for d in debts)
    avg_debt_rate = (sum(d.get("interest_rate", 0) * d.get("balance", 0) for d in debts) / total_debt) if total_debt else 0

    sr = settings.get("savings_return", 4) / 100
    ir = settings.get("investment_return", 7) / 100
    dr = avg_debt_rate / 100

    years_points = [1, 2, 3, 5, 10, 20, 30]
    series = []
    for y in years_points:
        months = y * 12
        # future value of current + monthly contributions (monthly compounding)
        ms = sr / 12
        mi = ir / 12
        md = dr / 12
        sav = cur_savings * (1 + ms) ** months + (monthly_savings * (((1 + ms) ** months - 1) / ms) if ms else monthly_savings * months)
        inv = cur_invest * (1 + mi) ** months + (monthly_invest * (((1 + mi) ** months - 1) / mi) if mi else monthly_invest * months)
        debt = total_debt
        for _ in range(months):
            debt = debt * (1 + md) - monthly_debt_pay
            if debt < 0:
                debt = 0
        expenses = income * expenses_pct / 100 * 12 * y
        series.append({
            "year": y,
            "savings": round(sav, 2),
            "investments": round(inv, 2),
            "debt": round(debt, 2),
            "expenses": round(expenses, 2),
            "net_worth": round(sav + inv - debt, 2),
        })
    return {"series": series, "monthly_savings": round(monthly_savings, 2), "monthly_invest": round(monthly_invest, 2)}


@api_router.get("/dashboard")
async def dashboard(period: Optional[str] = None):
    settings = await get_settings_doc()
    investments = await db.investments.find({}, {"_id": 0}).to_list(1000)
    debts = await db.debts.find({}, {"_id": 0}).to_list(1000)
    txns = await db.transactions.find({}, {"_id": 0}).to_list(5000)
    txns = filter_by_period(txns, period)
    income = sum(t["amount"] for t in txns if t["type"] == "income")
    spending = sum(t["amount"] for t in txns if t["type"] == "expense")
    total_invest = sum(i.get("value", 0) for i in investments)
    uninvested = sum(i.get("uninvested_cash", 0) for i in investments)
    total_debt = sum(d.get("balance", 0) for d in debts)
    cur_savings = settings.get("current_savings", 0)
    net_worth = cur_savings + total_invest - total_debt
    uncategorized_count = await db.transactions.count_documents({"category": "Uncategorized"})
    return {
        "net_worth": round(net_worth, 2),
        "current_savings": round(cur_savings, 2),
        "total_investments": round(total_invest, 2),
        "uninvested_cash": round(uninvested, 2),
        "total_debt": round(total_debt, 2),
        "monthly_income": round(income, 2),
        "monthly_spending": round(spending, 2),
        "cash_flow": round(income - spending, 2),
        "uncategorized_count": uncategorized_count,
        "retirement_goal": settings.get("retirement_goal", 1000000),
        "retirement_progress": round((net_worth / settings.get("retirement_goal", 1000000)) * 100, 1) if settings.get("retirement_goal") else 0,
    }


# ---------------- Categories (transaction dropdown config) ----------------
@api_router.get("/categories")
async def get_categories():
    doc = await get_config_doc()
    return doc.get("transaction_categories", DEFAULT_CATEGORIES)


@api_router.put("/categories")
async def put_categories(body: dict = Body(...)):
    await db.config.update_one({"_id": "main"}, {"$set": {"transaction_categories": body}}, upsert=True)
    return body


# ---------------- Backlog (uncategorized review) ----------------
@api_router.get("/backlog")
async def backlog():
    txns = await db.transactions.find({"category": "Uncategorized"}, {"_id": 0}).sort("date", -1).to_list(5000)
    return {"count": len(txns), "transactions": txns}


# ---------------- Recurring & one-time income/bills ----------------
@api_router.get("/recurring")
async def get_recurring():
    return await db.recurring.find({}, {"_id": 0}).to_list(1000)


@api_router.post("/recurring")
async def add_recurring(r: Recurring):
    doc = r.model_dump()
    await db.recurring.insert_one(dict(doc))
    # immediately post a transaction for the current period
    await _post_recurring_txn(doc)
    return doc


@api_router.post("/recurring/{rid}/post")
async def post_recurring(rid: str):
    r = await db.recurring.find_one({"id": rid}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Not found")
    t = await _post_recurring_txn(r)
    return t


@api_router.delete("/recurring/{rid}")
async def del_recurring(rid: str):
    await db.recurring.delete_one({"id": rid})
    return {"status": "ok"}


async def _post_recurring_txn(r: dict):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    t = Transaction(
        date=today, description=r["name"], merchant=r["name"], amount=abs(r["amount"]),
        type=r.get("type", "expense"), category=r.get("category", "Expenses"),
        subcategory=r.get("subcategory", "Rent"), account="manual", source="recurring",
    ).model_dump()
    await db.transactions.insert_one(dict(t))
    return t


# ---------------- Saved views ----------------
@api_router.get("/views")
async def get_views():
    return await db.views.find({}, {"_id": 0}).to_list(100)


@api_router.post("/views")
async def add_view(v: SavedView):
    doc = v.model_dump()
    await db.views.insert_one(dict(doc))
    return doc


@api_router.delete("/views/{vid}")
async def del_view(vid: str):
    await db.views.delete_one({"id": vid})
    return {"status": "ok"}


app.include_router(api_router)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get('CORS_ORIGINS', '*').split(','),
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
