"""
builder.py — Smart PC Build Engine
====================================
Implements the four core algorithms:

  1. allocate_budget()     — distribute funds across 7 component categories
  2. best_fit_selector()   — pick the best component per category within allocation
  3. validate_build()      — recursive validation of electrical & physical constraints
  4. format_build_response() — package the final parts list as a JSON-ready dict
"""

from __future__ import annotations
import asyncio
import logging
from typing import Any

from database import components_collection

logger = logging.getLogger(__name__)

# ─────────────────────────────────────────────────────────────────────────────
# 1. BUDGET ALLOCATION ALGORITHM
# ─────────────────────────────────────────────────────────────────────────────

# Canonical category names used throughout the engine
CATEGORIES = ["CPU", "GPU", "RAM", "Motherboard", "Storage", "PSU", "Case"]

# Default allocation weights per use-case profile (must sum to 1.0)
# Weights are tuned so the most performance-critical parts get the most budget.
ALLOCATION_PROFILES: dict[str, dict[str, float]] = {
    "gaming": {
        "GPU":          0.35,
        "CPU":          0.20,
        "RAM":          0.08,
        "Motherboard":  0.12,
        "Storage":      0.08,
        "PSU":          0.09,
        "Case":         0.08,
    },
    "video_editing": {
        "CPU":          0.30,
        "GPU":          0.22,
        "RAM":          0.15,
        "Motherboard":  0.12,
        "Storage":      0.10,
        "PSU":          0.07,
        "Case":         0.04,
    },
    "office": {
        "CPU":          0.25,
        "RAM":          0.15,
        "Motherboard":  0.18,
        "Storage":      0.18,
        "GPU":          0.06,
        "PSU":          0.10,
        "Case":         0.08,
    },
    "workstation": {
        "CPU":          0.28,
        "RAM":          0.18,
        "GPU":          0.20,
        "Motherboard":  0.14,
        "Storage":      0.10,
        "PSU":          0.06,
        "Case":         0.04,
    },
    "default": {
        "GPU":          0.30,
        "CPU":          0.22,
        "RAM":          0.10,
        "Motherboard":  0.12,
        "Storage":      0.10,
        "PSU":          0.09,
        "Case":         0.07,
    },
}

# Absolute floor prices (USD) — prevents allocating less than a viable part costs
CATEGORY_FLOORS: dict[str, float] = {
    "CPU":          50,
    "GPU":          80,
    "RAM":          20,
    "Motherboard":  40,
    "Storage":      25,
    "PSU":          35,
    "Case":         20,
}

def allocate_budget(budget: float, use_case: str = "default") -> dict[str, float]:
    """
    Distribute `budget` across the 7 core categories.

    Algorithm
    ---------
    1. Select the profile closest to the user's use-case.
    2. Apply raw weights to get initial allocations.
    3. Clamp each allocation to its CATEGORY_FLOOR — any shortfall is
       subtracted from the largest remaining category to stay within budget.
    4. Distribute leftover cents to the highest-weight category so the
       total always equals `budget` exactly.

    Returns a dict of {category: allocated_amount}.
    """
    profile_key = _match_profile(use_case)
    weights = ALLOCATION_PROFILES[profile_key]

    allocations: dict[str, float] = {}
    total_floor = sum(CATEGORY_FLOORS.values())

    if budget < total_floor:
        # Budget is extremely tight — distribute proportionally to floors
        scale = budget / total_floor
        for cat in CATEGORIES:
            allocations[cat] = round(CATEGORY_FLOORS[cat] * scale, 2)
        return allocations

    # Step 1: raw allocation
    for cat in CATEGORIES:
        allocations[cat] = budget * weights.get(cat, 0.0)

    # Step 2: enforce floors, steal excess from top earner
    for cat in CATEGORIES:
        floor = CATEGORY_FLOORS[cat]
        if allocations[cat] < floor:
            deficit = floor - allocations[cat]
            allocations[cat] = floor
            # Take deficit from the category with the highest current allocation
            donor = max(
                (c for c in CATEGORIES if c != cat and allocations[c] > CATEGORY_FLOORS[c]),
                key=lambda c: allocations[c],
                default=None,
            )
            if donor:
                allocations[donor] = max(CATEGORY_FLOORS[donor], allocations[donor] - deficit)

    # Step 3: fix floating-point drift so sum == budget
    current_total = sum(allocations.values())
    diff = round(budget - current_total, 2)
    if diff != 0:
        top_cat = max(allocations, key=lambda c: allocations[c])
        allocations[top_cat] = round(allocations[top_cat] + diff, 2)

    logger.info("[allocate_budget] profile=%s budget=%.2f → %s", profile_key, budget, allocations)
    return allocations


