#!/usr/bin/env bash
# Åpner Akse i en spesifikk Chrome-versjon (Chrome for Testing).
#
# Bruk:
#   scripts/testIChrome.sh <chrome-versjon> [url]
#
# Eksempler:
#   scripts/testIChrome.sh 116                          # dev-server + Chrome 116
#   scripts/testIChrome.sh 128 https://skaperiet.no/akse
#
# Uten [url] brukes dev-serveren (http://localhost:5173/?cloud) — den startes
# automatisk hvis den ikke allerede kjører, og stoppes igjen når Chrome lukkes.
set -euo pipefail

VERSION="${1:?Bruk: scripts/testIChrome.sh <chrome-versjon> [url]}"
URL="${2:-}"

REPO_DIR="$(cd "$(dirname "$0")/.." && pwd)"
CACHE_DIR="${HOME}/.cache/chrome-for-testing"
DEV_URL="http://localhost:5173"

# ── Last ned (eller gjenbruk) Chrome for Testing ────────────────────────────
echo "Henter Chrome for Testing ${VERSION} (cache: ${CACHE_DIR}) ..."
INSTALL_OUTPUT="$(npx --yes @puppeteer/browsers install "chrome@${VERSION}" --path "${CACHE_DIR}" | tail -1)"
# Utskriften er "chrome@<full-versjon> <sti til binær>" — stien kan ha mellomrom.
CHROME_BIN="${INSTALL_OUTPUT#* }"
if [[ ! -x "${CHROME_BIN}" ]]; then
  echo "Fant ikke Chrome-binæren. Utskrift fra nedlasting: ${INSTALL_OUTPUT}" >&2
  exit 1
fi
echo "Bruker: ${CHROME_BIN}"

# ── Sørg for at dev-serveren kjører hvis vi skal mot localhost ──────────────
DEV_PID=""
cleanup() {
  if [[ -n "${DEV_PID}" ]]; then
    echo "Stopper dev-server (pid ${DEV_PID})"
    kill "${DEV_PID}" 2>/dev/null || true
  fi
}
trap cleanup EXIT

if [[ -z "${URL}" ]]; then
  URL="${DEV_URL}/?cloud"
  if ! curl -sf -o /dev/null "${DEV_URL}"; then
    echo "Starter dev-server (npm run dev) ..."
    (cd "${REPO_DIR}" && npm run dev >/tmp/testIChrome-dev.log 2>&1) &
    DEV_PID=$!
    for _ in $(seq 1 60); do
      curl -sf -o /dev/null "${DEV_URL}" && break
      sleep 0.5
    done
    if ! curl -sf -o /dev/null "${DEV_URL}"; then
      echo "Dev-serveren svarte ikke på ${DEV_URL} — se /tmp/testIChrome-dev.log" >&2
      exit 1
    fi
  fi
fi

# ── Start Chrome med egen profil (kolliderer ikke med vanlig Chrome) ────────
PROFILE_DIR="$(mktemp -d "/tmp/chrome-${VERSION}-profil.XXXXXX")"
echo "Åpner ${URL} i Chrome ${VERSION} ..."
"${CHROME_BIN}" \
  --user-data-dir="${PROFILE_DIR}" \
  --no-first-run \
  --no-default-browser-check \
  "${URL}"

rm -rf "${PROFILE_DIR}"
