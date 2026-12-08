# ---------------------------------------------------------------------------
# Firebase Project, Web App, Hosting Site, and Firestore Database
# ---------------------------------------------------------------------------

resource "google_firebase_project" "default" {
  count    = var.enable_firebase ? 1 : 0
  provider = google-beta
  project  = var.project_id

  depends_on = [google_project_service.enabled]
}

resource "google_firebase_web_app" "hero" {
  count        = var.enable_firebase ? 1 : 0
  provider     = google-beta
  project      = var.project_id
  display_name = var.firebase_web_app_name

  depends_on = [google_firebase_project.default]
}

resource "google_firebase_hosting_site" "hero" {
  count    = var.enable_firebase ? 1 : 0
  provider = google-beta
  project  = var.project_id
  site_id  = var.firebase_hosting_site_id
  app_id   = google_firebase_web_app.hero[0].app_id

  depends_on = [google_firebase_web_app.hero]
}

resource "google_firestore_database" "default" {
  count       = var.enable_firebase ? 1 : 0
  project     = var.project_id
  name        = "(default)"
  location_id = var.region
  type        = "FIRESTORE_NATIVE"

  depends_on = [google_project_service.enabled]
}
