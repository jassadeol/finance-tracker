from fastapi import FastAPI, APIRouter, UploadFile, File, HTTPException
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

from emergentintegrations.llm.chat import LlmChat, UserMessage, FileContentWithMimeType

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]
EMERGENT_LLM_KEY = os.environ.get('EMERGENT_LLM_KEY')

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


class BudgetAllocation(BaseModel):
    monthly_income: float = 5200.0
    savings_pct: float = 35.0
    investment_pct: float = 10.0
    expenses_pct: float = 20.0
    spending_pct: float = 35.0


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


# ---------------- LLM statement parsing ----------------
async def parse_statement(file_path: str, mime_type: str, account_hint: str):
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"parse-{uuid.uuid4()}",
        system_message=(
            "You are a financial statement parser. Extract every transaction from the provided "
            "bank or credit card statement. Return ONLY valid JSON, no markdown."
        ),
    ).with_model("gemini", "gemini-2.5-flash")

    file_content = FileContentWithMimeType(file_path=file_path, mime_type=mime_type)

    cats = json.dumps(DEFAULT_CATEGORIES)
    prompt = (
        f"This is a {account_hint} statement. Extract all transactions.\n"
        f"For each transaction return: date (YYYY-MM-DD), description, merchant (clean name), "
        f"amount (positive number), type ('income' for money received/deposits, 'expense' for money spent), "
        f"category, subcategory.\n"
        f"Choose category & subcategory from this map: {cats}\n"
        f"Map coffee shops/cafes to Spending/Coffee, fuel to Spending/Gas, supermarkets to Spending/Groceries, "
        f"restaurants to Spending/Dining. Loan/student loan payments to Debt/Loan Payment. "
        f"Transfers to savings to Savings/Transfer to Savings. Paychecks to Income/Salary.\n"
        f'Return JSON: {{"transactions": [{{"date":"","description":"","merchant":"","amount":0,"type":"","category":"","subcategory":""}}]}}'
    )

    resp = await chat.send_message(UserMessage(text=prompt, file_contents=[file_content]))
    text = resp.strip()
    if text.startswith("```"):
        text = text.split("```")[1]
        if text.startswith("json"):
            text = text[4:]
    text = text.strip()
    try:
        data = json.loads(text)
    except Exception as e:
        logger.error(f"JSON parse failed: {e} -- {text[:300]}")
        raise HTTPException(status_code=422, detail="Could not parse statement. Please try a CSV or clearer PDF.")
    return data.get("transactions", [])


# ---------------- Routes ----------------
@api_router.get("/")
async def root():
    return {"message": "Finance Dashboard API"}


@api_router.post("/upload-statement")
async def upload_statement(file: UploadFile = File(...), account: str = "checking"):
    if not EMERGENT_LLM_KEY:
        raise HTTPException(status_code=500, detail="LLM key not configured")
    suffix = Path(file.filename).suffix.lower()
    mime_map = {".pdf": "application/pdf", ".csv": "text/csv", ".txt": "text/plain"}
    mime_type = mime_map.get(suffix)
    if not mime_type:
        raise HTTPException(status_code=400, detail="Upload a PDF or CSV file.")

    content = await file.read()
    with tempfile.NamedTemporaryFile(delete=False, suffix=suffix) as tmp:
        tmp.write(content)
        tmp_path = tmp.name

    try:
        raw = await parse_statement(tmp_path, mime_type, account)
    finally:
        os.unlink(tmp_path)

    txns = []
    for r in raw:
        try:
            t = Transaction(
                date=str(r.get("date", "")),
                description=str(r.get("description", "")),
                merchant=str(r.get("merchant", "")),
                amount=abs(float(r.get("amount", 0) or 0)),
                type=r.get("type", "expense"),
                category=r.get("category", "Spending"),
                subcategory=r.get("subcategory", "Other"),
                account=account,
                source=file.filename,
            ).model_dump()
            txns.append(t)
        except Exception:
            continue

    txns = await apply_merchant_rules(txns)
    if txns:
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
    return txns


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
    if not doc:
        b = BudgetAllocation().model_dump()
        await db.budget.insert_one({"_id": "main", **b})
        return b
    return doc


@api_router.put("/budget")
async def update_budget(b: BudgetAllocation):
    await db.budget.update_one({"_id": "main"}, {"$set": b.model_dump()}, upsert=True)
    return b.model_dump()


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
    budget = await db.budget.find_one({"_id": "main"}, {"_id": 0}) or BudgetAllocation().model_dump()
    investments = await db.investments.find({}, {"_id": 0}).to_list(1000)
    debts = await db.debts.find({}, {"_id": 0}).to_list(1000)

    income = budget.get("monthly_income", 5200)
    monthly_savings = income * budget.get("savings_pct", 35) / 100
    monthly_invest = income * budget.get("investment_pct", 10) / 100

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
        expenses = income * budget.get("expenses_pct", 20) / 100 * 12 * y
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
async def dashboard():
    settings = await get_settings_doc()
    investments = await db.investments.find({}, {"_id": 0}).to_list(1000)
    debts = await db.debts.find({}, {"_id": 0}).to_list(1000)
    txns = await db.transactions.find({}, {"_id": 0}).to_list(5000)
    income = sum(t["amount"] for t in txns if t["type"] == "income")
    spending = sum(t["amount"] for t in txns if t["type"] == "expense")
    total_invest = sum(i.get("value", 0) for i in investments)
    uninvested = sum(i.get("uninvested_cash", 0) for i in investments)
    total_debt = sum(d.get("balance", 0) for d in debts)
    cur_savings = settings.get("current_savings", 0)
    net_worth = cur_savings + total_invest - total_debt
    return {
        "net_worth": round(net_worth, 2),
        "current_savings": round(cur_savings, 2),
        "total_investments": round(total_invest, 2),
        "uninvested_cash": round(uninvested, 2),
        "total_debt": round(total_debt, 2),
        "monthly_income": round(income, 2),
        "monthly_spending": round(spending, 2),
        "cash_flow": round(income - spending, 2),
        "retirement_goal": settings.get("retirement_goal", 1000000),
        "retirement_progress": round((net_worth / settings.get("retirement_goal", 1000000)) * 100, 1) if settings.get("retirement_goal") else 0,
    }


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
