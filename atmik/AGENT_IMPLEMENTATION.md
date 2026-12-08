# HERO — Agent Implementation & Real-Data Wiring Spec (`atmik/`)

This file is an **agent-readable implementation specification**. Every UI element in `atmik/` currently backed by sample/static data is listed below with the **exact BigQuery table/view/column** in `qwiklabs-gcp-00-ccdff7b2d4b4.a4i_telehealth` (or Google Maps API) required to make HERO 100% live.

---

## 1. Environment Variables (`atmik/.env`)

```env
# Enables live Google Maps JS API in MapView.jsx
VITE_GOOGLE_MAPS_API_KEY=your_google_maps_js_api_key

# Base URL for your deployed Python ADK backend (Cloud Run / Agent Runtime)
VITE_ADK_API_URL=http://localhost:8000
```

---

## 2. Complete Inventory of Static/Sample Data to Replace

| File & Symbol | Current Static/Sample Behavior | Required Real-Data Source |
|---|---|---|
| `src/data/nyTracts.js` → `INITIAL_TRACTS` | 6 sample NY county objects (tract metrics, shortfall, drivers, plainWhy) | `GET ${VITE_ADK_API_URL}/api/tracts?state=NY` querying BigQuery `v_tract_hrsa_enriched` + `v_tract_spatial_access` + `cdc_tract_health_utilization` + `ny_svi_2022_raw` + `usda_sram_2025_raw` + `ML.EXPLAIN_PREDICT` |
| `src/data/nyTracts.js` → `hrsaSiteName`, `hrsaLat`, `hrsaLng` | 6 sample clinic names/coordinates | `ny_tract_nearest_hrsa_site` (`hrsa_site_name`, `latitude`, `longitude`, `centroid_to_hrsa_site_km`) |
| `src/data/nyTracts.js` → `library` | 6 sample library names | Nearest library via `ST_DISTANCE` against `v_nys_public_libraries` (`762` NY libraries) or `v_lockport_library_crosscheck` |
| `src/data/nyTracts.js` → `virtualOk`, `tier` | Sample flags on 6 rows | Deterministic triage rule over `unserved_bsl_share`, `no_internet_share`, `no_vehicle_share`, `nearest_safety_net_km`, `nearest_closure_km`, and `diabetes_pct * 100` |
| `src/data/nyTracts.js` → `MODALITIES` unit costs | Hardcoded `$220,000` / `$28,000` / `$60,000` | Backend FQHC/HRSA unit-cost config (`GET /api/config/modalities`) |
| `src/data/nyTracts.js` → `INITIAL_GRANTS` | 1 hardcoded `$800,000` grant pool | `GET ${VITE_ADK_API_URL}/api/grants` (Firestore / Cloud SQL / BigQuery) |
| `src/data/nyTracts.js` → `generateContextualAnswer()` | Local string templates | `POST ${VITE_ADK_API_URL}/api/agent/chat` (ADK agent + BigQuery MCP + `ML.EXPLAIN_PREDICT`) |
| `src/App.jsx` → `handleSendQuery()` (Equity Check) | Computes rural % from local `TRACTS` array | Post-output Equity Audit SQL joining approved `census_tract_geoid`s back to `acs_income_and_device_ownership` (`audit_black_share`, `audit_hispanic_share`, `audit_asian_share`, `audit_indigenous_share`, `audit_white_share`, `poverty_rate`) |
| `src/App.jsx` → `handleAddHospital(rawName)` | String match on 4 NY county names | **Google Maps Places/Geocoding API** (`rawName` → `lat`, `lng`) → BigQuery `ST_CONTAINS(tract_geom, ST_GEOGPOINT(lng, lat))` → `ML.EXPLAIN_PREDICT` |
| `src/App.jsx` → `handleAddGrant(name, amount)` | Local React state | `POST ${VITE_ADK_API_URL}/api/grants` |
| `src/App.jsx` → `approveAndReport(tract)` | Updates local React state | `POST ${VITE_ADK_API_URL}/api/tracts/${tract.id}/approve` |
| `src/components/Modals.jsx` → `ApprovedReportModal` | Static 3-bullet next-steps checklist | Dynamic operational checklist from `v_lockport_planner_context` (`transit_route`, `transit_status`, `indoor_video_status`, `state_directory_status`) + `v_nys_public_libraries` |
| `src/components/MapView.jsx` → `VITE_GOOGLE_MAPS_API_KEY` | Falls back to NY SVG if env var is unset | Set `VITE_GOOGLE_MAPS_API_KEY` in `atmik/.env`; optionally call **Google Maps Routes API** on backend for real drive-time minutes |

---

## 3. Exact BigQuery Field Mapping (`qwiklabs-gcp-00-ccdff7b2d4b4.a4i_telehealth`)

| Frontend Field | Exact BigQuery Source & Formula |
|---|---|
| `id` | `CAST(v_tract_hrsa_enriched.census_tract_geoid AS STRING)` |
| `county` | `acs_income_and_device_ownership.county_name` |
| `lat`, `lng` | `ST_Y(ST_CENTROID(tract_geom))`, `ST_X(ST_CENTROID(tract_geom))` |
| `hrsaSiteName`, `hrsaLat`, `hrsaLng` | `ny_tract_nearest_hrsa_site.hrsa_site_name`, `latitude`, `longitude` |
| `safetyKm` | `ROUND(v_tract_hrsa_enriched.nearest_hrsa_site_km, 1)` (or `nearest_safety_net_km`) |
| `closureKm` | `ROUND(v_tract_spatial_access.nearest_closure_km, 1)` |
| `noInternet` | `ROUND(v_tract_hrsa_enriched.no_internet_share * 100, 0)` |
| `noVehicle` | `ROUND(v_tract_hrsa_enriched.no_vehicle_share * 100, 0)` |
| `diabetes` | `ROUND(cdc_tract_health_utilization.diabetes_pct * 100, 0)` *(Note: stored as `0.1`–`0.2` decimal share in BQ)* |
| `mlScore` | `CONCAT('+', CAST(ROUND(predicted_checkup_gap_pct_pts, 1) AS STRING), ' pts')` from `ML.EXPLAIN_PREDICT` |
| `drivers` | Top 3 `top_feature_attributions` from `ML.EXPLAIN_PREDICT` |
| `disabilityPct`, `limitedEnglishPct` | `ny_svi_2022_raw.EP_DISABL`, `EP_LIMENG` (100% complete for all 90 NY tracts) |
| `usdaFoodAccessFlag` | `usda_sram_2025_raw.DD_SRAM_LILATracts_1And10` (100% complete for all 90 NY tracts) |

---

## 4. BigQuery ML Guardrails (Required for Backend)
1. **No Target Leakage:** Never include `routine_checkup_within_1yr_pct` or `state_mean_checkup_pct` in `CREATE MODEL`.
2. **No Collinear BSLs:** Use `unserved_bsl_share` (already deduplicated in `v_tract_training_features` / `v_tract_hrsa_enriched`).
3. **Fairness / Equity Audit:** Keep `audit_*` columns out of `CREATE MODEL`; join them *after* ranking tracts.
4. **Local-Only Tables:** Do not train on `lockport_clinic_transit_leads` (2 rows) or `lockport_fcc_mobile_site_lookup` (1 row); use `v_lockport_planner_context` strictly for UI/Q&A context.
