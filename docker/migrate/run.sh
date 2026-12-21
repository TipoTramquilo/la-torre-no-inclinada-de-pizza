#!/bin/sh
# ============================================================
#  ALMACEN AGD - Setup de base de datos (one-shot)
#  Orden:
#    01-app-role.sh   - crea rol de app + permisos base
#    02-migrations.sh - aplica migraciones SQL versionadas
# ============================================================

set -e

sh /migrate/01-app-role.sh
sh /migrate/02-migrations.sh
