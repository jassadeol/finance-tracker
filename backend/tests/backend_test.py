"""Backend API tests for personal finance dashboard."""
import os
import time
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
    # fallback to frontend .env
    with open('/app/frontend/.env') as f:
        for line in f:
            if line.startswith('REACT_APP_BACKEND_URL='):
                BASE_URL = line.split('=', 1)[1].strip().rstrip('/')
API = f"{BASE_URL}/api"
SAMPLE = "/tmp/sample_statement.csv"


@pytest.fixture(scope="session")
def s():
    return requests.Session()


# ---------- Dashboard ----------
def test_dashboard(s):
    r = s.get(f"{API}/dashboard", timeout=30)
    assert r.status_code == 200
    d = r.json()
    for k in ["net_worth", "current_savings", "total_investments", "total_debt",
              "monthly_income", "monthly_spending", "cash_flow",
              "retirement_goal", "retirement_progress", "uninvested_cash"]:
        assert k in d, f"missing {k}"


# ---------- Budget ----------
def test_budget_get_and_update(s):
    r = s.get(f"{API}/budget", timeout=15)
    assert r.status_code == 200
    payload = {"monthly_income": 6000, "savings_pct": 30, "investment_pct": 15,
               "expenses_pct": 25, "spending_pct": 30}
    r2 = s.put(f"{API}/budget", json=payload, timeout=15)
    assert r2.status_code == 200
    r3 = s.get(f"{API}/budget", timeout=15)
    d = r3.json()
    assert d["monthly_income"] == 6000
    assert d["savings_pct"] == 30


# ---------- Upload statement (AI) ----------
@pytest.fixture(scope="session")
def uploaded(s):
    with open(SAMPLE, "rb") as f:
        files = {"file": ("sample_statement.csv", f, "text/csv")}
        r = s.post(f"{API}/upload-statement", files=files,
                   params={"account": "checking"}, timeout=120)
    return r


def test_upload_statement(uploaded):
    assert uploaded.status_code == 200, uploaded.text
    j = uploaded.json()
    assert j["count"] >= 5
    cats = [(t.get("category"), t.get("subcategory")) for t in j["transactions"]]
    flat = " ".join(f"{c}/{sc}" for c, sc in cats).lower()
    # at least some intelligent categorization
    assert any(k in flat for k in ["coffee", "gas", "groceries", "dining",
                                   "subscriptions", "salary"]), flat


# ---------- Transactions list with filters ----------
def test_transactions_filter(s, uploaded):
    assert uploaded.status_code == 200
    r = s.get(f"{API}/transactions", params={"category": "Spending"}, timeout=15)
    assert r.status_code == 200
    data = r.json()
    assert isinstance(data, list)
    for t in data:
        assert t["category"] == "Spending"


# ---------- Recategorize + merchant rule retroactive ----------
def test_recategorize_creates_rule(s, uploaded):
    assert uploaded.status_code == 200
    txns = s.get(f"{API}/transactions", timeout=15).json()
    # find a coffee txn (Williams Cafe or similar)
    target = None
    for t in txns:
        desc = (t.get("description", "") + " " + t.get("merchant", "")).lower()
        if "williams" in desc or "tim hortons" in desc or t.get("subcategory") == "Coffee":
            target = t
            break
    if not target:
        pytest.skip("No coffee txn to recategorize")
    payload = {"category": "Spending", "subcategory": "Dining", "apply_to_merchant": True}
    r = s.patch(f"{API}/transactions/{target['id']}", json=payload, timeout=15)
    assert r.status_code == 200
    # verify the target moved
    txns2 = s.get(f"{API}/transactions", timeout=15).json()
    moved = [t for t in txns2 if t["id"] == target["id"]][0]
    assert moved["subcategory"] == "Dining"
    # verify merchant rule retroactively applied to all matching
    keyword = (target.get("merchant") or target.get("description")).lower()
    for t in txns2:
        d = (t.get("description", "") + " " + t.get("merchant", "")).lower()
        if keyword in d:
            assert t["subcategory"] == "Dining", f"not updated: {t}"


# ---------- Summary ----------
def test_summary(s):
    r = s.get(f"{API}/summary", timeout=15)
    assert r.status_code == 200
    d = r.json()
    assert "by_category" in d and "by_subcategory" in d
    assert isinstance(d["by_category"], list)


# ---------- Debts CRUD ----------
def test_debts_crud(s):
    payload = {"name": "TEST_StudentLoan", "balance": 20000, "original_amount": 30000,
               "interest_rate": 5.0, "monthly_payment": 300}
    r = s.post(f"{API}/debts", json=payload, timeout=15)
    assert r.status_code == 200
    d = r.json()
    did = d["id"]
    d["balance"] = 18000
    r2 = s.put(f"{API}/debts/{did}", json=d, timeout=15)
    assert r2.status_code == 200
    assert r2.json()["balance"] == 18000
    items = s.get(f"{API}/debts", timeout=15).json()
    assert any(x["id"] == did for x in items)
    r3 = s.delete(f"{API}/debts/{did}", timeout=15)
    assert r3.status_code == 200
    items2 = s.get(f"{API}/debts", timeout=15).json()
    assert not any(x["id"] == did for x in items2)


# ---------- Investments CRUD ----------
def test_investments_crud(s):
    payload = {"platform": "TEST_Wealthsimple", "name": "TFSA",
               "value": 10000, "monthly_contribution": 200, "uninvested_cash": 500}
    r = s.post(f"{API}/investments", json=payload, timeout=15)
    assert r.status_code == 200
    inv = r.json()
    iid = inv["id"]
    inv["value"] = 12000
    r2 = s.put(f"{API}/investments/{iid}", json=inv, timeout=15)
    assert r2.status_code == 200
    assert r2.json()["value"] == 12000
    r3 = s.delete(f"{API}/investments/{iid}", timeout=15)
    assert r3.status_code == 200


# ---------- Projections ----------
def test_projections(s):
    r = s.get(f"{API}/projections", timeout=15)
    assert r.status_code == 200
    d = r.json()
    years = [p["year"] for p in d["series"]]
    for y in [1, 2, 3, 5, 10, 20, 30]:
        assert y in years
    for p in d["series"]:
        for k in ["savings", "investments", "debt", "net_worth"]:
            assert k in p


# ---------- Settings ----------
def test_settings(s):
    r = s.get(f"{API}/settings", timeout=15)
    assert r.status_code == 200
    payload = {"retirement_goal": 1200000, "current_savings": 50000,
               "savings_return": 4.5, "investment_return": 7.5}
    r2 = s.put(f"{API}/settings", json=payload, timeout=15)
    assert r2.status_code == 200
    r3 = s.get(f"{API}/settings", timeout=15)
    d = r3.json()
    assert d["retirement_goal"] == 1200000
    assert d["current_savings"] == 50000
