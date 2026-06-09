from fastapi import FastAPI, APIRouter, HTTPException, Depends, Header
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
import asyncio
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]
JWT_SECRET = os.environ.get("JWT_SECRET", "vaultbiz-dev-secret-change-me")
JWT_ALGO = "HS256"
JWT_EXPIRE_HOURS = 24 * 7
EMERGENT_LLM_KEY = os.environ.get("EMERGENT_LLM_KEY", "")

client = AsyncIOMotorClient(MONGO_URL)
db = client[DB_NAME]

app = FastAPI(title="VaultBusiness API")
api_router = APIRouter(prefix="/api")

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
logger = logging.getLogger("vaultbiz")


# ---------- Helpers ----------
def now_utc() -> datetime:
    return datetime.now(timezone.utc)


def iso(dt: datetime) -> str:
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc).isoformat()


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode(), bcrypt.gensalt()).decode()


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return bcrypt.checkpw(pw.encode(), hashed.encode())
    except Exception:
        return False


def make_token(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "iat": int(now_utc().timestamp()),
        "exp": int((now_utc() + timedelta(hours=JWT_EXPIRE_HOURS)).timestamp()),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGO)


async def get_current_user(authorization: Optional[str] = Header(None)) -> dict:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing token")
    token = authorization.split(" ", 1)[1]
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGO])
    except jwt.PyJWTError:
        raise HTTPException(status_code=401, detail="Invalid token")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class AuthOut(BaseModel):
    token: str
    user: dict


class TransactionIn(BaseModel):
    title: str
    amount: float  # positive for income, negative for expense
    category: str = "Uncategorized"
    type: str = "expense"  # 'income' | 'expense'
    note: Optional[str] = ""


class BudgetIn(BaseModel):
    category: str
    limit: float
    period: str = "monthly"


class InvoiceItem(BaseModel):
    description: str
    quantity: float = 1
    unit_price: float = 0


class InvoiceIn(BaseModel):
    client_name: str
    client_email: Optional[str] = ""
    items: List[InvoiceItem]
    due_date: Optional[str] = None
    notes: Optional[str] = ""
    status: str = "pending"  # pending | paid | overdue


class DocumentIn(BaseModel):
    title: str
    kind: str = "document"  # document | contract
    content: str = ""  # text/base64 small payload
    tags: List[str] = []


class TaskIn(BaseModel):
    title: str
    description: Optional[str] = ""
    due_date: Optional[str] = None
    priority: str = "medium"  # low|medium|high
    done: bool = False


class AISummaryIn(BaseModel):
    text: str


class AICategorizeIn(BaseModel):
    title: str
    note: Optional[str] = ""


