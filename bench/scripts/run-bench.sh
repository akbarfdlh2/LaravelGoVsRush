#!/usr/bin/env bash
set -euo pipefail

BENCH_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT_DIR="$(cd "$BENCH_DIR/.." && pwd)"

APP_PORT="${APP_PORT:-8090}"
WARMUP_SECS="${WARMUP_SECS:-15}"
MEASURE_SECS="${MEASURE_SECS:-30}"
REPS="${REPS:-3}"
VUS_LIST="${VUS_LIST:-1 10 50}"
SCENARIOS="${SCENARIOS:-detail list list_category create update delete mixed}"
MSSQL_POOL_MAX="${MSSQL_POOL_MAX:-20}"
RESULTS_DIR="${RESULTS_DIR:-$BENCH_DIR/results/$(date +%Y%m%d-%H%M%S)}"
CLOCK_TICKS="$(getconf CLK_TCK)"

GO_BIN="$ROOT_DIR/laravel-go/bin/app"
RUST_BIN="$ROOT_DIR/laravel-rust/target/release/laravel-rust-skeleton"

mkdir -p "$RESULTS_DIR"
RESULTS_DIR="$(cd "$RESULTS_DIR" && pwd)"

if [ ! -x "$GO_BIN" ]; then
  echo "missing release binary: $GO_BIN" >&2
  exit 1
fi
if [ ! -x "$RUST_BIN" ]; then
  echo "missing release binary: $RUST_BIN" >&2
  exit 1
fi

APP_PID=""

stop_app() {
  if [ -n "$APP_PID" ] && kill -0 "$APP_PID" 2>/dev/null; then
    kill "$APP_PID" 2>/dev/null || true
    for _ in $(seq 1 50); do
      if ! kill -0 "$APP_PID" 2>/dev/null; then
        break
      fi
      sleep 0.1
    done
    kill -9 "$APP_PID" 2>/dev/null || true
    wait "$APP_PID" 2>/dev/null || true
  fi
  APP_PID=""
}

trap stop_app EXIT

start_app() {
  local app="$1"
  stop_app

  if [ "$app" = "go" ]; then
    (
      cd "$ROOT_DIR/laravel-go"
      exec env \
        APP_ENV=production \
        APP_DEBUG=false \
        APP_URL="http://127.0.0.1:$APP_PORT" \
        LOG_LEVEL=error \
        SERVER_HOST=127.0.0.1 \
        SERVER_PORT="$APP_PORT" \
        MSSQL_POOL_MAX="$MSSQL_POOL_MAX" \
        GOMAXPROCS=2 \
        taskset -c 4-5 "$GO_BIN"
    ) >"$RESULTS_DIR/app_go.log" 2>&1 &
    APP_PID=$!
  else
    (
      cd "$ROOT_DIR/laravel-rust"
      exec env \
        APP_ENV=production \
        APP_DEBUG=false \
        APP_URL="http://127.0.0.1:$APP_PORT" \
        LOG_LEVEL=error \
        SERVER_HOST=127.0.0.1 \
        SERVER_PORT="$APP_PORT" \
        MSSQL_POOL_MAX="$MSSQL_POOL_MAX" \
        taskset -c 4-5 "$RUST_BIN"
    ) >"$RESULTS_DIR/app_rust.log" 2>&1 &
    APP_PID=$!
  fi

  local ready=0
  for _ in $(seq 1 100); do
    if ! kill -0 "$APP_PID" 2>/dev/null; then
      echo "$app exited unexpectedly; check $RESULTS_DIR/app_${app}.log" >&2
      exit 1
    fi
    if curl -sf "http://127.0.0.1:$APP_PORT/up" >/dev/null 2>&1 &&
       curl -sf "http://127.0.0.1:$APP_PORT/api/products/1" >/dev/null 2>&1; then
      ready=1
      break
    fi
    sleep 0.1
  done

  if [ "$ready" -ne 1 ]; then
    echo "$app failed health check on port $APP_PORT" >&2
    exit 1
  fi
}

is_write_scenario() {
  case "$1" in
    create|update|delete|mixed) return 0 ;;
    *) return 1 ;;
  esac
}

