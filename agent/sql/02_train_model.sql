-- 02_train_model.sql
-- Train interpretable BigQuery ML regression model with global & local explainability.

CREATE OR REPLACE MODEL `a4i_telehealth.checkup_gap_model`
OPTIONS (
  model_type = 'LINEAR_REG',
  input_label_cols = ['checkup_gap_pct_pts'],
  enable_global_explain = TRUE
) AS
SELECT * EXCEPT (census_tract_geoid, state_code)
FROM `a4i_telehealth.v_tract_training_features`;

-- Verify honest model fit (R^2 should be well below 1.000; R^2 = 1.0 indicates target leakage).
SELECT * FROM ML.EVALUATE(MODEL `a4i_telehealth.checkup_gap_model`);
