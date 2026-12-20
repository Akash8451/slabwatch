import json
import re
from pathlib import Path
from datetime import datetime, timezone

TARIFFS_PATH = Path(__file__).parent / "tariffs.json"
with TARIFFS_PATH.open("r", encoding="utf-8") as f:
    TARIFFS = json.load(f)

HEATER_KW = 2.0  # Standard 2 kW room heater / geyser = 2 units/hour


def get_tariff(discom_code: str) -> dict:
    if discom_code not in TARIFFS:
        return TARIFFS["UPPCL_URBAN"]
    return TARIFFS[discom_code]


def compute_bill(units: float, sanctioned_load_kw: float, discom_code: str) -> dict:
    tariff = get_tariff(discom_code)
    units = max(0.0, float(units))
    remaining = units
    prev_limit = 0.0
    energy_charge = 0.0
    breakdown = []
    current_slab_index = 0
    next_slab_threshold = None
    next_slab_rate = None

    slabs = tariff["slabs"]
    for idx, slab in enumerate(slabs):
        upto = slab["upto"]
        rate = float(slab["rate"])
        if upto is None:
            slab_units = remaining
        else:
            capacity = float(upto) - prev_limit
            slab_units = min(remaining, capacity)

        if slab_units > 0:
            cost = round(slab_units * rate, 2)
            energy_charge += cost
            breakdown.append({
                "label": slab["label"],
                "units": round(slab_units, 2),
                "rate": rate,
                "cost": cost,
            })
            current_slab_index = idx
            remaining -= slab_units

        if upto is not None:
            if units <= upto and next_slab_threshold is None:
                next_slab_threshold = float(upto)
                if idx + 1 < len(slabs):
                    next_slab_rate = float(slabs[idx + 1]["rate"])
            prev_limit = float(upto)

    fixed_charge = round(float(sanctioned_load_kw) * float(tariff["fixed_charge_per_kw"]), 2)
    duty = round(energy_charge * (float(tariff.get("duty_percent", 0.0)) / 100.0), 2)
    total = round(energy_charge + fixed_charge + duty, 2)

    return {
        "discom": discom_code,
        "discomName": tariff["name"],
        "units": round(units, 2),
        "energyCharge": round(energy_charge, 2),
        "fixedCharge": fixed_charge,
        "electricityDuty": duty,
        "totalBill": total,
        "currentSlab": slabs[current_slab_index]["label"],
        "currentRate": float(slabs[current_slab_index]["rate"]),
        "nextSlabThreshold": next_slab_threshold,
        "nextSlabRate": next_slab_rate,
        "breakdown": breakdown,
    }


