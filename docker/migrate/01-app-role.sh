#!/bin/sh
set -eu

# ============================================================
#  ALMACEN AGD - Setup de roles de base de datos (idempotente)
#    - almacen_app      grupo NOLOGIN dueño de permisos DML
#    - $DATABASE_USER   login de la aplicación, miembro del grupo
# ============================================================

export PGPASSWORD="${PGPASSWORD:-$POSTGRES_PASSWORD}"
PGHOST="${PGHOST:-postgres}"
PGPORT="${PGPORT:-5432}"

APP_GROUP=almacen_app

echo "Esperando a Postgres en $PGHOST:$PGPORT..."
for _ in $(seq 1 60); do
  pg_isready -h "$PGHOST" -p "$PGPORT" -U "$POSTGRES_USER" >/dev/null 2>&1 && break
  sleep 1
done

if ! pg_isready -h "$PGHOST" -p "$PGPORT" -U "$POSTGRES_USER" >/dev/null 2>&1; then
  echo "Postgres no respondió a tiempo" >&2
  exit 1
fi

echo ""
echo "[roles] creando grupo $APP_GROUP y login $DATABASE_USER"
echo ""

psql -v ON_ERROR_STOP=1 \
  -v app_group="$APP_GROUP" \
  -v app_user="$DATABASE_USER" \
  -v app_password="$DATABASE_PASSWORD" \
  -v app_db="$POSTGRES_DB" \
  --host "$PGHOST" \
  --port "$PGPORT" \
  --username "$POSTGRES_USER" \
  --dbname "$POSTGRES_DB" <<-'EOSQL'
  SELECT format('CREATE ROLE %I NOLOGIN', :'app_group')
  WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'app_group')
  \gexec

  SELECT format('CREATE ROLE %I LOGIN', :'app_user')
  WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = :'app_user')
  \gexec

  SELECT format('ALTER ROLE %I WITH LOGIN PASSWORD %L', :'app_user', :'app_password')
  \gexec

  SELECT format('GRANT %I TO %I', :'app_group', :'app_user')
  WHERE :'app_group' <> :'app_user'
  \gexec

  SELECT format('GRANT CONNECT ON DATABASE %I TO %I', :'app_db', :'app_user')
  \gexec

  SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_user')
  \gexec

  SELECT format('GRANT USAGE ON SCHEMA public TO %I', :'app_group')
  \gexec
EOSQL

echo ""
echo "Roles listos: grupo $APP_GROUP + login $DATABASE_USER"
echo ""
