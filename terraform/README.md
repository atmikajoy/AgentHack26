# Terraform Infrastructure — Telehealth Access Equity ADK Agent

Provisions the Google Cloud topology defined in [agent_layer_design.html](../sarath/design/agent_layer_design.html):

- **APIs** (`apis.tf`): Cloud Run, Artifact Registry, Vertex AI, BigQuery, IAM, Logging, Cloud Trace.
- **Artifact Registry** (`artifact_registry.tf`): Docker repository (`telehealth-agent`) with cleanup policies.
- **Least-Privilege IAM & WIF** (`iam.tf`):
  - Runtime SA (`telehealth-equity-agent-sa`) with `roles/bigquery.jobUser`, `roles/bigquery.dataViewer`, `roles/aiplatform.user`, `roles/logging.logWriter`, `roles/cloudtrace.agent`.
  - GitHub Actions Workload Identity Federation (`github-actions-pool` / `github-oidc`) bound to `atmikajoy/AgentHack26` and `github-actions-deployer` SA.
- **BigQuery** (`bigquery.tf`): `a4i_telehealth` dataset (toggleable via `manage_bq_dataset`).
- **Cloud Run v2** (`cloud_run.tf`): Serves `agent/Dockerfile` (`adk web`) with all `agent/config.py` environment variables.

## Quick Start (One-Time Bootstrap)

```bash
cd terraform
cp terraform.tfvars.example terraform.tfvars
# Edit terraform.tfvars with your GCP project_id

terraform init
terraform plan
terraform apply
```

After `terraform apply`, copy the outputs into your GitHub repository **Variables** / **Secrets** so GitHub Actions can authenticate without JSON keys:

- `GCP_PROJECT_ID`: your `project_id`
- `GCP_REGION`: `us-central1` (or your `region`)
- `GCP_WIF_PROVIDER`: output `github_wif_provider`
- `GCP_DEPLOYER_SA`: output `github_deployer_service_account`
- `AR_REPOSITORY`: `telehealth-agent`
- `CLOUD_RUN_SERVICE`: `telehealth-equity-agent`
- `TF_STATE_BUCKET` *(optional, recommended for CI Terraform deploys)*: GCS bucket name for remote state
