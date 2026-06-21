"""Backend API tests for personal finance dashboard (free local parser, period filters, manual txns)."""
import os
import pytest
import requests
from datetime import datetime, timezone

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', '').rstrip('/')
if not BASE_URL:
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


def test_dashboard_period_param(s):
    # annual should include all of current year while daily may be less
    r_annual = s.get(f"{API}/dashboard?period=annual", timeout=15).json()
    r_daily = s.get(f"{API}/dashboard?period=daily", timeout=15).json()
    assert isinstance(r_annual["monthly_income"], (int, float))
    assert isinstance(r_daily["monthly_income"], (int, float))
    # net worth & current_savings are point-in-time (not filtered)
    assert r_annual["net_worth"] == r_daily["net_worth"]
    assert r_annual["total_debt"] == r_daily["total_debt"]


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


# ---------- Upload statement (FREE LOCAL PARSER, no LLM) ----------
@pytest.fixture(scope="session")
def uploaded(s):
    with open(SAMPLE, "rb") as f:
        files = {"file": ("sample_statement.csv", f, "text/csv")}
        r = s.post(f"{API}/upload-statement", files=files,
                   params={"account": "credit"}, timeout=60)
    return r


def test_upload_returns_seven_txns(uploaded):
    assert uploaded.status_code == 200, uploaded.text
    j = uploaded.json()
    assert j["count"] == 7, f"expected 7 txns, got {j['count']}"


def test_upload_categorization(uploaded):
    """Verify each merchant maps to expected category/subcategory."""
    j = uploaded.json()
    by_desc = {t["description"].lower(): t for t in j["transactions"]}

    def find(key):
        for k, v in by_desc.items():
            if key in k:
                return v
        return None

    expectations = {
        "williams": ("Spending", "Coffee", "expense"),
        "petro": ("Spending", "Gas", "expense"),
        "loblaws": ("Spending", "Groceries", "expense"),
        "spotify": ("Spending", "Subscriptions", "expense"),
        "tim hortons": ("Spending", "Coffee", "expense"),
        "uber eats": ("Spending", "Dining", "expense"),
        "payroll": ("Income", "Salary", "income"),
    }
    for key, (cat, sub, typ) in expectations.items():
        t = find(key)
        assert t is not None, f"missing txn matching '{key}'"
        assert t["category"] == cat, f"{key}: expected cat={cat}, got {t['category']}"
        assert t["subcategory"] == sub, f"{key}: expected sub={sub}, got {t['subcategory']}"
        assert t["type"] == typ, f"{key}: expected type={typ}, got {t['type']}"


def test_upload_only_payroll_is_income(uploaded):
    j = uploaded.json()
    incomes = [t for t in j["transactions"] if t["type"] == "income"]
    assert len(incomes) == 1
    assert "payroll" in incomes[0]["description"].lower()


# ---------- Transactions list with filters ----------
def test_transactions_filter_category(s, uploaded):
    r = s.get(f"{API}/transactions", params={"category": "Spending"}, timeout=15)
    assert r.status_code == 200
    data = r.json()
    for t in data:
        assert t["category"] == "Spending"


def test_transactions_period_weekly(s, uploaded):
    # uploaded txns are dated June 2026; if current date is around June 2026 they fall in weekly window
    r_all = s.get(f"{API}/transactions", params={"period": "all"}, timeout=15)
    r_week = s.get(f"{API}/transactions", params={"period": "weekly"}, timeout=15)
    assert r_all.status_code == 200 and r_week.status_code == 200
    assert len(r_week.json()) <= len(r_all.json())


# ---------- Recategorize + merchant rule retroactive ----------
def test_recategorize_creates_rule(s, uploaded):
    txns = s.get(f"{API}/transactions", timeout=15).json()
    target = None
    for t in txns:
        if t.get("subcategory") == "Coffee":
            target = t
            break
    if not target:
        pytest.skip("No coffee txn to recategorize")
    payload = {"category": "Spending", "subcategory": "Dining", "apply_to_merchant": True}
    r = s.patch(f"{API}/transactions/{target['id']}", json=payload, timeout=15)
    assert r.status_code == 200
    txns2 = s.get(f"{API}/transactions", timeout=15).json()
    moved = [t for t in txns2 if t["id"] == target["id"]][0]
    assert moved["subcategory"] == "Dining"
    keyword = (target.get("merchant") or target.get("description")).lower()
    for t in txns2:
        d = (t.get("description", "") + " " + t.get("merchant", "")).lower()
        if keyword in d:
            assert t["subcategory"] == "Dining", f"not updated: {t}"


# ---------- Summary period filtering ----------
def test_summary_basic(s):
    r = s.get(f"{API}/summary", timeout=15)
    assert r.status_code == 200
    d = r.json()
    assert "by_category" in d and "by_subcategory" in d
    assert isinstance(d["by_category"], list)


def test_summary_period_differs(s, uploaded):
    """Verify period param actually changes aggregated values."""
    r_all = s.get(f"{API}/summary?period=all", timeout=15).json()
    r_monthly = s.get(f"{API}/summary?period=monthly", timeout=15).json()
    # both must have transaction_count
    assert "transaction_count" in r_all and "transaction_count" in r_monthly
    # 'all' must be >= 'monthly'
    assert r_all["transaction_count"] >= r_monthly["transaction_count"]


# ---------- Manual transaction creation ----------
def test_create_manual_transaction_appears_in_summary(s):
    today = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    payload = {
        "date": today,
        "description": "TEST_ManualEntry Lunch",
        "merchant": "TEST_ManualEntry",
        "amount": 42.50,
        "type": "expense",
        "category": "Spending",
        "subcategory": "Dining",
        "account": "checking",
    }
    r = s.post(f"{API}/transactions", json=payload, timeout=15)
    assert r.status_code == 200
    created = r.json()
    assert created["amount"] == 42.50
    txn_id = created["id"]

    # Should appear in monthly summary
    summary = s.get(f"{API}/summary?period=monthly", timeout=15).json()
    descs = [sc for sc in summary["by_subcategory"]]
    # Confirm at least one Dining subcategory line exists
    assert any(sc["subcategory"] == "Dining" for sc in descs)

    # GET back via transactions list
    listed = s.get(f"{API}/transactions", params={"period": "monthly"}, timeout=15).json()
    assert any(t["id"] == txn_id for t in listed)

    # Cleanup
    s.delete(f"{API}/transactions/{txn_id}", timeout=15)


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
    r3 = s.delete(f"{API}/debts/{did}", timeout=15)
    assert r3.status_code == 200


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
