"""Deterministic attribution + spatial proximity -> 4-tier intervention policy engine."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any


@dataclass(frozen=True)
class InterventionTier:
    """Metadata and unit cost for an intervention tier."""

    tier_id: int
    name: str
    label: str
    unit_cost_usd: int


TIERS: dict[int, InterventionTier] = {
    1: InterventionTier(
        tier_id=1,
        name="MOBILE_CLINIC_VAN",
        label="Tier 1: Mobile Clinic Van (Double-Jeopardy Offline Desert)",
        unit_cost_usd=180_000,
    ),
    2: InterventionTier(
        tier_id=2,
        name="WIRELINE_SUBSIDY",
        label="Tier 2: Wireline Broadband Subsidy",
        unit_cost_usd=120_000,
    ),
    3: InterventionTier(
        tier_id=3,
        name="CELLULAR_TABLET_KIT",
        label="Tier 3: Cellular-Enabled Tablet Kit",
        unit_cost_usd=35_000,
    ),
    4: InterventionTier(
        tier_id=4,
        name="TELEHEALTH_KIOSK",
        label="Tier 4: Library / FQHC Telehealth Kiosk",
        unit_cost_usd=25_000,
    ),
}

DEFAULT_TIER_CAPS: dict[str, int] = {
    "MOBILE_CLINIC_VAN": 999,
    "WIRELINE_SUBSIDY": 999,
    "CELLULAR_TABLET_KIT": 999,
    "TELEHEALTH_KIOSK": 999,
}


def _attribution_map(top_feature_attributions: list[dict[str, Any]] | None) -> dict[str, float]:
    """Convert BQML top_feature_attributions structs into {feature: attribution}."""
    if not top_feature_attributions:
        return {}
    result: dict[str, float] = {}
    for item in top_feature_attributions:
        feature = str(item.get("feature", ""))
        attr = float(item.get("attribution", 0.0) or 0.0)
        if feature:
            result[feature] = attr
    return result


def classify_tract_intervention(tract: dict[str, Any]) -> dict[str, Any]:
    """Deterministically assign one of 4 intervention tiers from attributions & distance.

    Prevents video-only interventions (tablets) in double-jeopardy offline deserts
    where households lack both connectivity and physical clinic/vehicle access.
    """
    attrs = _attribution_map(tract.get("top_feature_attributions"))
    unserved_attr = attrs.get("unserved_bsl_share", 0.0)
    device_attr = attrs.get("no_device_share", 0.0) + attrs.get("cellular_only_share", 0.0)
    unserved_share = float(tract.get("unserved_bsl_share") or 0.0)
    no_vehicle_share = float(tract.get("no_vehicle_share") or 0.0)
    nearest_safety_net_km = float(tract.get("nearest_safety_net_km") or 0.0)
    closures_within_25km = int(tract.get("closures_within_25km") or 0)
    poverty_rate = float(tract.get("poverty_rate") or 0.0)

    is_offline_desert = (
        (unserved_share >= 0.15 or unserved_attr > 0.25)
        and (nearest_safety_net_km >= 15.0 or closures_within_25km > 0)
        and no_vehicle_share >= 0.08
    )

    rec_tier = str(tract.get("recommended_tier") or "").strip().lower()
    if rec_tier == "van":
        tier = TIERS[1]
        rationale = (
            f"Recommended intervention: Mobile Clinic Van for offline desert / high closure impact "
            f"(nearest_safety_net_km={nearest_safety_net_km:.1f}, closures_within_25km={closures_within_25km})."
        )
    elif rec_tier == "wireline":
        tier = TIERS[2]
        rationale = f"Recommended intervention: Wireline Broadband Subsidy (unserved_bsl_share={unserved_share:.2f})."
    elif rec_tier == "tablet":
        tier = TIERS[3]
        rationale = f"Recommended intervention: Cellular-Enabled Tablet Kit."
    elif rec_tier == "kiosk":
        tier = TIERS[4]
        rationale = f"Recommended intervention: Telehealth Kiosk for community anchor site."
    elif is_offline_desert:
        tier = TIERS[1]
        rationale = (
            f"Double-jeopardy offline desert: unserved_bsl_share={unserved_share:.2f}, "
            f"nearest_safety_net_km={nearest_safety_net_km:.1f}, "
            f"closures_within_25km={closures_within_25km}, no_vehicle_share={no_vehicle_share:.2f}. "
            "Tablets alone would fail without signal or transit."
        )
    elif unserved_attr > 0.0 and unserved_attr >= device_attr and unserved_share >= 0.12:
        tier = TIERS[2]
        rationale = (
            f"Infrastructure deficit: unserved_bsl_share attribution ({unserved_attr:+.3f}) "
            f"leads device attribution ({device_attr:+.3f}) with unserved_bsl_share={unserved_share:.2f}."
        )
    elif device_attr > 0.0 and unserved_share < 0.20:
        tier = TIERS[3]
        rationale = (
            f"Hardware/device deficit: no_device + cellular_only attribution ({device_attr:+.3f}) "
            f"in a tract with sufficient signal (unserved_bsl_share={unserved_share:.2f})."
        )
    else:
        tier = TIERS[4]
        rationale = (
            f"Shared anchor access: nearby safety-net clinic ({nearest_safety_net_km:.1f} km) "
            f"and poverty_rate={poverty_rate:.2f} favor a library/FQHC telehealth kiosk."
        )

    return {
        "tier_id": tier.tier_id,
        "intervention_type": tier.name,
        "intervention_label": tier.label,
        "unit_cost_usd": tier.unit_cost_usd,
        "rationale": rationale,
    }


def apply_budget_and_caps(
    classified_tracts: list[dict[str, Any]],
    budget_usd: int | None = None,
    tier_caps: dict[str, int] | None = None,
) -> dict[str, Any]:
    """Greedily allocate ranked tracts within optional budget and per-tier unit caps."""
    caps = {**DEFAULT_TIER_CAPS, **(tier_caps or {})}
    counts: dict[str, int] = {t.name: 0 for t in TIERS.values()}
    allocated: list[dict[str, Any]] = []
    deferred: list[dict[str, Any]] = []
    spent_usd = 0

    for tract in classified_tracts:
        t_name = tract["intervention_type"]
        cost = int(tract["unit_cost_usd"])
        within_cap = counts[t_name] < caps.get(t_name, 999)
        within_budget = budget_usd is None or (spent_usd + cost) <= budget_usd

        if within_cap and within_budget:
            counts[t_name] += 1
            spent_usd += cost
            allocated.append(tract)
        else:
            reason = "tier_cap_reached" if not within_cap else "budget_exhausted"
            deferred.append({**tract, "deferred_reason": reason})

    return {
        "allocated_tracts": allocated,
        "deferred_tracts": deferred,
        "summary": {
            "allocated_count": len(allocated),
            "deferred_count": len(deferred),
            "total_cost_usd": spent_usd,
            "budget_usd": budget_usd,
            "counts_by_tier": counts,
        },
    }
