"""VaultBusiness backend API tests."""
import os
import time
import pytest
import requests
from dotenv import load_dotenv
from pathlib import Path

load_dotenv(Path(__file__).resolve().parents[2] / "frontend" / ".env")
BASE_URL = (os.environ.get("EXPO_PUBLIC_BACKEND_URL") or os.environ.get("EXPO_BACKEND_URL")).rstrip("/")
API = f"{BASE_URL}/api"

ADMIN_EMAIL = "admin@vault.app"
ADMIN_PASS = "Admin@123"


def _assert_no_mongo_id(payload):
    if isinstance(payload, dict):
        assert "_id" not in payload, f"_id leaked in dict: {list(payload.keys())[:8]}"
        for v in payload.values():
            _assert_no_mongo_id(v)
    elif isinstance(payload, list):
        for v in payload:
            _assert_no_mongo_id(v)


@pytest.fixture(scope="session")
def admin_token():
    r = requests.post(f"{API}/auth/login", json={"email": ADMIN_EMAIL, "password": ADMIN_PASS}, timeout=30)
    assert r.status_code == 200, f"login failed: {r.status_code} {r.text}"
    body = r.json()
    assert "token" in body and "user" in body
    _assert_no_mongo_id(body)
    return body["token"]


@pytest.fixture(scope="session")
def headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}", "Content-Type": "application/json"}


# ---------- Auth ----------
class TestAuth:
    def test_login_admin(self, admin_token):
        assert isinstance(admin_token, str) and len(admin_token) > 20

    def test_register_new_user(self):
        email = f"test_user_{int(time.time())}@example.com"
        r = requests.post(f"{API}/auth/register", json={"email": email, "password": "Pass@1234", "name": "TEST User"}, timeout=30)
        assert r.status_code == 200, r.text
        b = r.json()
        assert "token" in b and b["user"]["email"] == email
        assert "password_hash" not in b["user"]
        _assert_no_mongo_id(b)

    def test_me_returns_user_no_secrets(self, headers):
        r = requests.get(f"{API}/auth/me", headers=headers, timeout=30)
        assert r.status_code == 200
        u = r.json()
        assert u["email"] == ADMIN_EMAIL
        assert "password_hash" not in u
        _assert_no_mongo_id(u)

    def test_protected_requires_auth(self):
        for path in ["/auth/me", "/dashboard", "/transactions", "/invoices", "/documents", "/tasks", "/budgets"]:
            r = requests.get(f"{API}{path}", timeout=15)
            assert r.status_code == 401, f"{path} expected 401, got {r.status_code}"


# ---------- Dashboard ----------
class TestDashboard:
    def test_dashboard_fields(self, headers):
        r = requests.get(f"{API}/dashboard", headers=headers, timeout=30)
        assert r.status_code == 200
        d = r.json()
        for k in ["balance", "income", "expense", "breakdown", "recent_transactions", "invoices", "documents", "open_tasks"]:
            assert k in d, f"missing {k}"
        assert isinstance(d["breakdown"], list)
        assert isinstance(d["recent_transactions"], list)
        assert {"total", "pending", "paid"}.issubset(d["invoices"].keys())
        _assert_no_mongo_id(d)


# ---------- Transactions ----------
class TestTransactions:
    def test_list_and_create_expense(self, headers):
        r = requests.get(f"{API}/transactions", headers=headers, timeout=30)
        assert r.status_code == 200
        assert isinstance(r.json(), list)
        c = requests.post(f"{API}/transactions", headers=headers,
                          json={"title": "TEST_expense", "amount": -50, "category": "Food", "type": "expense"}, timeout=30)
        assert c.status_code == 200, c.text
        body = c.json()
        assert body["amount"] == -50 and body["type"] == "expense"
        _assert_no_mongo_id(body)
        # cleanup
        requests.delete(f"{API}/transactions/{body['id']}", headers=headers, timeout=15)

    def test_create_income_positive(self, headers):
        c = requests.post(f"{API}/transactions", headers=headers,
                          json={"title": "TEST_income", "amount": 200, "category": "Sales", "type": "income"}, timeout=30)
        assert c.status_code == 200
        b = c.json()
        assert b["amount"] > 0 and b["type"] == "income"
        requests.delete(f"{API}/transactions/{b['id']}", headers=headers, timeout=15)