def project_cycle(
    latest_kwh: float,
    cycle_start_kwh: float,
    cycle_start_day: int,
    sanctioned_load_kw: float,
    discom_code: str,
    now_dt: datetime | None = None,
    days_in_cycle: int = 30,
) -> dict:
    now_dt = now_dt or datetime.now(timezone.utc)
    day_of_month = now_dt.day
    if day_of_month >= cycle_start_day:
        days_elapsed = max(1, day_of_month - cycle_start_day + 1)
    else:
        days_elapsed = max(1, (days_in_cycle - cycle_start_day) + day_of_month + 1)
    days_elapsed = min(days_elapsed, days_in_cycle)
    days_remaining = max(1, days_in_cycle - days_elapsed)

    used_units = max(0.0, round(float(latest_kwh) - float(cycle_start_kwh), 2))
    daily_burn_rate = round(used_units / days_elapsed, 2)
    projected_units = round(daily_burn_rate * days_in_cycle, 2)

    current_bill = compute_bill(used_units, sanctioned_load_kw, discom_code)
    projected_bill = compute_bill(projected_units, sanctioned_load_kw, discom_code)

    tariff = get_tariff(discom_code)
    thresholds = [float(s["upto"]) for s in tariff["slabs"] if s["upto"] is not None]
    next_threshold = next((t for t in thresholds if used_units <= t), None)

    slab_risk = "GREEN"
    units_over_target = 0.0
    heater_hours_to_cut_per_day = 0.0
    potential_savings_inr = 0.0
    recommendation = "Usage is safely within your current tariff slab."

    if next_threshold is not None:
        units_left_in_slab = round(next_threshold - used_units, 2)
        if projected_units > next_threshold:
            slab_risk = "RED"
            units_over_target = round(projected_units - next_threshold, 2)
            heater_hours_to_cut_per_day = round(units_over_target / (days_remaining * HEATER_KW), 2)
            capped_bill = compute_bill(next_threshold, sanctioned_load_kw, discom_code)
            potential_savings_inr = round(projected_bill["totalBill"] - capped_bill["totalBill"], 2)
            recommendation = (
                f"Projected to cross {int(next_threshold)} units by {units_over_target:.1f} units. "
                f"Cut ~{heater_hours_to_cut_per_day:.1f} hrs/day of 2 kW heater/geyser use "
                f"over the next {days_remaining} days to save ~Rs {potential_savings_inr:.0f}."
            )
        elif projected_units >= next_threshold * 0.85:
            slab_risk = "AMBER"
            recommendation = (
                f"Approaching the {int(next_threshold)}-unit slab ({units_left_in_slab:.1f} units left). "
                f"Keep daily usage under {round(units_left_in_slab / days_remaining, 1)} units/day."
            )
        else:
            recommendation = (
                f"On track at {daily_burn_rate:.1f} units/day with {units_left_in_slab:.1f} units "
                f"left before the {int(next_threshold)}-unit slab."
            )
    else:
        slab_risk = "RED"
        recommendation = (
            f"Already in the highest tariff slab ({current_bill['currentSlab']}). "
            f"Cutting 1 hr/day of 2 kW heater saves ~Rs {round(days_remaining * HEATER_KW * current_bill['currentRate'], 0):.0f} this cycle."
        )

    return {
        "usedUnits": used_units,
        "daysElapsed": days_elapsed,
        "daysRemaining": days_remaining,
        "dailyBurnRate": daily_burn_rate,
        "projectedUnits": projected_units,
        "slabRisk": slab_risk,
        "targetSlabThreshold": next_threshold,
        "unitsOverTarget": units_over_target,
        "heaterHoursToCutPerDay": heater_hours_to_cut_per_day,
        "potentialSavingsInr": potential_savings_inr,
        "recommendation": recommendation,
        "currentBill": current_bill,
        "projectedBill": projected_bill,
    }


def extract_meter_kwh_from_rekognition(blocks: list[dict], min_kwh: float | None = None) -> dict:
    """
    Filters Rekognition LINE/WORD blocks to identify the primary LCD kWh reading.
    Prioritizes larger bounding-box height (main LCD digits are tallest on digital meters)
    and rejects dates, years, serial numbers, and voltage/Hz labels.
    """
    candidates = []
    pattern = re.compile(r"\b(\d{3,6}(?:\.\d)?)\b")

    for block in blocks:
        if block.get("BlockType") not in ("WORD", "LINE"):
            continue
        raw_text = (block.get("Text") or "").strip()
        if not raw_text:
            continue
        upper = raw_text.upper()
        if any(tok in upper for tok in ("HZ", "VOLT", "240V", "230V", "AMP", "SR", "S/N", "DATE", "2024", "2025", "2026")):
            continue
        if "/" in raw_text or ":" in raw_text:
            continue

        matches = pattern.findall(raw_text.replace(",", ""))
        if not matches:
            continue

        bbox = (block.get("Geometry") or {}).get("BoundingBox") or {}
        height = float(bbox.get("Height", 0.01))
        confidence = float(block.get("Confidence", 0.0))

        for m in matches:
            val = float(m)
            if val <= 0 or val > 999999:
                continue
            type_bonus = 1.15 if block.get("BlockType") == "WORD" else 1.0
            sanity_bonus = 1.25 if (min_kwh is not None and val >= min_kwh) else 1.0
            score = height * (confidence / 100.0) * type_bonus * sanity_bonus
            candidates.append({
                "kwh": val,
                "rawText": raw_text,
                "confidence": round(confidence, 2),
                "bboxHeight": round(height, 4),
                "score": round(score, 6),
            })

    if not candidates:
        return {
            "kwh": None,
            "confidence": 0.0,
            "candidates": [],
            "needsManualReview": True,
        }

    candidates.sort(key=lambda c: c["score"], reverse=True)
    best = candidates[0]
    return {
        "kwh": best["kwh"],
        "confidence": best["confidence"],
        "rawText": best["rawText"],
        "candidates": candidates[:5],
        "needsManualReview": best["confidence"] < 85.0,
    }
