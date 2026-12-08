# Security, Keyless IAM & Cloud Run Deployment (Hari)

## 1. Zero-Credentials Policy
- **No JSON key files** (`*.json`) or `.env` secrets in this repo.
- All services authenticate via **GCP Metadata Server** using the attached Service Account:
  `health-equity-agent-sa@qwiklabs-gcp-00-ccdff7b2d4b4.iam.gserviceaccount.com`

## 2. IAM Roles Configured (Least-Privilege / Read-Only MCP)
- `roles/bigquery.dataViewer` — Read-only access to `a4i_telehealth` tables & BQML models
- `roles/bigquery.jobUser` — Execute BigQuery & `ML.EXPLAIN_PREDICT` jobs
- `roles/aiplatform.user` — Vertex AI / Gemini Reasoning Engine access

## 3. Cloud Run Redeploy Command (When `./agent` Updates)
```bash
gcloud run deploy health-equity-agent \
  --source ./agent \
  --region us-central1 \
  --service-account="health-equity-agent-sa@qwiklabs-gcp-00-ccdff7b2d4b4.iam.gserviceaccount.com" \
  --set-env-vars="GCP_PROJECT_ID=qwiklabs-gcp-00-ccdff7b2d4b4"
```
