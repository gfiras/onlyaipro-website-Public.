-- Assert that corrective migration 0018 creates all eight indexes required by
-- the current hosted Supabase unindexed-foreign-key findings.
DO $$
DECLARE
  expected record;
  index_definition text;
BEGIN
  FOR expected IN
    SELECT * FROM (VALUES
      ('customer_projects', 'customer_projects_proposal_owner_idx', '(proposal_id, request_id, user_id)'),
      ('customer_projects', 'customer_projects_request_id_idx', '(request_id)'),
      ('proposal_line_items', 'proposal_line_items_tool_id_idx', '(tool_id)'),
      ('solution_blueprint_components', 'solution_blueprint_components_integration_tool_idx', '(integration_id, tool_id)'),
      ('solution_blueprint_components', 'solution_blueprint_components_tool_id_idx', '(tool_id)'),
      ('solution_previews', 'solution_previews_proposal_owner_idx', '(proposal_id, request_id, user_id)'),
      ('solution_previews', 'solution_previews_request_id_idx', '(request_id)'),
      ('solution_proposals', 'solution_proposals_request_owner_idx', '(request_id, user_id)')
    ) AS indexes(table_name, index_name, column_fragment)
  LOOP
    SELECT pg_get_indexdef(i.indexrelid)
      INTO index_definition
    FROM pg_index i
    JOIN pg_class table_class ON table_class.oid = i.indrelid
    JOIN pg_namespace table_schema ON table_schema.oid = table_class.relnamespace
    JOIN pg_class index_class ON index_class.oid = i.indexrelid
    WHERE table_schema.nspname = 'public'
      AND table_class.relname = expected.table_name
      AND index_class.relname = expected.index_name;

    IF index_definition IS NULL THEN
      RAISE EXCEPTION 'Expected index %.% was not created',
        expected.table_name, expected.index_name;
    END IF;

    IF position(expected.column_fragment IN index_definition) = 0 THEN
      RAISE EXCEPTION 'Index %.% has unexpected columns: %',
        expected.table_name, expected.index_name, index_definition;
    END IF;
  END LOOP;
END;
$$;
