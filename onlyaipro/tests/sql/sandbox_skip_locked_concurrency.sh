#!/usr/bin/env bash
set -euo pipefail

: "${PGPASSWORD:?PGPASSWORD must be set}"
PGHOST="${PGHOST:-localhost}"
PGPORT="${PGPORT:-5432}"
PGUSER="${PGUSER:-postgres}"
PGDATABASE="${PGDATABASE:-onlyaipro_test}"
export PGHOST PGPORT PGUSER PGDATABASE

job_id="dddddddd-dddd-4ddd-8ddd-dddddddddddd"
tenant_id="33333333-3333-4333-8333-333333333333"
lock_log="$(mktemp)"
cleanup() {
  if [[ -n "${lock_pid:-}" ]]; then
    wait "$lock_pid" 2>/dev/null || true
  fi
  psql -v ON_ERROR_STOP=1 -c "delete from public.sandbox_jobs where id = '$job_id'; delete from auth.users where id = '$tenant_id';" >/dev/null
  rm -f "$lock_log"
}
trap cleanup EXIT

psql -v ON_ERROR_STOP=1 <<SQL
insert into auth.users (id) values ('$tenant_id');
insert into public.sandbox_jobs (
  id, tenant_id, operation, provider_key, idempotency_key,
  request_digest, state, expires_at, next_attempt_at
) values (
  '$job_id', '$tenant_id', 'preview_cleanup', 'unconfigured',
  'concurrency-lease-test-0001', repeat('c', 64), 'running',
  now() - interval '5 minutes', now() - interval '5 minutes'
);
SQL

# Session A holds the target row lock and signals only after PostgreSQL grants it.
psql -v ON_ERROR_STOP=1 >"$lock_log" 2>&1 <<SQL &
begin;
select id from public.sandbox_jobs where id = '$job_id' for update;
\\echo LOCK_ACQUIRED
select pg_sleep(4);
commit;
SQL
lock_pid=$!

for _ in $(seq 1 100); do
  if grep -q LOCK_ACQUIRED "$lock_log"; then break; fi
  if ! kill -0 "$lock_pid" 2>/dev/null; then
    cat "$lock_log"
    echo "Lock-holder session exited before acquiring the row lock" >&2
    exit 1
  fi
  sleep 0.1
done
if ! grep -q LOCK_ACQUIRED "$lock_log"; then
  cat "$lock_log"
  echo "Timed out waiting for the lock-holder session" >&2
  exit 1
fi

# Session B must skip the row locked by A instead of waiting or double-claiming it.
during_lock="$(psql -At -v ON_ERROR_STOP=1 -c "select count(*) from public.claim_due_sandbox_jobs(1, 120);")"
if [[ "$during_lock" != "0" ]]; then
  echo "Expected zero claims while the only due row was locked; got: $during_lock" >&2
  exit 1
fi

wait "$lock_pid"
lock_pid=""

# Once A commits, the same due row must become claimable.
after_unlock="$(psql -At -v ON_ERROR_STOP=1 -c "select count(*) from public.claim_due_sandbox_jobs(1, 120);")"
if [[ "$after_unlock" != "1" ]]; then
  echo "Expected one claim after the row lock was released; got: $after_unlock" >&2
  exit 1
fi

echo "sandbox SKIP LOCKED two-session concurrency test passed"
