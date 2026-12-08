"""Unit tests for deterministic intervention tier classification and budget caps."""

import unittest

from AgentHack26.agent.config import AgentConfig
from AgentHack26.agent.tools.tier_classifier import apply_budget_and_caps, classify_tract_intervention


class TestTierClassifier(unittest.TestCase):
    def test_offline_desert_assigns_mobile_clinic_van(self) -> None:
        tract = {
            "census_tract_geoid": "28083950100",
            "unserved_bsl_share": 0.32,
            "no_vehicle_share": 0.14,
            "nearest_safety_net_km": 22.4,
            "closures_within_25km": 1,
            "poverty_rate": 0.29,
            "top_feature_attributions": [
                {"feature": "unserved_bsl_share", "attribution": 0.65},
            ],
        }
        result = classify_tract_intervention(tract)
        self.assertEqual(result["tier_id"], 1)
        self.assertEqual(result["intervention_type"], "MOBILE_CLINIC_VAN")

    def test_hardware_deficit_assigns_cellular_tablet_kit(self) -> None:
        tract = {
            "census_tract_geoid": "28049000100",
            "unserved_bsl_share": 0.04,
            "no_vehicle_share": 0.05,
            "nearest_safety_net_km": 3.2,
            "closures_within_25km": 0,
            "poverty_rate": 0.18,
            "top_feature_attributions": [
                {"feature": "no_device_share", "attribution": 0.55},
                {"feature": "cellular_only_share", "attribution": 0.25},
            ],
        }
        result = classify_tract_intervention(tract)
        self.assertEqual(result["tier_id"], 3)
        self.assertEqual(result["intervention_type"], "CELLULAR_TABLET_KIT")

    def test_budget_and_tier_caps_enforced(self) -> None:
        tracts = [
            {"census_tract_geoid": "01001020100", "intervention_type": "CELLULAR_TABLET_KIT", "unit_cost_usd": 35_000},
            {"census_tract_geoid": "01001020200", "intervention_type": "CELLULAR_TABLET_KIT", "unit_cost_usd": 35_000},
            {"census_tract_geoid": "01001020300", "intervention_type": "TELEHEALTH_KIOSK", "unit_cost_usd": 25_000},
        ]
        res = apply_budget_and_caps(tracts, budget_usd=65_000, tier_caps={"CELLULAR_TABLET_KIT": 1})
        self.assertEqual(res["summary"]["allocated_count"], 2)
        self.assertEqual(res["summary"]["total_cost_usd"], 60_000)
        self.assertEqual(res["deferred_tracts"][0]["deferred_reason"], "tier_cap_reached")

    def test_leading_zero_fips_preserved(self) -> None:
        cfg = AgentConfig(target_state="AL")
        self.assertEqual(cfg.state_fips, "01")


if __name__ == "__main__":
    unittest.main()
