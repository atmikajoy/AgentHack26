# HERO — Agent Integration Guide (`atmik/`)

This file is an **agent-readable blueprint** documenting every static/mocked placeholder in `atmik/` and the exact live APIs, BigQuery tables, and Google Maps services needed to wire HERO end-to-end.

---

## 1. Environment Variables (`atmik/.env`)

```env
# Enables live Google Maps JS API in MapView.jsx (otherwise falls back to NY SVG map)
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_js_api_key

# Base URL for your deployed Python ADK backend (Cloud Run / Agent Runtime)
VITE_ADK_API_URL=http://localhost:8000
```

---

## 2. Exact Static-to-Live Replacement Map

| Location in `atmik/` | Current Static Behavior | Live Replacement |
|---|---|---|
| `src/data/nyTracts.js` → `INITIAL_TRACTS` | 6 hardcoded NY county/tract objects | `GET ${VITE_ADK_API_URL}/api/tracts?state=NY` querying `<project>.a4i_telehealth` + `ML.EXPLAIN_PREDICT` |
| `src/data/nyTracts.js` → `INITIAL_GRANTS` | 1 hardcoded `$800,000` grant pool | `GET ${VITE_ADK_API_URL}/api/grants` (Firestore or Cloud SQL) |
| `src/data/nyTracts.js` → `generateContextualAnswer()` | Keyword-matched local string templates | `POST ${VITE_ADK_API_URL}/api/agent/chat` (ADK agent + BigQuery MCP) |
| `src/App.jsx` → `handleAddHospital(rawName)` | String match on 4 NY county names | **Google Maps Places/Geocoding API** (`rawName` → `lat`, `lng`) → BigQuery `ST_CONTAINS(tract_geom, ST_GEOGPOINT(lng, lat))` → `ML.EXPLAIN_PREDICT` |
| `src/App.jsx` → `handleAddGrant(name, amount)` | Local React state array | `POST ${VITE_ADK_API_URL}/api/grants` |
| `src/App.jsx` → `approveAndReport(tract)` | Updates local React state + opens modal | `POST ${VITE_ADK_API_URL}/api/tracts/${tract.id}/approve` (persists `tier`, `customCost`, `library`) |
| `src/components/MapView.jsx` → `VITE_GOOGLE_MAPS_API_KEY` | Renders Stormy Morning NY SVG when key is unset | Already wired for `maps.googleapis.com/maps/api/js`; optionally add **Google Maps Routes API** on backend for real drive-time minutes |

---

## 3. BigQuery (`<project>.a4i_telehealth`) Field Mapping

Map each tract JSON object returned by your backend to the frontend schema in `src/data/nyTracts.js`:

| Frontend Field | BigQuery Source Table & Column |
|---|---|
| `id` | `acs_income_and_device_ownership.census_tract_geoid` (`STRING`, keep leading zeros) |
| `county` | `acs_income_and_device_ownership.county_name` |
| `lat`, `lng` | `ST_Y(ST_CENTROID(tract_geom))`, `ST_X(ST_CENTROID(tract_geom))` |
| `closureKm` | `ROUND(MIN(ST_DISTANCE(tract_geom, closure_geom)) / 1000, 1)` from `historical_facility_closures_10yr` |
| `safetyKm` | `ROUND(MIN(ST_DISTANCE(tract_geom, facility_geom)) / 1000, 1)` from `active_health_facilities_registry` where `is_statutory_safety_net_clinic = TRUE` |
| `noInternet` | `ROUND(acs_income_and_device_ownership.no_internet_share * 100, 0)` |
| `noVehicle` | `ROUND(acs_income_and_device_ownership.no_vehicle_share * 100, 0)` |
| `diabetes` | `ROUND(cdc_tract_health_utilization.diabetes_pct, 0)` |
| `mlScore` | `CONCAT('+', CAST(ROUND(predicted_checkup_gap_pct_pts, 1) AS STRING), ' pts')` from `ML.EXPLAIN_PREDICT` |
| `drivers` | Top 3 `top_feature_attributions` from `ML.EXPLAIN_PREDICT` mapped to human-readable labels (`{ pts, label }`) |
| `library` | Nearest public library from IMLS Public Libraries Survey (US Gov Public Domain) |

---

## 4. Rigor & Modeling Guardrails (For the Backend Agent)
1. **No Target Leakage:** Exclude `routine_checkup_within_1yr_pct` and `state_mean_checkup_pct` from `CREATE MODEL`.
2. **No BSL Collinearity:** Drop one of `unserved_bsl_under_25_3_count` or `satellite_only_bsl_count`.
3. **Post-Output Equity Audit:** Exclude `audit_*` columns from training; join them after ranking tracts to verify rural/underserved coverage.
