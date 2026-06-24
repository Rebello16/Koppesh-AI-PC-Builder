from fastapi import FastAPI, HTTPException, Body, Depends, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional
from datetime import timedelta
from pydantic import BaseModel

import os
import json
from dotenv import load_dotenv
from groq import AsyncGroq
import re
from builder import build_pc, allocate_budget, _match_profile
from price_fetcher import enrich_build_with_prices

from jose import jwt, JWTError
from contextlib import asynccontextmanager
from apscheduler.schedulers.asyncio import AsyncIOScheduler

# We import the MongoDB models
from models import UserModel, SavedBuildModel, UserCreate, UserLogin, Token, PriceAlertModel
from database import saved_builds_collection, users_collection, price_alerts_collection, components_collection
from auth import get_password_hash, verify_password, create_access_token, SECRET_KEY, ALGORITHM, ACCESS_TOKEN_EXPIRE_MINUTES
from bson.objectid import ObjectId

load_dotenv()
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
groq_client = AsyncGroq(api_key=GROQ_API_KEY) if GROQ_API_KEY else None

scheduler = AsyncIOScheduler()

async def check_price_alerts():
    print("Running scheduled price alert check...")
    cursor = price_alerts_collection.find({"is_active": True})
    async for alert in cursor:
        build_id = alert.get("build_id", "")
        target = float(alert.get("target_price", 0.0))
        mock_current_price = target * 0.90
        
        if mock_current_price <= target:
            print(f"EMAIL SENT: Your build hit the target price! (Build: {build_id}, Target: ${target}, Current: ${mock_current_price})")
            await price_alerts_collection.update_one({"_id": alert["_id"]}, {"$set": {"is_active": False}})

@asynccontextmanager
async def lifespan(app: FastAPI):
    scheduler.add_job(check_price_alerts, 'interval', minutes=1)
    scheduler.start()
    yield
    scheduler.shutdown()