# ---------- Invoices ----------
class TestInvoices:
    def test_invoice_crud_and_status_update(self, headers):
        r = requests.get(f"{API}/invoices", headers=headers, timeout=30)
        assert r.status_code == 200
        _assert_no_mongo_id(r.json())
        c = requests.post(f"{API}/invoices", headers=headers, json={
            "client_name": "TEST_Client", "client_email": "t@t.com",
            "items": [{"description": "Service", "quantity": 2, "unit_price": 100}], "status": "pending"
        }, timeout=30)
        assert c.status_code == 200, c.text
        inv = c.json()
        assert inv["total"] == 200 and inv["status"] == "pending"
        iid = inv["id"]
        p = requests.patch(f"{API}/invoices/{iid}/status", params={"status": "paid"}, headers=headers, timeout=30)
        assert p.status_code == 200
        # verify
        g = requests.get(f"{API}/invoices", headers=headers, timeout=30).json()
        found = next((x for x in g if x["id"] == iid), None)
        assert found and found["status"] == "paid"
        requests.delete(f"{API}/invoices/{iid}", headers=headers, timeout=15)


# ---------- Documents ----------
class TestDocuments:
    def test_document_create_get_and_ai_summarize(self, headers):
        c = requests.post(f"{API}/documents", headers=headers, json={
            "title": "TEST_Contract", "kind": "contract", "tags": ["legal"],
            "content": "This agreement is between A and B. Term 12 months. Liability capped at fees paid."
        }, timeout=30)
        assert c.status_code == 200, c.text
        doc = c.json()
        did = doc["id"]
        g = requests.get(f"{API}/documents/{did}", headers=headers, timeout=30)
        assert g.status_code == 200
        assert g.json()["content"]
        _assert_no_mongo_id(g.json())

        s = requests.post(f"{API}/ai/summarize-document/{did}", headers=headers, timeout=90)
        assert s.status_code == 200
        summary = s.json().get("summary", "")
        assert isinstance(summary, str) and len(summary) > 0
        # Persistence check
        g2 = requests.get(f"{API}/documents/{did}", headers=headers, timeout=30).json()
        assert g2.get("ai_summary"), "ai_summary did not persist"
        requests.delete(f"{API}/documents/{did}", headers=headers, timeout=15)


# ---------- AI ----------
class TestAI:
    def test_ai_categorize(self, headers):
        r = requests.post(f"{API}/ai/categorize", headers=headers, json={"title": "Uber to airport", "note": "client meeting"}, timeout=90)
        assert r.status_code == 200
        cat = r.json().get("category", "")
        assert isinstance(cat, str) and len(cat) > 0

    def test_ai_summarize(self, headers):
        r = requests.post(f"{API}/ai/summarize", headers=headers, json={"text": "Lease agreement: tenant pays $2000/month. Term 24 months. Late fee 5%."}, timeout=90)
        assert r.status_code == 200
        assert r.json().get("summary")


# ---------- Tasks ----------
class TestTasks:
    def test_task_create_toggle(self, headers):
        c = requests.post(f"{API}/tasks", headers=headers, json={"title": "TEST_task", "priority": "low"}, timeout=30)
        assert c.status_code == 200
        t = c.json()
        tid = t["id"]
        assert t["done"] is False
        p = requests.patch(f"{API}/tasks/{tid}/toggle", headers=headers, timeout=30)
        assert p.status_code == 200 and p.json()["done"] is True
        p2 = requests.patch(f"{API}/tasks/{tid}/toggle", headers=headers, timeout=30)
        assert p2.json()["done"] is False
        requests.delete(f"{API}/tasks/{tid}", headers=headers, timeout=15)


# ---------- Budgets ----------
class TestBudgets:
    def test_budget_list_with_spent(self, headers):
        r = requests.get(f"{API}/budgets", headers=headers, timeout=30)
        assert r.status_code == 200
        items = r.json()
        assert isinstance(items, list)
        for b in items:
            assert "spent" in b and isinstance(b["spent"], (int, float))
        _assert_no_mongo_id(items)
