# ---------------------------------------------------------------------------
# Artifact Registry (Docker images for the Python ADK agent)
# ---------------------------------------------------------------------------
resource "google_artifact_registry_repository" "agent" {
  project       = var.project_id
  location      = var.region
  repository_id = var.artifact_registry_repo
  description   = "Container images for the Telehealth Access Equity ADK agent."
  format        = "DOCKER"

  cleanup_policies {
    id     = "keep-recent-images"
    action = "KEEP"
    most_recent_versions {
      keep_count = 10
    }
  }

  labels = {
    app         = "telehealth-equity-agent"
    environment = var.environment
    managed_by  = "terraform"
  }

  depends_on = [google_project_service.enabled]
}