app = FastAPI(title="AI PC Building Assistant", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

class Message(BaseModel):
    role: str
    text: str
    build: Optional[List[dict]] = None
    totalPrice: Optional[float] = None
    totalWattage: Optional[int] = None

class ChatRequest(BaseModel):
    message: str
    history: List[Message] = []
    currency: Optional[str] = "USD"
    budget: Optional[float] = None

class ComponentRecommendation(BaseModel):
    category: str
    name: str
    price: float
    wattage: Optional[int] = 0
    purchase_link: Optional[str] = None

@app.get("/api/components")
async def get_components(category: Optional[str] = None, search: Optional[str] = None):
    query_dict = {}
    if category:
        query_dict["category"] = category
    if search:
        query_dict["$text"] = {"$search": search}
        
    components = []
    cursor = components_collection.find(query_dict).limit(20)
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        components.append(doc)
    return components

async def prefetch_relevant_components(user_message: str) -> str:
    """Pre-fetch a small set of relevant components from DB based on keywords in the user message."""
    keywords = [w for w in user_message.split() if len(w) > 3]
    if not keywords:
        return ""
    search_query = " ".join(keywords[:5])
    results = []
    for category in ["CPU", "CPUCooler", "Accessory"]:
        cursor = components_collection.find(
            {"category": category, "$text": {"$search": search_query}}
        ).limit(3)
        async for c in cursor:
            specs = (c.get("specs") or {}).get("specifications") or {}
            results.append({
                "category": category,
                "name": c.get("name"),
                "price": c.get("price", 0.0),
                "wattage": specs.get("tdp", 0),
                "socket": specs.get("socket"),
                "purchase_link": c.get("purchase_link")
            })
    if not results:
        return ""
    return "\nRelevant components from local DB:\n" + json.dumps(results, separators=(',', ':'))

class ChatResponse(BaseModel):
    reply: str
    recommended_build: Optional[List[ComponentRecommendation]]
    total_price: Optional[float]
    total_wattage: Optional[int]
    detected_budget: Optional[float] = None
    budget_utilization_pct: Optional[float] = None
    validation_passed: Optional[bool] = None


def _infer_use_case(current_message: str, history: list) -> str:
    """
    Scan the current message and conversation history for use-case keywords.
    Returns a profile string compatible with builder.allocate_budget().
    """
    KEYWORD_MAP = {
        "gaming":       ["gaming", "game", "fps", "esports", "fortnite", "valorant", "pubg", "warzone"],
        "video_editing":["video", "editing", "edit", "render", "premiere", "davinci", "after effects", "4k"],
        "workstation":  ["workstation", "3d", "cad", "blender", "simulation", "animation", "vfx"],
        "office":       ["office", "excel", "word", "document", "browsing", "everyday", "work from home"],
    }
    # Collect all text from history + current message
    all_text = current_message.lower()
    for msg in (history or []):
        all_text += " " + (msg.text or "").lower()

    for profile, keywords in KEYWORD_MAP.items():
        if any(kw in all_text for kw in keywords):
            return profile
    return "default"


@app.post("/api/chat", response_model=ChatResponse)
async def chat_with_ai(request: ChatRequest = Body(...)):
    if not GROQ_API_KEY or not groq_client:
        return ChatResponse(
            reply="No Groq API key found. Please add GROQ_API_KEY to backend/.env and restart.",
            recommended_build=None, total_price=None, total_wattage=None
        )

    user_currency = request.currency if request.currency else "USD"

    # Pre-fetch relevant DB components (avoids expensive tool-calling round trips)
    db_context = await prefetch_relevant_components(request.message)

    budget_hint = f" The current user budget is {request.budget} {user_currency}." if request.budget else ""

    system_prompt = f"""You are Koppesh, an AI PC Building Assistant. Currency: {user_currency}.{budget_hint}
1. Ask purpose if unknown. Ask budget if unknown.
2. When both known, build a full PC. AIM to spend 95-100% of the budget — do NOT leave large amounts unspent. Pick higher-quality or faster components to fill the budget. Every rupee/dollar should be utilized.
3. All prices MUST be in {user_currency}. Never use USD prices when the currency is INR or any other currency.
4. Use the local DB components below when available (they have accurate prices/specs).
5. After the build, ask if user wants Amazon purchase links.
6. If yes, add purchase_link (Amazon search URL + "&tag=koppesh-20") to every item.
7. Suggest alternatives if a part is unavailable.
8. If the user mentions a budget (e.g. "1 lakh", "50000", "$1500"), extract it as a number and put it in detected_budget.
Return ONLY raw JSON, no markdown:
{{"reply":"...","recommended_build":[{{"category":"CPU","name":"...","price":0,"wattage":0,"purchase_link":null}}],"total_price":0,"total_wattage":0,"detected_budget":null}}
If just chatting set recommended_build/total_price/total_wattage/detected_budget to null.{db_context}"""

    # Keep last 10 messages (5 exchanges) for better follow-up context
    MAX_HISTORY = 10
    trimmed = request.history[-MAX_HISTORY:] if len(request.history) > MAX_HISTORY else request.history
    messages = [{"role": "system", "content": system_prompt}]
    for m in trimmed:
        if not m.text:
            continue
        role = "user" if m.role == "user" else "assistant"
        content = m.text
        # If this assistant message had a build, inject it as JSON so the AI
        # remembers exactly what it recommended and can do targeted upgrades
        if role == "assistant" and m.build:
            build_json = json.dumps({
                "reply": m.text,
                "recommended_build": [b for b in m.build],
                "total_price": m.totalPrice,
                "total_wattage": m.totalWattage
            }, separators=(',', ':'))
            content = build_json
        messages.append({"role": role, "content": content})
    messages.append({"role": "user", "content": request.message})

    models_to_try = [
        "llama-3.3-70b-versatile",
        "llama-3.1-8b-instant",
    ]

    try:
        response_text = None
        for model_name in models_to_try:
            try:
                print(f"[GROQ] Trying {model_name}...")
                completion = await groq_client.chat.completions.create(
                    model=model_name,
                    messages=messages,
                    temperature=0.0,
                    max_tokens=1024,
                )
                response_text = completion.choices[0].message.content.strip()
                print(f"[GROQ] Success with {model_name}")
                break
            except Exception as inner_e:
                err = str(inner_e)
                if any(code in err for code in ['429', 'rate_limit', '503', '404', 'model_not_found']):
                    print(f"[GROQ] {model_name} failed ({err[:80]}). Trying next...")
                    continue
                raise inner_e

        if not response_text:
            raise Exception("All models unavailable. Please try again later.")

        # Extract JSON from response
        match = re.search(r'(\{.*\})', response_text, re.DOTALL)
        json_str = match.group(1) if match else response_text
        json_str = json_str.strip().lstrip("```json").lstrip("```").rstrip("```").strip()
        result = json.loads(json_str)

        ai_reply         = result.get("reply", "Here is my response.")
        ai_build         = result.get("recommended_build")
        ai_total_price   = result.get("total_price")
        ai_total_wattage = result.get("total_wattage")
        detected_budget  = result.get("detected_budget") or request.budget
        utilization_pct  = None
        validation_passed = None

        # ── Builder engine pass ────────────────────────────────────────────
        # When we have a confirmed budget, run the full 4-stage build engine
        # (allocate → best-fit → validate → format) and merge its output.
        # This ensures the final build actually fills the budget and passes
        # all electrical / physical constraints — regardless of what the LLM
        # produces on its own.
        if detected_budget and detected_budget >= 100 and ai_build:
            use_case = _infer_use_case(request.message, request.history)
            try:
                engine_result = await build_pc(
                    budget=detected_budget,
                    use_case=use_case,
                    currency=user_currency,
                    reply_text=ai_reply,
                )
                # Only replace build data if the engine found something useful
                if engine_result.get("recommended_build"):
                    ai_build          = engine_result["recommended_build"]
                    ai_total_price    = engine_result["total_price"]
                    ai_total_wattage  = engine_result["total_wattage"]
                    utilization_pct   = engine_result["budget_utilization_pct"]
                    validation_passed = engine_result["validation_passed"]
                    print(f"[Builder] Engine result: {len(ai_build)} parts, "
                          f"Rs.{ai_total_price:.0f} / Rs.{detected_budget:.0f} "
                          f"({utilization_pct}%)")
                else:
                    # Engine found nothing in DB -> fall back to LLM output
                    print("[Builder] Engine returned empty build, using LLM output.")
            except Exception as build_err:
                print(f"[Builder] Engine error (using LLM fallback): {build_err}")

        # ── Real-time price enrichment ──────────────────────────────────────
        # Replace LLM/engine prices with actual live prices from Amazon India
        # (falls back to curated table if scraping fails).
        if ai_build:
            try:
                ai_build = await enrich_build_with_prices(ai_build, user_currency)
                ai_total_price = round(sum(c.get("price", 0) for c in ai_build), 2)
                if detected_budget and detected_budget > 0:
                    utilization_pct = round((ai_total_price / detected_budget) * 100, 1)
                print(f"[Price] Enriched {len(ai_build)} parts -> total Rs.{ai_total_price:.0f}")
            except Exception as price_err:
                print(f"[Price] Enrichment error (keeping original prices): {price_err}")

        return ChatResponse(
            reply=ai_reply,
            recommended_build=ai_build,
            total_price=ai_total_price,
            total_wattage=ai_total_wattage,
            detected_budget=detected_budget,
            budget_utilization_pct=utilization_pct,
            validation_passed=validation_passed,
        )

    except Exception as e:
        print(f"[GROQ] Error: {e}")
        err = str(e)
        if '429' in err or 'rate_limit' in err:
            reply_text = "I'm hitting the rate limit right now. Please wait ~30 seconds and try again!"
        elif 'unavailable' in err.lower() or '503' in err:
            reply_text = "The AI service is temporarily unavailable. Please try again in a moment."
        else:
            reply_text = "Sorry, I encountered an error. Please check your API key and try again."
        return ChatResponse(
            reply=reply_text,
            recommended_build=None, total_price=None, total_wattage=None
        )

security = HTTPBearer()

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        user_sub_id = payload.get("sub")
        if user_sub_id is None:
            raise credentials_exception
        user_id: str = str(user_sub_id)
    except JWTError:
        raise credentials_exception
    
    return user_id

@app.post("/api/register", response_model=Token)
async def register_user(user: UserCreate):
    existing_user = await users_collection.find_one({"email": user.email})
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")
    
    hashed_password = get_password_hash(user.password)
    new_user = UserModel(email=user.email, password_hash=hashed_password)
    user_dict = new_user.model_dump(by_alias=True, exclude_none=True) if hasattr(new_user, "model_dump") else new_user.dict(by_alias=True, exclude_none=True)
    if "_id" in user_dict:
        del user_dict["_id"]
        
    result = await users_collection.insert_one(user_dict)
    user_id = str(result.inserted_id)
    
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user_id}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

