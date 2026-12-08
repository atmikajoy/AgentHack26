# Lockport ADK Crash: Investigation and Fix

## Environment

- Project: qwiklabs-gcp-00-ccdff7b2d4b4
- Dataset: a4i_telehealth
- Agent: telehealth_equity_planner
- Closure: CLS-NY-01
- State: New York

## Original Failure

The ADK agent successfully evaluated the BigQuery ML model.

Verified metrics:

- R2: 0.39320106270436983
- MAE: 1.0570564614198672
- MSE: 1.8102902384757111

The next question caused the ADK CLI to terminate:

"Which tracts within 15 km of the Lockport closure should we review for outreach?"

## Root Cause

The original agent called:

explain_and_allocate_tracts()
  -> BigQueryRunner.explain_predict()
  -> BigQueryRunner.query()
  -> BigQuery job execution

The query referenced a nonexistent BigQuery view:

a4i_telehealth.v_tract_spatial_access

BigQuery returned:

google.api_core.exceptions.NotFound: 404

The exception was not handled, causing the ADK CLI session to terminate.

## Secondary Error

After the ADK CLI terminated, the follow-up question was entered into Bash.

Bash returned:

-bash: Keep: command not found

This was not a separate agent defect.

## Fixes Implemented

1. Added sarath/agent/tools/closure_planner.py.
2. Implemented plan_after_closure(closure_id, radius_km).
3. Used parameterized BigQuery SQL.
4. Reused the existing Lockport HRSA demonstration data.
5. Registered the tool in sarath/agent/agent.py.
6. Updated Sarath's agent instructions for Lockport follow-up questions.
7. Added controlled prediction error handling.

The original missing spatial-view dependency still requires a separate fix.

## Verified Data

15 km: 6 census tracts.

25 km: 9 census tracts.

Additional tracts: 3.

Newly included GEOIDs:

- 36063022901
- 36063023200
- 36063022602

## Final ADK Test: Question 1

User:

Which tracts within 15 km of the Lockport closure should we review for outreach?

Agent returned six tracts:

- 36063023800: 0.86 km
- 36063023700: 1.22 km
- 36063023902: 1.95 km
- 36063023901: 2.49 km
- 36063023600: 2.69 km
- 36063023404: 7.37 km

## Final ADK Test: Question 2

User:

Keep the same closure, but expand to 25 km. What changed?

Agent returned nine tracts, including three additional tracts:

- 36063022901: 22.13 km
- 36063023200: 22.89 km
- 36063022602: 24.33 km

All distances are straight-line distances, not driving distances.

## Verification Status

Passed:

- BigQuery ML evaluation
- Direct closure-planning tool test
- 15 km scenario
- 25 km scenario
- Three additional tract identifiers
- Final ADK conversational responses
- Python syntax validation

Still pending:

- Verify tool invocation traces for final responses
- Repair the broader spatial-view dependency
- Verify MCP connection
- Add automated regression tests
- Verify Cloud Run deployment

## Conclusion

The Lockport demonstration now returns the expected results through ADK.

The original crash was caused by a missing BigQuery spatial view and an unhandled exception.

The closure-planning tool provides a working demonstration path without modifying the trained model.
