variable "project_id" {
  description = "Google Cloud Project ID hosting BigQuery, Vertex AI, and Cloud Run."
  type        = string
}

variable "region" {
  description = "Default Google Cloud region for Cloud Run and Artifact Registry."
  type        = string
  default     = "us-central1"
}

variable "bq_location" {
  description = "BigQuery dataset location (must match pre-staged tables, e.g. US or us-central1)."
  type        = string
  default     = "US"
}

variable "environment" {
  description = "Deployment environment label (e.g. dev, staging, prod)."
  type        = string
  default     = "dev"
}

variable "service_name" {
  description = "Cloud Run service name for the Telehealth Access Equity ADK agent."
  type        = string
  default     = "telehealth-equity-agent"
}

variable "artifact_registry_repo" {
  description = "Artifact Registry Docker repository name for agent container images."
  type        = string
  default     = "telehealth-agent"
}

variable "container_image" {
  description = "Full container image URI to deploy to Cloud Run. Defaults to a placeholder image for initial infra bootstrap before CI pushes the agent image."
  type        = string
  default     = "us-docker.pkg.dev/cloudrun/container/hello"
}

variable "bq_dataset_id" {
  description = "BigQuery dataset ID containing the 5 pre-staged tables, feature views, and BQML model."
  type        = string
  default     = "a4i_telehealth"
}

variable "manage_bq_dataset" {
  description = "Whether Terraform should create/manage the BigQuery dataset. Set false if already provisioned externally."
  type        = bool
  default     = true
}

variable "bqml_model_name" {
  description = "BigQuery ML model name used by explain_predict.py."
  type        = string
  default     = "checkup_gap_model"
}

variable "target_state" {
  description = "Two-letter US state abbreviation for default agent queries (e.g. MS, AL, CA)."
  type        = string
  default     = "MS"
}

variable "state_fips" {
  description = "Two-character STRING state FIPS code with leading zero preserved (e.g. '28' for MS, '01' for AL)."
  type        = string
  default     = "28"
}

variable "gemini_model" {
  description = "Vertex AI Gemini model ID used by the ADK LlmAgent (e.g. gemini-3.8-flash or gemini-3.8-flash)."
  type        = string
  default     = "gemini-3.8-flash"
}

variable "mcp_server_url" {
  description = "Google-managed BigQuery MCP server endpoint URL."
  type        = string
  default     = "https://bigquery.googleapis.com/mcp"
}

variable "mcp_toolbox_url" {
  description = "Optional Cloud Run MCP Toolbox SSE endpoint URL (takes precedence over mcp_server_url when set)."
  type        = string
  default     = ""
}

variable "max_query_bytes_billed" {
  description = "Maximum bytes billed guard for parameterized BigQuery queries."
  type        = number
  default     = 524288000 # 500 MiB
}

variable "min_instances" {
  description = "Minimum Cloud Run instances (set >= 1 to eliminate cold starts during demos)."
  type        = number
  default     = 0
}

variable "max_instances" {
  description = "Maximum Cloud Run instances for autoscaling."
  type        = number
  default     = 5
}

variable "cpu" {
  description = "Cloud Run vCPU limit."
  type        = string
  default     = "1"
}

variable "memory" {
  description = "Cloud Run memory limit."
  type        = string
  default     = "1Gi"
}

variable "allow_unauthenticated" {
  description = "Allow unauthenticated HTTPS access to the ADK web UI (useful for hackathon demos; keep false for production)."
  type        = bool
  default     = false
}

variable "enable_github_wif" {
  description = "Create Workload Identity Federation pool, OIDC provider, and deployer service account for GitHub Actions."
  type        = bool
  default     = true
}

variable "github_repository" {
  description = "GitHub repository in 'owner/repo' format allowed to authenticate via Workload Identity Federation."
  type        = string
  default     = "atmikajoy/AgentHack26"
}


variable "enable_firebase" {
  description = "Whether Terraform should provision Firebase project, Web App, Hosting site, and Firestore."
  type        = bool
  default     = true
}

variable "firebase_web_app_name" {
  description = "Display name for the HERO Firebase Web App."
  type        = string
  default     = "HERO Web"
}

variable "firebase_hosting_site_id" {
  description = "Unique Firebase Hosting site ID (<site-id>.web.app)."
  type        = string
  default     = "hero16"
}