@app.post("/api/login", response_model=Token)
async def login_user(user: UserLogin):
    db_user = await users_collection.find_one({"email": user.email})
    if not db_user or not verify_password(user.password, db_user["password_hash"]):
        raise HTTPException(status_code=401, detail="Incorrect email or password")
        
    user_id = str(db_user["_id"])
    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user_id}, expires_delta=access_token_expires
    )
    return {"access_token": access_token, "token_type": "bearer"}

@app.get("/api/builds", response_model=List[SavedBuildModel])
async def get_saved_builds(current_user_id: str = Depends(get_current_user)):
    """
    Fetches all saved builds for the authenticated user.
    """
    builds = []
    cursor = saved_builds_collection.find({"user_id": current_user_id})
    async for document in cursor:
        document["_id"] = str(document["_id"])
        builds.append(SavedBuildModel(**document))
    return builds

@app.post("/api/builds", response_model=SavedBuildModel)
async def save_build(build: dict = Body(...), current_user_id: str = Depends(get_current_user)):
    """
    Saves a new build configuration to the local MongoDB database.
    """
    new_build = SavedBuildModel(
        user_id=current_user_id,
        name=build.get("name", "New Saved Build"),
        total_price=build.get("total_price", 0.0),
        total_wattage=build.get("total_wattage", 0),
        components=build.get("components", [])
    )
    
    # Dump to dict without the un-assigned _id
    build_dict = new_build.model_dump(by_alias=True, exclude_none=True) if hasattr(new_build, "model_dump") else new_build.dict(by_alias=True, exclude_none=True)
    if "_id" in build_dict:
        del build_dict["_id"]
        
    result = await saved_builds_collection.insert_one(build_dict)
    
    # Assign the generated string ID back to the pydantic model for the response
    new_build.id = str(result.inserted_id)
    
    return new_build

