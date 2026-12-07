#!/usr/bin/env bash
# Arranca, detiene o consulta la instancia MySQL 8.4 del ERP (puerto 3307).
# No usa brew services ni brew link: convive con mysql@8.0 en 3306.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "$0")/.." && pwd)"
CNF="${ROOT_DIR}/mysql/my-erp-ht.cnf"
PREFIX="${HOMEBREW_PREFIX:-/opt/homebrew}"
MYSQL_OPT="${PREFIX}/opt/mysql@8.4"
VAR_DIR="${PREFIX}/var/erp-ht-mysql"
DATA_DIR="${VAR_DIR}/data"
PID_FILE="${VAR_DIR}/mysqld.pid"
SOCKET="${VAR_DIR}/mysql.sock"
MYSQLD="${MYSQL_OPT}/bin/mysqld"
MYSQL_BIN="${MYSQL_OPT}/bin/mysql"
MYSQLADMIN="${MYSQL_OPT}/bin/mysqladmin"

die() {
  printf '%s\n' "$*" >&2
  exit 1
}

require_bins() {
  [[ -x "${MYSQLD}" ]] || die "No está mysql@8.4. Instalalo con: brew install mysql@8.4"
  [[ -f "${CNF}" ]] || die "Falta ${CNF}"
}

is_running() {
  if [[ -f "${PID_FILE}" ]]; then
    local pid
    pid="$(cat "${PID_FILE}")"
    if kill -0 "${pid}" 2>/dev/null; then
      return 0
    fi
  fi
  return 1
}

cmd_status() {
  require_bins
  if is_running; then
    local ver=""
    if "${MYSQLADMIN}" --defaults-file="${CNF}" --protocol=SOCKET ping --silent 2>/dev/null; then
      ver="$("${MYSQL_BIN}" --defaults-file="${CNF}" --protocol=SOCKET -Nse 'SELECT VERSION()' 2>/dev/null || true)"
    fi
    printf 'MySQL ERP: running (pid %s, socket %s)\n' "$(cat "${PID_FILE}")" "${SOCKET}"
    if [[ -n "${ver}" ]]; then
      printf 'Version: %s\n' "${ver}"
    fi
    return 0
  fi
  printf 'MySQL ERP: stopped\n'
  return 1
}

cmd_init() {
  require_bins
  if [[ -d "${DATA_DIR}" ]] && [[ -n "$(ls -A "${DATA_DIR}" 2>/dev/null || true)" ]]; then
    die "El datadir ya existe (${DATA_DIR}). No se reinicializa."
  fi
  mkdir -p "${VAR_DIR}"
  "${MYSQLD}" --defaults-file="${CNF}" --initialize-insecure
  printf 'Datadir inicializado en %s (root sin clave, solo socket).\n' "${DATA_DIR}"
}

cmd_start() {
  require_bins
  if is_running; then
    printf 'Ya estaba en marcha (pid %s).\n' "$(cat "${PID_FILE}")"
    return 0
  fi
  if [[ ! -d "${DATA_DIR}" ]] || [[ -z "$(ls -A "${DATA_DIR}" 2>/dev/null || true)" ]]; then
    die "Datadir vacío. Corré primero: $0 init"
  fi
  # Comprobar que el 8.0 sigue en 3306 no es obligatorio; sí evitar ocupar 3307 dos veces.
  if lsof -nP -iTCP:3307 -sTCP:LISTEN >/dev/null 2>&1; then
    die "El puerto 3307 ya está en uso."
  fi
  # --daemonize: mysqld 8.4 no se desprende solo; sin esto el script queda bloqueado.
  "${MYSQLD}" --defaults-file="${CNF}" --daemonize
  for _ in $(seq 1 40); do
    if "${MYSQLADMIN}" --defaults-file="${CNF}" --protocol=SOCKET ping --silent 2>/dev/null; then
      printf 'MySQL ERP escuchando en 127.0.0.1:3307\n'
      return 0
    fi
    sleep 0.25
  done
  die "No respondió a tiempo. Revisá ${VAR_DIR}/mysqld.err"
}

cmd_stop() {
  require_bins
  if ! is_running; then
    printf 'Ya estaba detenido.\n'
    return 0
  fi
  "${MYSQLADMIN}" --defaults-file="${CNF}" --protocol=SOCKET shutdown
  for _ in $(seq 1 40); do
    if ! is_running; then
      printf 'MySQL ERP detenido.\n'
      return 0
    fi
    sleep 0.25
  done
  die "No se detuvo a tiempo (pid $(cat "${PID_FILE}" 2>/dev/null || echo '?'))."
}

cmd_mysql() {
  require_bins
  is_running || die "MySQL ERP no está en marcha. Corré: $0 start"
  exec "${MYSQL_BIN}" --defaults-file="${CNF}" --protocol=SOCKET "$@"
}

usage() {
  cat <<EOF
Uso: $0 <init|start|stop|status|mysql> [args...]

  init     Inicializa el datadir (una sola vez, --initialize-insecure)
  start    Arranca mysqld 8.4 en 127.0.0.1:3307
  stop     Detiene la instancia del ERP
  status   Muestra si está en marcha
  mysql    Cliente mysql por socket (root local de esta instancia)

No usa brew services ni brew link. El MySQL 8.0 del puerto 3306 no se toca.
EOF
}

main() {
  local cmd="${1:-}"
  shift || true
  case "${cmd}" in
    init) cmd_init "$@" ;;
    start) cmd_start "$@" ;;
    stop) cmd_stop "$@" ;;
    status) cmd_status "$@" ;;
    mysql) cmd_mysql "$@" ;;
    *) usage; exit 1 ;;
  esac
}

main "$@"
