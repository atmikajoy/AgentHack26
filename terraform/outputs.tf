output "cloud_run_url" {
  description = "HTTPS URL of the deployed Telehealth Access Equity ADK agent."
  value       = google_cloud_run_v2_service.agent.uri
}

output "artifact_registry_url" {
  description = "Docker repository URL in Artifact Registry."
  value       = "${var.region}-docker.pkg.dev/${var.project_id}/${google_artifact_registry_repository.agent.repository_id}"
}

output "agent_service_account_email" {
  description = "Least-privilege runtime service account email attached to Cloud Run."
  value       = google_service_account.agent_runtime.email
}

output "bigquery_dataset_id" {
  description = "BigQuery dataset ID for Telehealth Access Equity data and BQML models."
  value       = var.bq_dataset_id
}

output "github_wif_provider" {
  description = "Workload Identity Provider resource name for GitHub Actions GCP_WIF_PROVIDER secret/var."
  value       = var.enable_github_wif ? google_iam_workload_identity_pool_provider.github[0].name : ""
}

output "github_deployer_service_account" {
  description = "Deployer service account email for GitHub Actions GCP_DEPLOYER_SA secret/var."
  value       = var.enable_github_wif ? google_service_account.github_deployer[0].email : ""
}


output "firebase_web_app_id" {
  description = "Firebase Web App ID for VITE_FIREBASE_APP_ID."
  value       = var.enable_firebase ? google_firebase_web_app.hero[0].app_id : ""
}

output "firebase_hosting_url" {
  description = "Default URL of the Firebase Hosting site."
  value       = var.enable_firebase ? google_firebase_hosting_site.hero[0].default_url : ""
}
