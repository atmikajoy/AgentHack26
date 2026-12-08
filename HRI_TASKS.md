# Completed Tasks — Hari (GCP Security, IAM & Cloud Run Deployment)

**Project ID:** `qwiklabs-gcp-00-ccdff7b2d4b4`  
**Live Agent URL:** `https://health-equity-agent-664239973502.us-central1.run.app`  
**Service Account:** `health-equity-agent-sa@qwiklabs-gcp-00-ccdff7b2d4b4.iam.gserviceaccount.com`

## 1. Keyless IAM & Zero-Credentials Setup
- Created dedicated service account `health-equity-agent-sa` (no JSON keys or hardcoded secrets).
- Granted least-privilege IAM roles for Google-Managed BigQuery MCP & Vertex AI:
  - `roles/bigquery.dataViewer` — Read-only access to `a4i_telehealth` tables & BQML models
  - `roles/bigquery.jobUser` — Run BigQuery & `ML.EXPLAIN_PREDICT` jobs
  - `roles/aiplatform.user` — Vertex AI / Gemini Reasoning Engine access

## 2. Cloud Run Deployment
- Deployed `agent/` to Cloud Run (`us-central1`, revision `health-equity-agent-00001-bxr`) with `--service-account` attached, serving 100% traffic.
