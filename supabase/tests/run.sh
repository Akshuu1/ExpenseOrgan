#!/bin/sh
# Usage: DATABASE_URL=postgres://user:pass@host/any_database sh supabase/tests/run.sh
# Creates a throwaway database, applies the migration, tests the privacy rules, then drops it.
set -e
cd "$(dirname "$0")"
DB="rls_test_$$"
psql -q "$DATABASE_URL" -c "create database $DB"
trap 'psql -q "$DATABASE_URL" -c "drop database $DB" -c "drop role if exists authenticated"' EXIT
URL=$(echo "$DATABASE_URL" | sed "s#/[^/]*\$#/$DB#")
psql -q -v ON_ERROR_STOP=1 "$URL" -f stub.sql -f ../migrations/*.sql
psql -q -v ON_ERROR_STOP=1 "$URL" -f rls.sql >/dev/null 2>"/tmp/$DB.log" || { cat "/tmp/$DB.log"; rm "/tmp/$DB.log"; exit 1; }
sed -n 's/.*NOTICE: *//p' "/tmp/$DB.log"; rm "/tmp/$DB.log"
psql -tA "$URL" -c "select 'MISSING RLS: ' || relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity" | grep . && exit 1
echo "All privacy rules hold."
