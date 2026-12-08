# ---------------------------------------------------------------------------
# BigQuery Dataset (a4i_telehealth)
# Holds the 5 pre-staged tables, curated SQL views, and BQML model.
# ---------------------------------------------------------------------------
resource "google_bigquery_dataset" "telehealth" {
  count = var.manage_bq_dataset ? 1 : 0

  project                    = var.project_id
  dataset_id                 = var.bq_dataset_id
  friendly_name              = "A4I Telehealth Access Equity"
  description                = "Pre-staged CDC/ACS/FCC/NPPES/Closures tables, anti-leakage views, and BQML checkup gap model."
  location                   = var.bq_location
  delete_contents_on_destroy = false

  labels = {
    app         = "telehealth-equity-agent"
    environment = var.environment
    managed_by  = "terraform"
  }

  depends_on = [google_project_service.enabled]
}

resource "google_bigquery_dataset_iam_member" "agent_viewer" {
  count = var.manage_bq_dataset ? 1 : 0

  project    = var.project_id
  dataset_id = google_bigquery_dataset.telehealth[0].dataset_id
  role       = "roles/bigquery.dataViewer"
  member     = "serviceAccount:${google_service_account.agent_runtime.email}"
}