run_k6() {
  local scenario="$1" phase="$2" vu="$3" rep="$4" app="$5" duration="$6" out_name="$7"
  local -a command=(docker run --rm --user "$(id -u):$(id -g)" --network host --cpuset-cpus 6-7
    -v "$BENCH_DIR/k6:/scripts:ro"
    -v "$RESULTS_DIR:/results"
    -e BASE_URL="http://127.0.0.1:$APP_PORT"
    -e SCENARIO="$scenario"
    -e PHASE="$phase"
    -e VUS="$vu"
    -e DURATION="$duration"
    -e RUN_ID="$rep"
    -e APP_NAME="$app"
    -e SUMMARY_OUT="${out_name:+/results/$out_name}"
    grafana/k6:latest run --quiet /scripts/products.js)

  if [ "$phase" = measure ]; then
    local summary_path="$RESULTS_DIR/$out_name"
    if ! node "$BENCH_DIR/scripts/measure-process.mjs" "$APP_PID" "$summary_path" "$CLOCK_TICKS" "${command[@]}"; then
      rm -f -- "$summary_path"
      return 1
    fi
  else
    "${command[@]}"
  fi
}

write_meta() {
  local go_ver rust_ver go_driver rust_driver mssql_ver cpu_model mem_total containers encrypt_opts
  go_ver=$(cd "$ROOT_DIR/laravel-go" && go version)
  rust_ver=$(rustc --version)
  go_driver=$(cd "$ROOT_DIR/laravel-go" && go list -m -f '{{.Version}}' github.com/microsoft/go-mssqldb)
  rust_driver=$(awk '/^name = "tiberius"/{getline; gsub(/"/, "", $3); print $3; exit}' "$ROOT_DIR/laravel-rust/Cargo.lock")
  mssql_ver=$("$BENCH_DIR/scripts/db.sh" sql -h -1 -W -Q "SET NOCOUNT ON; SELECT LEFT(REPLACE(@@VERSION, CHAR(10), ' '), 120);" | tr -d '\r' | xargs)
  cpu_model=$(awk -F: '/model name/{print $2; exit}' /proc/cpuinfo | xargs)
  mem_total=$(awk '/MemTotal/{printf "%.1f GiB", $2/1024/1024}' /proc/meminfo)
  containers=$(docker ps --format '{{.Names}} ({{.Image}})' | paste -sd '; ' -)
  encrypt_opts="go=FALSE; rust=FALSE"

  cat >"$RESULTS_DIR/meta.json" <<EOF
{
  "timestamp": "$(date -Iseconds)",
  "os": "$(uname -srm)",
  "cpu": "$cpu_model",
  "ram": "$mem_total",
  "go_version": "$go_ver",
  "rust_version": "$rust_ver",
  "go_mssqldb": "$go_driver",
  "tiberius": "$rust_driver",
  "sql_server": "$mssql_ver",
  "encrypt_option": "$encrypt_opts",
  "app_port": $APP_PORT,
  "mssql_pool_max": $MSSQL_POOL_MAX,
  "warmup_secs": $WARMUP_SECS,
  "measure_secs": $MEASURE_SECS,
  "reps": $REPS,
  "vus_list": "$VUS_LIST",
  "scenarios": "$SCENARIOS",
  "cpu_pinning": {
    "sql_server": "0-3",
    "app": "4-5",
    "k6": "6-7"
  },
  "running_containers": "$containers"
}
EOF
}

write_meta

for scenario in $SCENARIOS; do
  for vu in $VUS_LIST; do
    for rep in $(seq 1 "$REPS"); do
      if [ $((rep % 2)) -eq 1 ]; then
        apps=(go rust)
      else
        apps=(rust go)
      fi

      for app in "${apps[@]}"; do
        out_file="${scenario}_vu${vu}_rep${rep}_${app}.json"
        if [ -f "$RESULTS_DIR/$out_file" ]; then
          echo "skip existing $out_file"
          continue
        fi

        if is_write_scenario "$scenario"; then
          stop_app
          "$BENCH_DIR/scripts/db.sh" restore "bench_${app}"
        fi

        start_app "$app"

        if [ "$WARMUP_SECS" -gt 0 ]; then
          run_k6 "$scenario" warmup "$vu" "$rep" "$app" "${WARMUP_SECS}s" ""
        fi

        run_k6 "$scenario" measure "$vu" "$rep" "$app" "${MEASURE_SECS}s" "$out_file"
        stop_app
      done
    done
  done
done

echo "Benchmark finished. Results in $RESULTS_DIR"