# ---------- Auth ----------
@api_router.post("/auth/register", response_model=AuthOut)
async def register(body: RegisterIn):
    existing = await db.users.find_one({"email": body.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": body.email.lower(),
        "name": body.name,
        "password_hash": hash_password(body.password),
        "created_at": iso(now_utc()),
        "currency": "USD",
        "two_factor_enabled": False,
    }
    await db.users.insert_one(doc)
    token = make_token(user_id)
    public = {k: v for k, v in doc.items() if k not in ("password_hash", "_id")}
    return {"token": token, "user": public}


@api_router.post("/auth/login", response_model=AuthOut)
async def login(body: LoginIn):
    user = await db.users.find_one({"email": body.email.lower()})
    if not user or not verify_password(body.password, user.get("password_hash", "")):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = make_token(user["id"])
    public = {k: v for k, v in user.items() if k not in ("password_hash", "_id")}
    return {"token": token, "user": public}


@api_router.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


# ---------- Transactions ----------
@api_router.get("/transactions")
async def list_transactions(user=Depends(get_current_user)):
    items = await db.transactions.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@api_router.post("/transactions")
async def create_transaction(body: TransactionIn, user=Depends(get_current_user)):
    doc = body.dict()
    doc["id"] = str(uuid.uuid4())
    doc["user_id"] = user["id"]
    doc["created_at"] = iso(now_utc())
    await db.transactions.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.delete("/transactions/{tid}")
async def delete_transaction(tid: str, user=Depends(get_current_user)):
    await db.transactions.delete_one({"id": tid, "user_id": user["id"]})
    return {"ok": True}


# ---------- Budgets ----------
@api_router.get("/budgets")
async def list_budgets(user=Depends(get_current_user)):
    items = await db.budgets.find({"user_id": user["id"]}, {"_id": 0}).to_list(200)
    # compute spent
    txs = await db.transactions.find({"user_id": user["id"], "type": "expense"}, {"_id": 0}).to_list(2000)
    for b in items:
        spent = sum(abs(t["amount"]) for t in txs if t.get("category") == b.get("category"))
        b["spent"] = round(spent, 2)
    return items


@api_router.post("/budgets")
async def create_budget(body: BudgetIn, user=Depends(get_current_user)):
    doc = body.dict()
    doc["id"] = str(uuid.uuid4())
    doc["user_id"] = user["id"]
    doc["created_at"] = iso(now_utc())
    await db.budgets.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.delete("/budgets/{bid}")
async def delete_budget(bid: str, user=Depends(get_current_user)):
    await db.budgets.delete_one({"id": bid, "user_id": user["id"]})
    return {"ok": True}


# ---------- Invoices ----------
@api_router.get("/invoices")
async def list_invoices(user=Depends(get_current_user)):
    items = await db.invoices.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@api_router.post("/invoices")
async def create_invoice(body: InvoiceIn, user=Depends(get_current_user)):
    items = [i.dict() for i in body.items]
    total = sum((it["quantity"] or 0) * (it["unit_price"] or 0) for it in items)
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user["id"],
        "client_name": body.client_name,
        "client_email": body.client_email,
        "items": items,
        "total": round(total, 2),
        "due_date": body.due_date,
        "notes": body.notes,
        "status": body.status,
        "created_at": iso(now_utc()),
    }
    await db.invoices.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.patch("/invoices/{iid}/status")
async def update_invoice_status(iid: str, status: str, user=Depends(get_current_user)):
    if status not in ("pending", "paid", "overdue"):
        raise HTTPException(400, "Invalid status")
    await db.invoices.update_one({"id": iid, "user_id": user["id"]}, {"$set": {"status": status}})
    return {"ok": True}


@api_router.delete("/invoices/{iid}")
async def delete_invoice(iid: str, user=Depends(get_current_user)):
    await db.invoices.delete_one({"id": iid, "user_id": user["id"]})
    return {"ok": True}


# ---------- Documents ----------
@api_router.get("/documents")
async def list_documents(user=Depends(get_current_user)):
    items = await db.documents.find({"user_id": user["id"]}, {"_id": 0, "content": 0}).sort("created_at", -1).to_list(500)
    return items


