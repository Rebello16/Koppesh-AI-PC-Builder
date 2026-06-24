"""
price_fetcher.py — Real-Time Component Price Lookup
=====================================================
Fetches accurate, live prices from Amazon India search results and caches
them in MongoDB for 24 hours to avoid hammering the site.

Strategy
--------
1. Search Amazon.in for the component name.
2. Parse the first matching product's price from the HTML.
3. Store in `price_cache` MongoDB collection with a TTL.
4. On cache hit (< 24 h old) return cached value instantly.
5. On any scrape failure fall back to a curated INR price table.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import re
import random
from datetime import datetime, timedelta, timezone
from typing import Optional

import httpx
from bs4 import BeautifulSoup

from database import database

logger = logging.getLogger(__name__)

price_cache_collection = database.get_collection("price_cache")

# ── Cache TTL ──────────────────────────────────────────────────────────────
CACHE_TTL_HOURS = 24

# ── Realistic browser headers (rotated) ───────────────────────────────────
_UA_POOL = [
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:125.0) Gecko/20100101 Firefox/125.0",
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15",
]

def _headers() -> dict:
    return {
        "User-Agent": random.choice(_UA_POOL),
        "Accept-Language": "en-IN,en;q=0.9",
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Encoding": "gzip, deflate",
        "Referer": "https://www.amazon.in/",
    }

# ── Curated fallback prices (INR) — updated May 2026 ─────────────────────
# These are real market prices used when scraping fails.
FALLBACK_PRICES_INR: dict[str, float] = {
    # CPUs
    "amd ryzen 5 5600":         14500,
    "amd ryzen 5 5600g":        15219,
    "amd ryzen 5 5600x":        16500,
    "amd ryzen 5 7600":         19500,
    "amd ryzen 5 7600x":        22000,
    "amd ryzen 7 5700x":        21000,
    "amd ryzen 7 5800x":        24000,
    "amd ryzen 7 7700x":        32000,
    "amd ryzen 9 5900x":        32000,
    "amd ryzen 9 7900x":        42000,
    "amd ryzen 9 7950x":        62000,
    "intel core i3-12100f":     10500,
    "intel core i5-12400f":     14000,
    "intel core i5-13400f":     16500,
    "intel core i5-13600k":     24000,
    "intel core i7-13700k":     37000,
    "intel core i9-13900k":     55000,
    "intel core i5-14600k":     26000,
    "intel core i7-14700k":     40000,
    # GPUs
    "nvidia geforce rtx 3060":  28000,
    "nvidia geforce rtx 3060 ti": 32000,
    "nvidia geforce rtx 3070":  38000,
    "nvidia geforce rtx 3080":  55000,
    "nvidia geforce rtx 4060":  33000,
    "nvidia geforce rtx 4060 ti": 42000,
    "nvidia geforce rtx 4070":  55000,
    "nvidia geforce rtx 4070 ti": 72000,
    "nvidia geforce rtx 4080":  110000,
    "nvidia geforce rtx 4090":  170000,
    "amd radeon rx 6600":       22000,
    "amd radeon rx 6650 xt":    25000,
    "amd radeon rx 6700 xt":    32000,
    "amd radeon rx 7600":       28000,
    "amd radeon rx 7700 xt":    36000,
    "amd radeon rx 7800 xt":    45000,
    "amd radeon rx 7900 xt":    65000,
    # RAM
    "corsair vengeance 16gb ddr4": 3500,
    "corsair vengeance 32gb ddr4": 6500,
    "g.skill ripjaws 16gb ddr4":   3200,
    "g.skill ripjaws 32gb ddr4":   6000,
    "kingston fury beast 16gb ddr4": 3300,
    "kingston fury beast 32gb ddr4": 6200,
    "corsair vengeance 16gb ddr5": 5500,
    "corsair vengeance 32gb ddr5": 10000,
    "g.skill trident z5 32gb ddr5": 11000,
    # Motherboards
    "asus prime b550m-a":        9500,
    "asus prime b550-plus":      11000,
    "msi b550 tomahawk":         13500,
    "gigabyte b550 aorus elite": 14000,
    "asus rog strix b550-f":     18000,
    "msi mag b650 tomahawk":     18000,
    "asus prime b650-plus":      16000,
    "gigabyte b650 aorus elite": 20000,
    "asus rog strix z790-e":     45000,
    "msi meg z790 ace":          55000,
    # Storage
    "samsung 970 evo plus 1tb":  7500,
    "samsung 980 pro 1tb":       8500,
    "wd black sn770 1tb":        5800,
    "wd blue sn570 1tb":         5000,
    "seagate barracuda 1tb hdd": 3200,
    "seagate barracuda 2tb hdd": 4500,
    "kingston nv2 1tb":          4500,
    "crucial p3 1tb":            4800,
    # PSUs
    "corsair cv550":             4500,
    "corsair cv650":             5200,
    "corsair rm750x":            9000,
    "seasonic focus gx-650":     8500,
    "antec neo eco 650w":        4800,
    "cooler master mwe 650w":    5000,
    "deepcool pq650m":           5500,
    # Cases
    "nzxt h510":                 7500,
    "cooler master masterbox q300l": 4500,
    "phanteks eclipse p400a":    9000,
    "fractal design meshify c":  9500,
    "corsair 4000d airflow":     9000,
    "antec p81 flow":            6000,
    # Coolers
    "cooler master hyper 212":   2500,
    "noctua nh-d15":             9000,
    "be quiet pure rock 2":      3500,
    "arctic freezer 34":         3000,
    "deepcool ak620":            4500,
    "thermalright peerless assassin 120": 3800,
}


# ── Cache helpers ──────────────────────────────────────────────────────────

def _cache_key(name: str) -> str:
    return hashlib.md5(name.lower().strip().encode()).hexdigest()


async def _get_cached(name: str) -> Optional[float]:
    key = _cache_key(name)
    doc = await price_cache_collection.find_one({"_id": key})
    if not doc:
        return None
    cached_at: datetime = doc.get("cached_at", datetime.min)
    if cached_at.tzinfo is None:
        cached_at = cached_at.replace(tzinfo=timezone.utc)
    age = datetime.now(timezone.utc) - cached_at
    if age > timedelta(hours=CACHE_TTL_HOURS):
        return None
    return doc.get("price")


async def _set_cached(name: str, price: float) -> None:
    key = _cache_key(name)
    await price_cache_collection.update_one(
        {"_id": key},
        {"$set": {"name": name, "price": price, "cached_at": datetime.now(timezone.utc)}},
        upsert=True,
    )


# ── Fallback lookup ────────────────────────────────────────────────────────

def _fallback_price(name: str) -> Optional[float]:
    """Fuzzy match against the curated INR table."""
    name_lc = name.lower()
    # Exact match
    if name_lc in FALLBACK_PRICES_INR:
        return FALLBACK_PRICES_INR[name_lc]
    # Partial match — longest key that is a substring of the component name wins
    best_key, best_price = None, None
    for key, price in FALLBACK_PRICES_INR.items():
        if key in name_lc and (best_key is None or len(key) > len(best_key)):
            best_key, best_price = key, price
    return best_price


# ── Amazon India scraper ───────────────────────────────────────────────────

async def _scrape_amazon_in(component_name: str) -> Optional[float]:
    """
    Search Amazon.in for the component and return the first listed price in INR.
    Returns None on any network/parse error.
    """
    search_term = re.sub(r"[^\w\s]", " ", component_name).strip()
    url = f"https://www.amazon.in/s?k={search_term.replace(' ', '+')}&i=computers"

    try:
        async with httpx.AsyncClient(
            timeout=10.0,
            follow_redirects=True,
            headers=_headers(),
        ) as client:
            resp = await client.get(url)
            if resp.status_code != 200:
                logger.warning("[price] Amazon returned %d for %s", resp.status_code, component_name)
                return None

        soup = BeautifulSoup(resp.text, "lxml")

        # Try multiple CSS selectors (Amazon changes them frequently)
        price_selectors = [
            "span.a-price > span.a-offscreen",
            "span[data-a-color='base'] .a-offscreen",
            ".s-price-instructions-style span.a-offscreen",
        ]
        for sel in price_selectors:
            el = soup.select_one(sel)
            if el:
                raw = el.get_text(strip=True)
                # Remove ₹ and commas, parse the number
                cleaned = re.sub(r"[^\d.]", "", raw)
                if cleaned:
                    price = float(cleaned)
                    if 100 < price < 10_000_000:   # sanity check
                        logger.info("[price] Amazon scraped %s → ₹%.0f", component_name, price)
                        return price

        logger.warning("[price] Could not parse price for %s from Amazon", component_name)
        return None

    except Exception as exc:
        logger.warning("[price] Scrape error for %s: %s", component_name, exc)
        return None


# ── Public API ─────────────────────────────────────────────────────────────

async def get_price_inr(component_name: str) -> Optional[float]:
    """
    Main entry point.

    Priority order:
      1. MongoDB cache (< 24 h old)
      2. Amazon India live scrape
      3. Curated fallback table
    """
    # 1. Cache
    cached = await _get_cached(component_name)
    if cached is not None:
        logger.info("[price] Cache hit: %s → ₹%.0f", component_name, cached)
        return cached

    # 2. Live scrape
    live = await _scrape_amazon_in(component_name)
    if live is not None:
        await _set_cached(component_name, live)
        return live

    # 3. Curated fallback
    fallback = _fallback_price(component_name)
    if fallback is not None:
        logger.info("[price] Fallback price: %s → ₹%.0f", component_name, fallback)
        await _set_cached(component_name, fallback)
        return fallback

    return None


async def enrich_build_with_prices(build_items: list[dict], currency: str = "INR") -> list[dict]:
    """
    Given a list of build component dicts (each with at least a "name" field),
    fetch real-time prices and update the "price" field in-place.

    Only enriches with INR prices when currency == "INR".
    For other currencies the LLM-provided price is kept as-is.
    """
    if currency.upper() != "INR":
        return build_items   # Only real-time prices for INR for now

    async def _enrich_one(item: dict) -> dict:
        name = item.get("name", "")
        if not name:
            return item
        price = await get_price_inr(name)
        if price is not None:
            item = dict(item)          # avoid mutating the original
            item["price"] = price
        return item

    enriched = await asyncio.gather(*[_enrich_one(item) for item in build_items])
    return list(enriched)
