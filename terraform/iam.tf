# ---------------------------------------------------------------------------
# Runtime Service Account for the ADK Agent (Least-Privilege IAM)
# Matches Sarath Design Diagram 3:
#   BQ Job User · BQ Data Viewer · Vertex AI User · Logging · Cloud Trace
# ---------------------------------------------------------------------------
resource "google_service_account" "agent_runtime" {
  project      = var.project_id
  account_id   = "${var.service_name}-sa"
  display_name = "Telehealth Equity ADK Agent Runtime SA"
  description  = "Least-privilege runtime identity for the Cloud Run ADK agent."

  depends_on = [google_project_service.enabled]
}

locals {
  agent_runtime_roles = toset([
    "roles/bigquery.jobUser",
    "roles/bigquery.dataViewer",
    "roles/aiplatform.user",
    "roles/logging.logWriter",
    "roles/cloudtrace.agent",
  ])
}

resource "google_project_iam_member" "agent_runtime_roles" {
  for_each = local.agent_runtime_roles

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.agent_runtime.email}"
}

# ---------------------------------------------------------------------------
# GitHub Actions Workload Identity Federation (Keyless CI/CD Auth)
# ---------------------------------------------------------------------------
resource "google_iam_workload_identity_pool" "github" {
  count = var.enable_github_wif ? 1 : 0

  project                   = var.project_id
  workload_identity_pool_id = "github-actions-pool"
  display_name              = "GitHub Actions Pool"
  description               = "OIDC identity pool for GitHub Actions CI/CD in ${var.github_repository}."

  depends_on = [google_project_service.enabled]
}

resource "google_iam_workload_identity_pool_provider" "github" {
  count = var.enable_github_wif ? 1 : 0

  project                            = var.project_id
  workload_identity_pool_id          = google_iam_workload_identity_pool.github[0].workload_identity_pool_id
  workload_identity_pool_provider_id = "github-oidc"
  display_name                       = "GitHub OIDC Provider"

  attribute_mapping = {
    "google.subject"       = "assertion.sub"
    "attribute.actor"      = "assertion.actor"
    "attribute.repository" = "assertion.repository"
    "attribute.ref"        = "assertion.ref"
  }

  attribute_condition = "assertion.repository == \"${var.github_repository}\""

  oidc {
    issuer_uri = "https://token.actions.githubusercontent.com"
  }
}

resource "google_service_account" "github_deployer" {
  count = var.enable_github_wif ? 1 : 0

  project      = var.project_id
  account_id   = "github-actions-deployer"
  display_name = "GitHub Actions CI/CD Deployer"
  description  = "Service account impersonated by GitHub Actions for building images and deploying Cloud Run."

  depends_on = [google_project_service.enabled]
}

locals {
  github_deployer_roles = toset([
    "roles/viewer",
    "roles/artifactregistry.writer",
    "roles/run.admin",
    "roles/bigquery.jobUser",
    "roles/bigquery.dataViewer",
    "roles/firebasehosting.admin",
  ])
}

resource "google_project_iam_member" "github_deployer_roles" {
  for_each = var.enable_github_wif ? local.github_deployer_roles : toset([])

  project = var.project_id
  role    = each.value
  member  = "serviceAccount:${google_service_account.github_deployer[0].email}"
}

# Allow deployer SA to act as the Cloud Run runtime SA when deploying revisions
resource "google_service_account_iam_member" "deployer_act_as_runtime" {
  count = var.enable_github_wif ? 1 : 0

  service_account_id = google_service_account.agent_runtime.name
  role               = "roles/iam.serviceAccountUser"
  member             = "serviceAccount:${google_service_account.github_deployer[0].email}"
}

# Allow GitHub repo OIDC tokens to impersonate the deployer SA
resource "google_service_account_iam_member" "github_wif_binding" {
  count = var.enable_github_wif ? 1 : 0

  service_account_id = google_service_account.github_deployer[0].name
  role               = "roles/iam.workloadIdentityUser"
  member             = "principalSet://iam.googleapis.com/${google_iam_workload_identity_pool.github[0].name}/attribute.repository/${var.github_repository}"
}
