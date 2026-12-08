"""End-to-end check of every agent tool against live BigQuery.

Run from the repo root:  python3 farnaz/scripts/smoke_test.py
"""
import sys
sys.path.insert(0, ".")

from agent.agent import root_agent
from agent.tools import explain_and_allocate_tracts, get_model_evaluation, run_equity_audit
from agent.tools.closure_planner import plan_after_closure

results = []

def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + (f"  ({detail})" if detail else ""))

tools = [getattr(t, "__name__", type(t).__name__) for t in root_agent.tools]
check("agent loads with tools", "plan_after_closure" in tools, ", ".join(tools))

ev = get_model_evaluation().get("evaluation", {})
r2 = ev.get("r2_score")
check("ML.EVALUATE", r2 is not None and r2 < 0.95, f"R2={r2}, MAE={ev.get('mean_absolute_error')}")

plan = explain_and_allocate_tracts(state_code="NY", top_k_features=3, limit=10, budget_usd=1_800_000)
alloc = plan.get("allocated_tracts", [])
check("ML.EXPLAIN_PREDICT + tiers + budget", plan.get("status") != "error" and len(alloc) > 0,
      f"allocated={len(alloc)}, summary={plan.get('summary')}")
for t in alloc[:3]:
    print("   ", t.get("census_tract_geoid"), "| gap", t.get("predicted_gap_pts"),
          "|", t.get("intervention_type"), "| HRSA:", t.get("hrsa_site_name"), t.get("nearest_hrsa_site_km"))

geoids = [t["census_tract_geoid"] for t in alloc]
audit = run_equity_audit(tract_geoids=geoids, state_code="NY") if geoids else {"error": "no tracts"}
check("Equity Audit", "error" not in audit, str(audit.get("prioritized_tracts", {}))[:150])

a = plan_after_closure("CLS-NY-01", 15)
b = plan_after_closure("CLS-NY-01", 25)
check("Lockport 15/25 km", a.get("tract_count") == 6 and b.get("tract_count") == 9,
      f"{a.get('tract_count')} -> {b.get('tract_count')}")

print(f"\n{sum(results)}/{len(results)} checks passed")
sys.exit(0 if all(results) else 1)
