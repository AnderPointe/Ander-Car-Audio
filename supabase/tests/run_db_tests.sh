#!/usr/bin/env bash
# Run every migration plus the SQL test suites against a throwaway local
# Postgres cluster. Never touches a Supabase project.
#   bash supabase/tests/run_db_tests.sh            (needs postgres 16 binaries)
set -euo pipefail
cd "$(dirname "$0")/../.."
PGBIN=${PGBIN:-/usr/lib/postgresql/16/bin}
DIR=$(mktemp -d)
PORT=${PGPORT_TEST:-55432}
RUNAS=()
if [ "$(id -u)" = 0 ]; then chown postgres "$DIR"; RUNAS=(runuser -u postgres --); fi
"${RUNAS[@]}" "$PGBIN/initdb" -D "$DIR/data" -A trust -U postgres >/dev/null
"${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -o "-p $PORT -k $DIR" -l "$DIR/log" -w start >/dev/null
trap '"${RUNAS[@]}" "$PGBIN/pg_ctl" -D "$DIR/data" -m fast stop >/dev/null; rm -rf "$DIR"' EXIT
PSQL=(psql -h "$DIR" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
"${PSQL[@]}" -c 'create database t' postgres
run() { "${PSQL[@]}" -d t -f "$1"; }
# Suites that always roll back by raising a sentinel on success.
run_expect_raise() { local out; out=$("${PSQL[@]}" -d t -f "$1" 2>&1 || true); echo "$out" | grep -q "$2" || { echo "$out"; exit 1; }; echo " $2"; }
run supabase/tests/harness/auth_emulation.sql
"${PSQL[@]}" -d t -c 'create extension if not exists vector' 2>/dev/null || {
  # pgvector may be missing locally: stub the type so 0001 applies.
  "${PSQL[@]}" -d t -c "create schema if not exists extensions; create domain extensions.vector as real[];" >/dev/null
  VECTOR_STUB=1
}
for m in supabase/migrations/*.sql; do
  if [ "${VECTOR_STUB:-}" = 1 ] && [ "$(basename "$m")" = 0001_init.sql ]; then
    sed -e '/create extension if not exists vector/d' -e 's/extensions.vector(1536)/extensions.vector/' \
        -e '/using hnsw/d' -e '/create or replace function public.match_articles/,/^\$\$;/d' "$m" > "$DIR/0001.sql"
    run "$DIR/0001.sql"
  else
    run "$m"
  fi
done
run supabase/import-catalog.sql
run supabase/tests/catalog_test.sql
run supabase/asset-library-import.sql
run supabase/asset-library-import.sql   # idempotency: second run must not fail or duplicate
run supabase/tests/asset_library_test.sql
# cloud_rls_test assumes no public builds exist yet (rls_test leaves one), so it runs first.
run_expect_raise supabase/tests/cloud_rls_test.sql CLOUD_RLS_TESTS_PASSED
run supabase/tests/rls_test.sql
# Rollback, then re-apply 0008 to prove the down migration is clean.
run supabase/rollback/0008_asset_library_down.sql
"${PSQL[@]}" -d t -tc "select count(*) from pg_tables where tablename like 'asset%'" | grep -q '^ *0$' && echo 'ROLLBACK CLEAN'
run supabase/migrations/0008_asset_library.sql
run supabase/asset-library-import.sql
run supabase/tests/asset_library_test.sql
echo 'DB TESTS PASSED'