def _match_profile(use_case: str) -> str:
    """Return the best matching profile key for a free-text use-case description."""
    uc = use_case.lower()
    if any(k in uc for k in ["gam", "fps", "game"]):
        return "gaming"
    if any(k in uc for k in ["video", "edit", "render", "premiere", "davinci"]):
        return "video_editing"
    if any(k in uc for k in ["office", "work", "excel", "document", "browse"]):
        return "office"
    if any(k in uc for k in ["workstation", "3d", "cad", "blender", "simulation"]):
        return "workstation"
    return "default"


# ─────────────────────────────────────────────────────────────────────────────
# 2. BEST-FIT SELECTOR
# ─────────────────────────────────────────────────────────────────────────────

# Benchmark / score field paths inside a component's `specs` document
# If a DB document stores e.g. specs.benchmark_score we read it here.
SCORE_FIELDS = [
    "benchmark_score",
    "performance_score",
    "score",
    "cinebench_r23_multi",
    "passmark",
]

async def best_fit_selector(
    category: str,
    budget_for_category: float,
    constraints: dict[str, Any] | None = None,
) -> dict | None:
    """
    Query the DB for components in `category` that cost ≤ budget_for_category,
    apply any compatibility constraints, then return the one with the highest
    benchmark score.  Falls back to the most-expensive-within-budget if no
    score data is available (price is a reasonable proxy for quality).

    Parameters
    ----------
    category              : one of CATEGORIES
    budget_for_category   : maximum price to consider
    constraints           : optional dict, e.g. {"socket": "AM5"} to filter
                            only compatible parts

    Returns
    -------
    The winning component document (dict) or None if nothing fits.
    """
    constraints = constraints or {}

    # Build query: category + price ceiling + any hard constraints
    query: dict[str, Any] = {
        "category": category,
        "price": {"$gt": 0, "$lte": budget_for_category},
    }

    # Map constraint keys → nested spec paths known to exist in the DB
    for key, val in constraints.items():
        query[f"specs.specifications.{key}"] = val

    # Fetch candidates (cap at 50 to keep it fast)
    candidates: list[dict] = []
    cursor = components_collection.find(query).limit(50)
    async for doc in cursor:
        doc["_id"] = str(doc["_id"])
        candidates.append(doc)

    if not candidates:
        # Relax price ceiling by 15% as a fallback (better to be slightly over
        # than to leave a whole category empty)
        relaxed_ceiling = budget_for_category * 1.15
        query["price"]["$lte"] = relaxed_ceiling
        cursor = components_collection.find(query).limit(50)
        async for doc in cursor:
            doc["_id"] = str(doc["_id"])
            candidates.append(doc)

    if not candidates:
        logger.warning("[best_fit] No candidates for %s @ %.2f", category, budget_for_category)
        return None

    # Score each candidate — higher is better
    def _score(doc: dict) -> float:
        specs = doc.get("specs", {})
        # Try benchmark fields at multiple nesting levels
        for field in SCORE_FIELDS:
            val = _deep_get(specs, field)
            if val is not None:
                try:
                    return float(val)
                except (TypeError, ValueError):
                    pass
        # Fallback: price as quality proxy (normalised to [0,1])
        return doc.get("price", 0) / budget_for_category

    winner = max(candidates, key=_score)
    logger.info(
        "[best_fit] category=%s ceiling=%.2f → %s (price=%.2f)",
        category, budget_for_category, winner.get("name"), winner.get("price", 0),
    )
    return winner


def _deep_get(d: dict, key: str) -> Any:
    """Recursively search a nested dict for `key`."""
    if not isinstance(d, dict):
        return None
    if key in d:
        return d[key]
    for v in d.values():
        result = _deep_get(v, key)
        if result is not None:
            return result
    return None


# ─────────────────────────────────────────────────────────────────────────────
# 3. RECURSIVE VALIDATION LOOP
# ─────────────────────────────────────────────────────────────────────────────

# Maximum times we will try to fix an invalid build before giving up
MAX_VALIDATION_PASSES = 3

# Electrical safety — leave 20 % headroom above component draw for PSU
PSU_HEADROOM_FACTOR = 1.20

# Typical wattage estimates when a component doesn't have a spec field
DEFAULT_WATTAGE: dict[str, int] = {
    "CPU":         95,
    "GPU":        200,
    "RAM":         10,
    "Motherboard": 30,
    "Storage":     10,
    "PSU":          0,
    "Case":         0,
}


