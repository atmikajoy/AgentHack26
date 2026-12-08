import os

from google.adk.agents import Agent
from google.cloud import bigquery

PROJECT_ID = "qwiklabs-gcp-00-ccdff7b2d4b4"
DATASET_ID = "a4i_telehealth"


def get_tract_summary(state_code: str = "NY") -> dict:
    """Return the number of census tracts available for a state."""
    client = bigquery.Client(project=PROJECT_ID)

    query = f"""
        SELECT
            state_code,
            COUNT(*) AS total_tracts
        FROM `{PROJECT_ID}.{DATASET_ID}.cdc_tract_health_utilization`
        WHERE state_code = @state_code
        GROUP BY state_code
    """

    job_config = bigquery.QueryJobConfig(
        query_parameters=[
            bigquery.ScalarQueryParameter(
                "state_code", "STRING", state_code
            )
        ]
    )

    rows = list(client.query(query, job_config=job_config).result())

    return {
        "state": state_code,
        "total_tracts": rows[0].total_tracts if rows else 0
    }


root_agent = Agent(
    name="ruralcare_planner",
    model="gemini-4-hydrogen",
    description="AI planning assistant for rural healthcare access.",
    instruction="""
    You are a rural healthcare planning assistant.

    Help planners understand healthcare access gaps in New York.

    Use available tools to retrieve actual BigQuery data.

    Never invent census tract statistics, predictions,
    facility distances, or intervention outcomes.

    The data team is developing a predictive BigQuery ML model.
    Do not claim model predictions are available until
    the model has been connected and verified.

    Explain findings clearly and concisely.
    """,
    tools=[get_tract_summary],
)