@api_router.get("/documents/{did}")
async def get_document(did: str, user=Depends(get_current_user)):
    doc = await db.documents.find_one({"id": did, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Not found")
    return doc


@api_router.post("/documents")
async def create_document(body: DocumentIn, user=Depends(get_current_user)):
    doc = body.dict()
    doc["id"] = str(uuid.uuid4())
    doc["user_id"] = user["id"]
    doc["created_at"] = iso(now_utc())
    doc["ai_summary"] = ""
    await db.documents.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.delete("/documents/{did}")
async def delete_document(did: str, user=Depends(get_current_user)):
    await db.documents.delete_one({"id": did, "user_id": user["id"]})
    return {"ok": True}


# ---------- Tasks ----------
@api_router.get("/tasks")
async def list_tasks(user=Depends(get_current_user)):
    items = await db.tasks.find({"user_id": user["id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)
    return items


@api_router.post("/tasks")
async def create_task(body: TaskIn, user=Depends(get_current_user)):
    doc = body.dict()
    doc["id"] = str(uuid.uuid4())
    doc["user_id"] = user["id"]
    doc["created_at"] = iso(now_utc())
    await db.tasks.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.patch("/tasks/{tid}/toggle")
async def toggle_task(tid: str, user=Depends(get_current_user)):
    t = await db.tasks.find_one({"id": tid, "user_id": user["id"]}, {"_id": 0})
    if not t:
        raise HTTPException(404, "Not found")
    await db.tasks.update_one({"id": tid}, {"$set": {"done": not t.get("done", False)}})
    return {"ok": True, "done": not t.get("done", False)}


@api_router.delete("/tasks/{tid}")
async def delete_task(tid: str, user=Depends(get_current_user)):
    await db.tasks.delete_one({"id": tid, "user_id": user["id"]})
    return {"ok": True}


# ---------- Dashboard analytics ----------
@api_router.get("/dashboard")
async def dashboard(user=Depends(get_current_user)):
    txs = await db.transactions.find({"user_id": user["id"]}, {"_id": 0}).to_list(2000)
    income = sum(t["amount"] for t in txs if t.get("type") == "income")
    expense = sum(abs(t["amount"]) for t in txs if t.get("type") == "expense")
    balance = income - expense

    # categorical breakdown
    cat = {}
    for t in txs:
        if t.get("type") != "expense":
            continue
        c = t.get("category", "Uncategorized")
        cat[c] = cat.get(c, 0) + abs(t["amount"])
    breakdown = [{"category": k, "amount": round(v, 2)} for k, v in sorted(cat.items(), key=lambda x: -x[1])]

    inv_total = await db.invoices.count_documents({"user_id": user["id"]})
    inv_pending = await db.invoices.count_documents({"user_id": user["id"], "status": "pending"})
    inv_paid = await db.invoices.count_documents({"user_id": user["id"], "status": "paid"})
    doc_count = await db.documents.count_documents({"user_id": user["id"]})
    open_tasks = await db.tasks.count_documents({"user_id": user["id"], "done": False})

    recent = sorted(txs, key=lambda x: x.get("created_at", ""), reverse=True)[:5]
    return {
        "balance": round(balance, 2),
        "income": round(income, 2),
        "expense": round(expense, 2),
        "breakdown": breakdown,
        "recent_transactions": recent,
        "invoices": {"total": inv_total, "pending": inv_pending, "paid": inv_paid},
        "documents": doc_count,
        "open_tasks": open_tasks,
    }


# ---------- AI ----------
async def _llm_call(system: str, user_text: str) -> str:
    if not EMERGENT_LLM_KEY:
        return "AI service is not configured."
    try:
        from emergentintegrations.llm.chat import LlmChat, UserMessage
        chat = LlmChat(
            api_key=EMERGENT_LLM_KEY,
            session_id=str(uuid.uuid4()),
            system_message=system,
        ).with_model("anthropic", "claude-sonnet-4-6")
        result = await chat.send_message(UserMessage(text=user_text))
        if isinstance(result, str):
            return result
        return str(result)
    except Exception as e:
        logger.exception("LLM call failed: %s", e)
        return f"AI service error: {str(e)[:120]}"


@api_router.post("/ai/summarize")
async def ai_summarize(body: AISummaryIn, user=Depends(get_current_user)):
    summary = await _llm_call(
        "You are an expert legal & business document analyst. Provide a concise professional summary in 3-5 bullet points, plus a 'Key risks' line.",
        body.text[:8000] if body.text else "(empty)",
    )
    return {"summary": summary}


@api_router.post("/ai/categorize")
async def ai_categorize(body: AICategorizeIn, user=Depends(get_current_user)):
    prompt = f"Title: {body.title}\nNote: {body.note or ''}\n\nChoose ONE expense category from: Food, Travel, Software, Office, Marketing, Salaries, Utilities, Taxes, Legal, Health, Entertainment, Other. Reply with ONLY the category word."
    cat = await _llm_call("You categorize business expenses. Reply with ONLY the single category word.", prompt)
    cat = (cat or "Other").strip().splitlines()[0].strip().strip(".").strip()
    return {"category": cat[:40] or "Other"}


@api_router.post("/ai/summarize-document/{did}")
async def ai_summarize_document(did: str, user=Depends(get_current_user)):
    doc = await db.documents.find_one({"id": did, "user_id": user["id"]}, {"_id": 0})
    if not doc:
        raise HTTPException(404, "Not found")
    summary = await _llm_call(
        "You are an expert legal & business document analyst. Summarize in 3-5 bullet points, plus a 'Key risks' line.",
        (doc.get("content") or "")[:8000] or doc.get("title", ""),
    )
    await db.documents.update_one({"id": did}, {"$set": {"ai_summary": summary}})
    return {"summary": summary}


# ---------- Health ----------
@api_router.get("/")
async def root():
    return {"service": "VaultBusiness", "ok": True}


# ---------- Seed ----------
async def seed_admin():
    email = "admin@vault.app"
    existing = await db.users.find_one({"email": email})
    if existing:
        return
    user_id = str(uuid.uuid4())
    doc = {
        "id": user_id,
        "email": email,
        "name": "Admin Demo",
        "password_hash": hash_password("Admin@123"),
        "created_at": iso(now_utc()),
        "currency": "USD",
        "two_factor_enabled": False,
    }
    await db.users.insert_one(doc)
    # demo data
    seed_tx = [
        {"title": "Client Payment - Acme", "amount": 4500, "type": "income", "category": "Sales", "note": "Q1 retainer"},
        {"title": "AWS Hosting", "amount": -220, "type": "expense", "category": "Software", "note": ""},
        {"title": "Team Lunch", "amount": -85, "type": "expense", "category": "Food", "note": ""},
        {"title": "LinkedIn Ads", "amount": -340, "type": "expense", "category": "Marketing", "note": ""},
        {"title": "Stripe Payout", "amount": 1280, "type": "income", "category": "Sales", "note": ""},
        {"title": "Legal retainer", "amount": -600, "type": "expense", "category": "Legal", "note": ""},
    ]
    for t in seed_tx:
        t.update({"id": str(uuid.uuid4()), "user_id": user_id, "created_at": iso(now_utc())})
        await db.transactions.insert_one(t.copy())
    await db.budgets.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "category": "Software", "limit": 500, "period": "monthly", "created_at": iso(now_utc())})
    await db.budgets.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "category": "Marketing", "limit": 800, "period": "monthly", "created_at": iso(now_utc())})
    await db.invoices.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "client_name": "Acme Corp", "client_email": "ap@acme.io",
        "items": [{"description": "Consulting Q1", "quantity": 1, "unit_price": 4500}], "total": 4500,
        "due_date": iso(now_utc() + timedelta(days=14)), "notes": "Net 14", "status": "paid", "created_at": iso(now_utc())
    })
    await db.invoices.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "client_name": "Globex", "client_email": "billing@globex.com",
        "items": [{"description": "Brand audit", "quantity": 1, "unit_price": 2200}], "total": 2200,
        "due_date": iso(now_utc() + timedelta(days=7)), "notes": "", "status": "pending", "created_at": iso(now_utc())
    })
    await db.documents.insert_one({
        "id": str(uuid.uuid4()), "user_id": user_id, "title": "Master Services Agreement - Acme",
        "kind": "contract", "tags": ["legal", "client"],
        "content": "This Master Services Agreement is entered into between VaultBiz Inc and Acme Corp. Term: 12 months. Payment: Net 14. Liability cap: 1x fees paid in trailing 12 months.",
        "ai_summary": "", "created_at": iso(now_utc())
    })
    await db.tasks.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "title": "Send Q1 report to investors", "description": "", "priority": "high", "done": False, "due_date": None, "created_at": iso(now_utc())})
    await db.tasks.insert_one({"id": str(uuid.uuid4()), "user_id": user_id, "title": "Renew SSL certificates", "description": "", "priority": "medium", "done": False, "due_date": None, "created_at": iso(now_utc())})
    logger.info("Seeded admin user and demo data")


@app.on_event("startup")
async def startup_event():
    try:
        await seed_admin()
    except Exception as e:
        logger.exception("Seed failed: %s", e)


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()
