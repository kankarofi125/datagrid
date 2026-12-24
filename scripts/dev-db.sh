#!/usr/bin/env bash
# Self-contained local Postgres for DataGrid development.
# Data lives in .local/pg (gitignored). Never touches any hosted database.
#   scripts/dev-db.sh start | stop | status
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
DATA="$ROOT/.local/pg"
PORT="${DATAGRID_DB_PORT:-55442}"

case "${1:-start}" in
  start)
    if [ ! -f "$DATA/PG_VERSION" ]; then
      mkdir -p "$DATA"
      initdb -D "$DATA" -U datagrid --auth=trust --encoding=UTF8 --locale=C >/dev/null
    fi
    if ! pg_ctl -D "$DATA" status >/dev/null 2>&1; then
      pg_ctl -D "$DATA" -w -l "$ROOT/.local/pg.log" \
        -o "-p $PORT -c listen_addresses=127.0.0.1 -c unix_socket_directories=''" start >/dev/null
    fi
    psql -h 127.0.0.1 -p "$PORT" -U datagrid -d postgres -tAc \
      "select 1 from pg_database where datname='datagrid'" | grep -q 1 ||
      createdb -h 127.0.0.1 -p "$PORT" -U datagrid datagrid
    echo "DataGrid dev database ready on 127.0.0.1:$PORT"
    ;;
  stop) pg_ctl -D "$DATA" -w stop ;;
  status) pg_ctl -D "$DATA" status ;;
  *) echo "usage: $0 start|stop|status" >&2; exit 2 ;;
esac
