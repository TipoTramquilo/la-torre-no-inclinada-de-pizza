#!/bin/sh
# ============================================================
#  ALMACEN AGD - Runner de migraciones SQL (one-shot, forward-only)
#  Adquiere pg_advisory_lock, verifica checksums SHA-256 en
#  schema_migrations y aplica cada archivo en una transacción.
# ============================================================

set -eu

PGHOST="${PGHOST:-postgres}"
PGPORT="${PGPORT:-5432}"
export PGPASSWORD="${PGPASSWORD:-$POSTGRES_PASSWORD}"

MIGRATIONS_DIR="${MIGRATIONS_DIR:-/migrate/migrations}"
APP_GROUP="${APP_GROUP:-almacen_app}"
LOCK_KEY=727101

WAIT_LOCK_SEC="${WAIT_LOCK_SEC:-900}"
WAIT_QUERY_SEC="${WAIT_QUERY_SEC:-30}"
WAIT_MIGRATION_SEC="${WAIT_MIGRATION_SEC:-900}"

WAIT_LOCK_TICKS=$((WAIT_LOCK_SEC * 10))
WAIT_QUERY_TICKS=$((WAIT_QUERY_SEC * 10))
WAIT_MIGRATION_TICKS=$((WAIT_MIGRATION_SEC * 10))

run_sql() {
  psql -v ON_ERROR_STOP=1 \
    --host "$PGHOST" \
    --port "$PGPORT" \
    --username "$POSTGRES_USER" \
    --dbname "$POSTGRES_DB" \
    "$@"
}

run_sql -c "CREATE TABLE IF NOT EXISTS schema_migrations (
  version    text PRIMARY KEY,
  checksum   text NOT NULL,
  applied_at timestamptz NOT NULL DEFAULT now()
);"

tmp_dir=$(mktemp -d)
in_fifo="$tmp_dir/in"
stream="$tmp_dir/stream"
err="$tmp_dir/err"
mkfifo "$in_fifo"
: >"$stream"
: >"$err"
writer_pid=""
fd_open=0
read_pos=1

cleanup() {
  if [ "$fd_open" = "1" ]; then
    exec 3>&- 2>/dev/null || true
  fi
  if [ -n "$writer_pid" ]; then
    kill "$writer_pid" 2>/dev/null || true
    wait "$writer_pid" 2>/dev/null || true
  fi
  rm -rf "$tmp_dir"
}
trap cleanup EXIT

{
  printf 'SELECT pg_advisory_lock(%s);\n' "$LOCK_KEY"
  printf "SELECT '__LOCKED__';\n"
  cat "$in_fifo"
  printf 'SELECT pg_advisory_unlock(%s);\n' "$LOCK_KEY"
} | psql -v ON_ERROR_STOP=1 -tA \
  --host "$PGHOST" \
  --port "$PGPORT" \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" >"$stream" 2>>"$err" &
writer_pid=$!

exec 3<>"$in_fifo"
fd_open=1

locked=""
for _ in $(seq 1 "$WAIT_LOCK_TICKS"); do
  if ! kill -0 "$writer_pid" 2>/dev/null; then
    echo "ERROR: la sesión psql terminó antes de tomar el lock" >&2
    cat "$err" >&2 2>/dev/null || true
    exit 1
  fi
  if grep -q "__LOCKED__" "$stream" 2>/dev/null; then
    locked=1
    break
  fi
  sleep 0.1
done
if [ -z "$locked" ]; then
  echo "ERROR: no se pudo adquirir el advisory lock a tiempo" >&2
  exit 1
fi
read_pos=$(($(wc -c <"$stream") + 1))

send_locked() {
  sql="$1"
  marker="$2"
  waitticks="$3"

  printf '%s\n' "$sql" >&3
  printf "SELECT '%s';\n" "$marker" >&3

  waited=0
  while [ "$waited" -lt "$waitticks" ]; do
    if tail -c +"$read_pos" "$stream" 2>/dev/null | grep -q "$marker"; then
      break
    fi
    if ! kill -0 "$writer_pid" 2>/dev/null; then
      break
    fi
    sleep 0.1
    waited=$((waited + 1))
  done

  chunk=$(tail -c +"$read_pos" "$stream" 2>/dev/null || true)
  read_pos=$(($(wc -c <"$stream") + 1))

  if ! printf '%s' "$chunk" | grep -q "$marker"; then
    echo "ERROR: la sesión psql no respondió (timeout o corte)" >&2
    printf '%s\n' "$chunk" >&2
    cat "$err" >&2 2>/dev/null || true
    exit 1
  fi

  reply=$(printf '%s' "$chunk" | sed "/$marker/d")
}