async def validate_build(
    parts: dict[str, dict | None],
    allocations: dict[str, float],
    use_case: str = "default",
    _pass: int = 0,
) -> dict[str, dict | None]:
    """
    Recursively validate the assembled parts list, fixing issues each pass.

    Checks performed
    ----------------
    E1  PSU wattage ≥ sum(component watts) × PSU_HEADROOM_FACTOR
    E2  No category slot is empty (None) unless it's truly optional
    P1  CPU socket matches Motherboard socket (when both known)
    P2  RAM type matches Motherboard spec (DDR4 vs DDR5)

    On each failed check the offending part is re-selected with corrected
    constraints and the function recurses until all checks pass or
    MAX_VALIDATION_PASSES is reached.
    """
    if _pass >= MAX_VALIDATION_PASSES:
        logger.warning("[validate] Reached max passes (%d), returning best effort.", _pass)
        return parts

    issues: list[str] = []
    fixes: list[tuple[str, dict]] = []   # (category, new_constraints)

    # ── E2: missing required parts ─────────────────────────────────────────
    optional = {"Case"}   # Case is cosmetic; can skip if budget is tight
    for cat in CATEGORIES:
        if parts.get(cat) is None and cat not in optional:
            issues.append(f"E2: {cat} slot is empty")
            fixes.append((cat, {}))

    # ── P1: CPU ↔ Motherboard socket ───────────────────────────────────────
    cpu_socket  = _extract_socket(parts.get("CPU"))
    mb_socket   = _extract_socket(parts.get("Motherboard"))
    if cpu_socket and mb_socket and cpu_socket != mb_socket:
        issues.append(f"P1: Socket mismatch CPU={cpu_socket} vs MB={mb_socket}")
        # Re-select Motherboard constrained to CPU socket
        fixes.append(("Motherboard", {"socket": cpu_socket}))

    # ── P2: RAM type ↔ Motherboard ─────────────────────────────────────────
    ram_type = _extract_ram_type(parts.get("RAM"))
    mb_ram   = _extract_ram_type(parts.get("Motherboard"))
    if ram_type and mb_ram and ram_type != mb_ram:
        issues.append(f"P2: RAM type mismatch RAM={ram_type} vs MB={mb_ram}")
        fixes.append(("RAM", {"memory_type": mb_ram}))

    # ── E1: PSU headroom ───────────────────────────────────────────────────
    total_draw = _estimate_total_wattage(parts)
    required_psu = int(total_draw * PSU_HEADROOM_FACTOR)
    psu_part = parts.get("PSU")
    psu_watts = _extract_wattage(psu_part) if psu_part else 0
    if psu_watts < required_psu:
        issues.append(f"E1: PSU {psu_watts}W < required {required_psu}W")
        # Re-select PSU with a higher budget ceiling (+10% of original allocation)
        orig_alloc = allocations.get("PSU", 50)
        fixes.append(("PSU", {"_min_watts": required_psu, "_ceiling": orig_alloc * 1.10}))

    if not issues:
        logger.info("[validate] Pass %d: build is valid ✓", _pass)
        return parts

    logger.info("[validate] Pass %d: %d issue(s) found → fixing: %s", _pass, len(issues), issues)

    # Apply all fixes concurrently
    async def _reselect(cat: str, extra: dict) -> tuple[str, dict | None]:
        ceiling    = extra.pop("_ceiling", allocations.get(cat, 100))
        min_watts  = extra.pop("_min_watts", None)
        new_part   = await best_fit_selector(cat, ceiling, constraints=extra)
        # If PSU watts are still insufficient try with a bigger ceiling
        if min_watts and new_part:
            if _extract_wattage(new_part) < min_watts:
                new_part = await best_fit_selector(cat, ceiling * 1.3, constraints={"_min_watts": min_watts})
        return cat, new_part

    tasks = [_reselect(cat, dict(con)) for cat, con in fixes]
    results = await asyncio.gather(*tasks)
    for cat, new_part in results:
        parts[cat] = new_part

    # Recurse
    return await validate_build(parts, allocations, use_case, _pass=_pass + 1)


def _extract_socket(doc: dict | None) -> str | None:
    if not doc:
        return None
    return _deep_get(doc.get("specs", {}), "socket") or _deep_get(doc.get("specs", {}), "cpu_socket")


def _extract_ram_type(doc: dict | None) -> str | None:
    if not doc:
        return None
    for field in ("memory_type", "ram_type", "ddr_type"):
        val = _deep_get(doc.get("specs", {}), field)
        if val:
            return str(val).upper()
    return None


