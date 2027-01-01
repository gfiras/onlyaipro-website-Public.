# Sandbox lifecycle operations (provider-neutral)

## Current implementation boundary

The lifecycle contract and in-memory adapter are test scaffolding only. The adapter
does not create a process, execute customer code, contact a provider, or produce
`sandbox_acceptance` evidence. It must never be registered as a production runtime
or used to authorize a customer handoff.

## Required production lifecycle

1. Authenticate the customer in OnlyAiPro and resolve the tenant owner from the
   verified server-side session. Never accept owner identity from an untrusted body.
2. Create a job with a server-generated idempotency key and a bounded TTL.
3. Persist provider job ID, tenant owner, state, expiry, timestamps, and a redacted
   failure code. Keep credentials and provider payloads out of customer-visible rows.
4. Scope every read, stop, and delete by both tenant owner and job ID.
5. Use a periodic janitor to select only expired, non-terminal jobs in bounded
   batches. Claim rows atomically/with a lease to avoid duplicate cleanup workers.
6. Stop the provider resource, confirm terminal provider state, then mark the local
   row stopped/expired/deleted. If the outcome is unknown, reconcile by provider ID
   or idempotency key before issuing another mutation.
7. Retry only known transient failures with a bounded attempt count and exponential
   backoff. Never blindly retry an operation with an unknown outcome.
8. Record cleanup attempts and final outcomes in an audit trail; redact secrets,
   URLs containing credentials, environment variables, and customer code.
9. Apply a hard maximum runtime, CPU, memory, disk, output, concurrency, and
   egress policy at the provider boundary. Deny network egress by default.
10. Generate acceptance evidence only from a real provider-side verification,
    bound to tenant, job, preview, and expiry. The mock adapter cannot issue it.

## Operational failure cases to test before selecting a provider

- Worker crashes after provider creation but before local persistence.
- Provider times out after accepting a create/stop/delete request.
- Duplicate cleanup workers claim the same expired job.
- Tenant A requests Tenant B's job identifier.
- Provider returns a stale or contradictory status.
- Cleanup fails repeatedly and reaches the attempt limit.
- Expired acceptance evidence is replayed.
- Provider resource exists after local record deletion (orphan reconciliation).

## Free-tier and approval constraints

No provider is selected by this contract. Provider selection requires verification of
commercial SaaS eligibility, data-processing terms, isolation and egress controls,
retention/deletion guarantees, concurrency/session limits, and the complete cost at
expected usage. No provider account, credentials, paid plan, or external runtime is
created or enabled by this work.