applied_count=0
skipped_count=0
for file in "$MIGRATIONS_DIR"/*.sql; do
  [ -e "$file" ] || continue

  version=$(basename "$file" .sql)
  checksum=$(sha256sum "$file" | awk '{print $1}')

  send_locked "SELECT checksum FROM schema_migrations WHERE version = '$version';" "__END__" "$WAIT_QUERY_TICKS"
  applied=$(printf '%s' "$reply" | tr -d '[:space:]')

  if [ -n "$applied" ]; then
    if [ "$applied" != "$checksum" ]; then
      echo "ERROR: la migración $version ya fue aplicada pero cambió (checksum distinto)" >&2
      exit 1
    fi
    skipped_count=$((skipped_count + 1))
    continue
  fi

  printf '\n[migrate] aplicando %s\n' "$version" >&2

  {
    printf 'BEGIN;\n'
    cat "$file"
    printf "INSERT INTO schema_migrations (version, checksum) VALUES ('%s', '%s') ON CONFLICT (version) DO NOTHING;\n" "$version" "$checksum"
    printf 'COMMIT;\n'
  } >&3
  printf "SELECT '__MIG_END__';\n" >&3

  waited=0
  mig_output=""
  while [ "$waited" -lt "$WAIT_MIGRATION_TICKS" ]; do
    mig_output=$(tail -c +"$read_pos" "$stream" 2>/dev/null || true)
    if printf '%s' "$mig_output" | grep -q "__MIG_END__"; then
      break
    fi
    if ! kill -0 "$writer_pid" 2>/dev/null; then
      break
    fi
    sleep 0.1
    waited=$((waited + 1))
  done
  read_pos=$(($(wc -c <"$stream") + 1))

  if ! printf '%s' "$mig_output" | grep -q "__MIG_END__"; then
    echo "ERROR: la sesión psql no respondió aplicando $version (timeout o corte)" >&2
    printf '%s\n' "$mig_output" >&2
    cat "$err" >&2 2>/dev/null || true
    exit 1
  fi
  applied_count=$((applied_count + 1))
done

exec 3>&-
fd_open=0
_waited=0
while kill -0 "$writer_pid" 2>/dev/null && [ "$_waited" -lt 100 ]; do
  sleep 0.1
  _waited=$((_waited + 1))
done
kill "$writer_pid" 2>/dev/null || true
wait "$writer_pid" 2>/dev/null || true
writer_pid=""

echo ""
echo "Migraciones al día ($applied_count aplicadas, $skipped_count sin cambios)"
echo ""

# audit_logs es append-only (ISO 9001: solo SELECT e INSERT). El resto requiere CRUD completo.
missing=$(run_sql -tAc "
  SELECT format('%I', t.table_name)
  FROM information_schema.tables t
  WHERE t.table_schema = 'public'
    AND t.table_type = 'BASE TABLE'
    AND t.table_name <> 'schema_migrations'
    AND (
      (
        t.table_name = 'audit_logs'
        AND NOT (
          has_table_privilege('$APP_GROUP', format('%I.%I', t.table_schema, t.table_name), 'SELECT')
          AND has_table_privilege('$APP_GROUP', format('%I.%I', t.table_schema, t.table_name), 'INSERT')
        )
      )
      OR (
        t.table_name <> 'audit_logs'
        AND NOT (
          has_table_privilege('$APP_GROUP', format('%I.%I', t.table_schema, t.table_name), 'SELECT')
          AND has_table_privilege('$APP_GROUP', format('%I.%I', t.table_schema, t.table_name), 'INSERT')
          AND has_table_privilege('$APP_GROUP', format('%I.%I', t.table_schema, t.table_name), 'UPDATE')
          AND has_table_privilege('$APP_GROUP', format('%I.%I', t.table_schema, t.table_name), 'DELETE')
        )
      )
    );
")

if [ -n "$missing" ]; then
  echo "ERROR: faltan grants DML para '$APP_GROUP' en las tablas: $missing" >&2
  exit 1
fi

echo ""
echo "Grants verificados para $APP_GROUP"
echo ""