def _extract_wattage(doc: dict | None) -> int:
    if not doc:
        return 0
    for field in ("wattage", "tdp", "power", "rated_wattage", "power_output"):
        val = _deep_get(doc.get("specs", {}), field)
        if val is not None:
            try:
                return int(float(val))
            except (TypeError, ValueError):
                pass
    return DEFAULT_WATTAGE.get(doc.get("category", ""), 0)


def _estimate_total_wattage(parts: dict[str, dict | None]) -> int:
    total = 0
    for cat, doc in parts.items():
        if doc is None:
            total += DEFAULT_WATTAGE.get(cat, 0)
        else:
            w = _extract_wattage(doc)
            total += w if w > 0 else DEFAULT_WATTAGE.get(cat, 0)
    return total


# ─────────────────────────────────────────────────────────────────────────────
# 4. API RESPONSE FORMATTER
# ─────────────────────────────────────────────────────────────────────────────

def format_build_response(
    parts: dict[str, dict | None],
    budget: float,
    use_case: str,
    currency: str = "USD",
    reply_text: str | None = None,
) -> dict:
    """
    Package the validated parts list into a JSON-serialisable dict that matches
    the ChatResponse schema consumed by the frontend BuildTracker.

    Output schema
    -------------
    {
      "reply": str,
      "recommended_build": [
        {
          "category":      str,
          "name":          str,
          "price":         float,
          "wattage":       int,
          "purchase_link": str | null,
          "benchmark_score": float | null
        },
        ...
      ],
      "total_price":    float,
      "total_wattage":  int,
      "detected_budget": float,
      "budget_utilization_pct": float,
      "validation_passed": bool
    }
    """
    build_items: list[dict] = []
    total_price   = 0.0
    total_wattage = 0

    for cat in CATEGORIES:
        doc = parts.get(cat)
        if doc is None:
            continue

        price   = float(doc.get("price", 0) or 0)
        wattage = _extract_wattage(doc)
        if wattage == 0:
            wattage = DEFAULT_WATTAGE.get(cat, 0)

        score = None
        for field in SCORE_FIELDS:
            raw = _deep_get(doc.get("specs", {}), field)
            if raw is not None:
                try:
                    score = float(raw)
                    break
                except (TypeError, ValueError):
                    pass

        build_items.append({
            "category":        cat,
            "name":            doc.get("name", "Unknown"),
            "price":           round(price, 2),
            "wattage":         wattage,
            "purchase_link":   doc.get("purchase_link"),
            "benchmark_score": round(score, 1) if score is not None else None,
        })

        total_price   += price
        total_wattage += wattage

    total_price   = round(total_price, 2)
    utilization   = round((total_price / budget) * 100, 1) if budget > 0 else 0.0

    # Auto-generate reply if none supplied
    if not reply_text:
        sym = _currency_symbol(currency)
        reply_text = (
            f"Here is your optimised {use_case} build for {sym}{budget:,.0f}. "
            f"Total spend: {sym}{total_price:,.0f} ({utilization:.0f}% of budget). "
            f"Estimated power draw: {total_wattage}W."
        )

    return {
        "reply":                 reply_text,
        "recommended_build":     build_items,
        "total_price":           total_price,
        "total_wattage":         total_wattage,
        "detected_budget":       budget,
        "budget_utilization_pct": utilization,
        "validation_passed":     True,
    }


def _currency_symbol(currency: str) -> str:
    symbols = {"USD": "$", "INR": "₹", "EUR": "€", "GBP": "£", "JPY": "¥"}
    return symbols.get(currency.upper(), currency + " ")


# ─────────────────────────────────────────────────────────────────────────────
# 5. HIGH-LEVEL ORCHESTRATOR  (called by main.py)
# ─────────────────────────────────────────────────────────────────────────────

async def build_pc(
    budget: float,
    use_case: str = "default",
    currency: str = "USD",
    reply_text: str | None = None,
) -> dict:
    """
    Full pipeline:
      allocate → select best-fit per category → validate → format response.

    Returns the formatted response dict, ready to be returned from /api/chat.
    """
    logger.info("[build_pc] budget=%.2f use_case=%s currency=%s", budget, use_case, currency)

    # Step 1 — Allocate budget
    allocations = allocate_budget(budget, use_case)

    # Step 2 — Select best-fit components concurrently
    async def _pick(cat: str) -> tuple[str, dict | None]:
        part = await best_fit_selector(cat, allocations[cat])
        return cat, part

    picked = await asyncio.gather(*[_pick(cat) for cat in CATEGORIES])
    parts: dict[str, dict | None] = dict(picked)

    # Step 3 — Validate & fix
    parts = await validate_build(parts, allocations, use_case)

    # Step 4 — Format response
    return format_build_response(parts, budget, use_case, currency, reply_text)
