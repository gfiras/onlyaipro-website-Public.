# Blueprint evidence and approval workflow

The Solution Studio now separates three kinds of evidence:

1. **Integration verification** — an administrator records a recent test-evidence URL and notes for a published, verified catalog tool integration.
2. **Component verification** — a blueprint component can be marked verified only when its linked tool and integration are verified and current. The administrator records a separate component-level evidence URL and notes.
3. **Acceptance-test result** — each blueprint acceptance test can record a passed, failed, or blocked result. Every result is appended to `solution_blueprint_test_runs`; the current summary also stores the latest result and administrator identity.

A blueprint can be marked `verified` only when it has at least one component and one acceptance test, every component is verified, every acceptance test has passed, and all evidence is no older than 90 days. The final approval itself stores an administrator identity, timestamp, evidence URL, and notes.

## Important distinction

These API operations record **human-attested evidence**. They do not run vendor integrations or acceptance tests themselves. An administrator must perform the test in the relevant environment and provide an evidence URL that the team can inspect. A URL and notes are audit metadata, not cryptographic proof that the linked content is authentic.

The platform's automated preview checks are a separate, limited structural validation of the static concept preview. They must not be represented as proof that external integrations work.

## Admin workflow

1. Open `/admin/solutions` to maintain the draft blueprint.
2. Open `/admin/blueprints` to add acceptance tests and components.
3. Register and verify the required tool integrations in `/admin/integrations`.
4. Perform the integration and workflow tests outside the platform; record the results and evidence in the blueprint evidence workspace.
5. Verify each component and then approve the blueprint with a final review evidence URL and notes.

No customer quote is generated until the quote engine's existing checks also find current verified vendor plans and an active verified OnlyAiPro service rate.

No customer-facing publication, production migration, paid service activation, or payment transaction is authorized by this workflow.
