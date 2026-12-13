#!/usr/bin/env bash
# Expand/contract demo — PostgreSQL pe (EMS production SQL Server/Azure SQL hai; pattern same, syntax alag).
set -euo pipefail
DB=ems_migrations_demo
psql -q -d postgres -c "DROP DATABASE IF EXISTS $DB" -c "CREATE DATABASE $DB"
psql -q -d $DB -f 000_baseline.sql
psql -q -d $DB -f 001_expand.sql
psql -q -d $DB -f demo.sql
psql -q -d $DB -f 002_contract.sql
psql -q -d $DB -c '\d employees'