class AlertCreate(BaseModel):
    build_id: str
    target_price: float

@app.post("/api/alerts")
async def create_alert(alert: AlertCreate, current_user_id: str = Depends(get_current_user)):
    new_alert = PriceAlertModel(
        user_id=current_user_id,
        build_id=alert.build_id,
        target_price=alert.target_price
    )
    alert_dict = new_alert.model_dump(by_alias=True, exclude_none=True) if hasattr(new_alert, "model_dump") else new_alert.dict(by_alias=True, exclude_none=True)
    result = await price_alerts_collection.insert_one(alert_dict)
    return {"message": "Alert created successfully", "id": str(result.inserted_id)}

@app.get("/api/alerts/count")
async def get_alerts_count(current_user_id: str = Depends(get_current_user)):
    count = await price_alerts_collection.count_documents({"user_id": current_user_id, "is_active": True})
    return {"count": count}

@app.get("/api/alerts")
async def get_active_alerts(current_user_id: str = Depends(get_current_user)):
    alerts = []
    cursor = price_alerts_collection.find({"user_id": current_user_id, "is_active": True})
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        alerts.append(doc)
    return alerts

@app.delete("/api/alerts/{alert_id}")
async def delete_alert(alert_id: str, current_user_id: str = Depends(get_current_user)):
    result = await price_alerts_collection.delete_one({"_id": ObjectId(alert_id), "user_id": current_user_id})
    if result.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Alert not found")
    return {"message": "Alert deleted"}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)

