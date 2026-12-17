#!/usr/bin/env bash
set -euo pipefail

BENCH_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
set -a
source "$BENCH_DIR/.env"
set +a

CONTAINER=bench-mssql
DATABASES=(bench_go bench_rust)

sql() {
  docker exec -i "$CONTAINER" /opt/mssql-tools18/bin/sqlcmd -C -b -S localhost -U sa -P "$MSSQL_SA_PASSWORD" "$@"
}

up() {
  docker compose -f "$BENCH_DIR/docker-compose.yml" --env-file "$BENCH_DIR/.env" up -d --wait
}

init() {
  sql -i /bench/sql/01_databases.sql
}

seed() {
  mkdir -p "$BENCH_DIR/results"
  local report="$BENCH_DIR/results/seed.md"
  printf '| Database | Seed wall time (s) |\n|---|---|\n' > "$report"
  for db in "${DATABASES[@]}"; do
    sql -d "$db" -i /bench/sql/02_schema.sql
    local start end
    start=$(date +%s.%N)
    sql -d "$db" -i /bench/sql/03_seed.sql
    end=$(date +%s.%N)
    local seconds
    seconds=$(awk "BEGIN { printf \"%.2f\", $end - $start }")
    echo "$db seeded in ${seconds}s"
    printf '| %s | %s |\n' "$db" "$seconds" >> "$report"
  done
}

verify() {
  sql -i /bench/sql/04_verify.sql
}

backup() {
  docker exec -u 0 "$CONTAINER" bash -c 'mkdir -p /var/opt/mssql/backup && chown mssql /var/opt/mssql/backup'
  local targets=("${DATABASES[@]}")
  if [ "$#" -gt 0 ]; then
    targets=("$@")
  fi
  for db in "${targets[@]}"; do
    sql -v DB="$db" -i /bench/sql/05_backup.sql
  done
}

restore() {
  local db="${1:?usage: db.sh restore <bench_go|bench_rust>}"
  sql -v DB="$db" -i /bench/sql/restore.sql > /dev/null
}

case "${1:-}" in
  up) up ;;
  init) init ;;
  seed) seed ;;
  verify) verify ;;
  backup) shift; backup "$@" ;;
  restore) shift; restore "$@" ;;
  sql) shift; sql "$@" ;;
  all) up; init; seed; verify; backup ;;
  *) echo "usage: db.sh {up|init|seed|verify|backup [db...]|restore <db>|sql <args>|all}" >&2; exit 1 ;;
esac
