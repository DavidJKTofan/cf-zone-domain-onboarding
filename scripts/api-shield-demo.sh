#!/usr/bin/env bash
# Live demo of Cloudflare API Shield in front of the Onboarding Guides JSON API.
# Sends legitimate and malicious requests and checks the status and JSON `code` of each.
# See DEMO.md for what each check shows and where to find it in the dashboard.
#
# Usage: scripts/api-shield-demo.sh [--base URL] [--pause] [--enumeration] [--verbose]
# Needs only bash and curl. Exits 1 if any check fails.

set -uo pipefail

BASE="${BASE_URL:-https://onboarding.automatic-demo.com}"
UA='api-shield-demo/1.0 (+https://github.com/DavidJKTofan/cf-zone-domain-onboarding/blob/main/DEMO.md)'
PAUSE=0
ENUMERATION=0
VERBOSE=0

usage() {
	cat <<'EOF'
Usage: scripts/api-shield-demo.sh [options]

  --base URL       Origin to test (default: https://onboarding.automatic-demo.com, or $BASE_URL)
  --pause          Wait for Enter between sections (presenter mode)
  --enumeration    Also trigger the slug-enumeration rate limit. This blocks guide lookups
                   (/api/guides/*, /api/steps/*) from your IP for 10 minutes, so run it last.
  --verbose        Print each response body
  -h, --help       Show this help
EOF
}

while [ $# -gt 0 ]; do
	case "$1" in
		--base) BASE="${2:?--base needs a URL}"; shift 2 ;;
		--pause) PAUSE=1; shift ;;
		--enumeration) ENUMERATION=1; shift ;;
		--verbose) VERBOSE=1; shift ;;
		-h | --help) usage; exit 0 ;;
		*) echo "Unknown option: $1" >&2; usage >&2; exit 2 ;;
	esac
done
BASE="${BASE%/}"

command -v curl >/dev/null || { echo "curl is required" >&2; exit 2; }

if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then
	GREEN=$'\e[32m' RED=$'\e[31m' DIM=$'\e[2m' BOLD=$'\e[1m' RESET=$'\e[0m'
else
	GREEN='' RED='' DIM='' BOLD='' RESET=''
fi

PASSED=0
FAILED=0
BODY="$(mktemp)"
trap 'rm -f "$BODY"' EXIT

section() {
	if [ "$PAUSE" = 1 ] && [ "$PASSED$FAILED" != 00 ]; then
		read -r -p "${DIM}Press Enter for the next step...${RESET}" </dev/tty || true
	fi
	printf '\n%s%s%s\n%s%s%s\n' "$BOLD" "$1" "$RESET" "$DIM" "$2" "$RESET"
}

# request METHOD PATH [extra curl args...]: sets STATUS and CODE (the JSON "code" field, if any).
request() {
	local method="$1" path="$2"
	shift 2
	if [ "$method" = HEAD ]; then
		STATUS="$(curl -sS --head -o "$BODY" -w '%{http_code}' -A "$UA" "$@" "$BASE$path" 2>/dev/null)" || STATUS=000
		: >"$BODY"
	else
		STATUS="$(curl -sS -X "$method" -o "$BODY" -w '%{http_code}' -A "$UA" "$@" "$BASE$path" 2>/dev/null)" || STATUS=000
	fi
	CODE="$(grep -o '"code":"[A-Z_]*"' "$BODY" 2>/dev/null | head -n 1 | cut -d'"' -f4)"
}

# check EXPECTED_STATUS EXPECTED_CODE METHOD PATH [extra curl args...]
# EXPECTED_CODE "-" means the Worker answered, so no edge `code` is expected.
check() {
	local want_status="$1" want_code="$2" method="$3" path="$4"
	shift 4
	request "$method" "$path" "$@"
	local ok=1
	[ "$STATUS" = "$want_status" ] || ok=0
	if [ "$want_code" = - ]; then [ -z "$CODE" ] || ok=0; else [ "$CODE" = "$want_code" ] || ok=0; fi
	local shown="${CODE:-from the Worker}"
	if [ "$ok" = 1 ]; then
		PASSED=$((PASSED + 1))
		printf '  %sPASS%s  %s %-24s %-7s %s\n' "$GREEN" "$RESET" "$STATUS" "$shown" "$method" "$path"
	else
		FAILED=$((FAILED + 1))
		local expected="$want_status ${want_code/#-/from the Worker}"
		printf '  %sFAIL%s  %s %-24s %-7s %s  %s(expected %s)%s\n' "$RED" "$RESET" "$STATUS" "$shown" "$method" "$path" "$DIM" "$expected" "$RESET"
	fi
	if [ "$VERBOSE" = 1 ] && [ -s "$BODY" ]; then
		printf '        %s%s%s\n' "$DIM" "$(head -c 300 "$BODY" | tr '\n' ' ')" "$RESET"
	fi
}

echo "${BOLD}Cloudflare API Shield demo${RESET}: $BASE"

section "1. Legitimate traffic reaches the Worker" \
	"Documented operations, documented methods and well-formed slugs pass untouched."
check 200 - GET /api/guides
check 200 - GET /api/guides/zero-downtime-migration
check 200 - GET /api/steps/zero-downtime-migration
check 200 - GET /api/management
check 200 - GET /api/documentation
check 200 - GET /api/health
check 200 - GET /api/openapi.json
check 200 - GET /api
check 200 - GET /api/steps
check 200 - HEAD /api/guides
check 204 - OPTIONS /api/guides

section "2. Schema Validation: input that breaks the OpenAPI contract" \
	"The slug must match ^[a-z0-9-]+\$, so these never reach the Worker."
check 400 SCHEMA_VIOLATION GET /api/guides/Zero-Downtime
check 400 SCHEMA_VIOLATION GET /api/steps/foo_bar
check 400 SCHEMA_VIOLATION GET '/api/guides/..%2f..%2fetc%2fpasswd'

section "3. Endpoint Management: unknown endpoints (fallthrough rule)" \
	"Only saved operations are served; anything else gets 404 at the edge."
check 404 UNKNOWN_ENDPOINT GET /api/admin
check 404 UNKNOWN_ENDPOINT GET /api/v2/guides

section "4. Method enforcement on a read-only API" \
	"Write verbs are refused at the edge without invoking the Worker."
check 405 METHOD_NOT_ALLOWED POST /api/guides -H 'Content-Type: application/json' -d '{}'
check 405 METHOD_NOT_ALLOWED PUT /api/guides/zero-downtime-migration -H 'Content-Type: application/json' -d '{}'
check 405 METHOD_NOT_ALLOWED DELETE /api/steps/zero-downtime-migration

section "5. WAF attack score inside the API allowlist" \
	"Attack payloads in the query string score below 20 and are blocked."
check 403 ATTACK_DETECTED GET '/api/guides?q=%3Cscript%3Ealert(document.cookie)%3C%2Fscript%3E'
check 403 ATTACK_DETECTED GET '/api/guides?id=1%27%20UNION%20SELECT%20username,password%20FROM%20users--'

section "6. Logged, not blocked: an undeclared query parameter" \
	"Returns 200, and Security Analytics shows a Log event for the [API:onboarding] rule."
check 200 - GET '/api/guides/zero-downtime-migration?utm_source=api-shield-demo'

section "7. A well-formed but unknown slug" \
	"Only the Worker can answer this one (404 Guide not found). The enumeration limit counts these."
check 404 - GET /api/guides/does-not-exist

if [ "$ENUMERATION" = 1 ]; then
	section "8. Rate limiting on 404 responses (slug enumeration)" \
		"Over 20 not-found lookups a minute from one IP get 429 for 10 minutes."
	first_429=''
	statuses=''
	for i in $(seq 1 30); do
		request GET "/api/guides/nope-$RANDOM-$i"
		statuses="$statuses $STATUS"
		if [ "$STATUS" = 429 ] && [ "$CODE" = ENUMERATION_DETECTED ]; then
			first_429="$i"
			break
		fi
	done
	printf '  %sstatuses:%s%s\n' "$DIM" "$RESET" "$statuses"
	if [ -n "$first_429" ]; then
		PASSED=$((PASSED + 1))
		printf '  %sPASS%s  429 ENUMERATION_DETECTED after %s unknown slugs\n' "$GREEN" "$RESET" "$first_429"
	else
		FAILED=$((FAILED + 1))
		printf '  %sFAIL%s  no 429 ENUMERATION_DETECTED within 30 unknown slugs\n' "$RED" "$RESET"
	fi
else
	printf '\n%sSkipped: the slug-enumeration rate limit. Run with --enumeration to show it (blocks your IP for 10 minutes).%s\n' "$DIM" "$RESET"
fi

printf '\n%s%d passed%s, %s%d failed%s\n' "$GREEN" "$PASSED" "$RESET" "$([ "$FAILED" -gt 0 ] && echo "$RED")" "$FAILED" "$RESET"
[ "$FAILED" = 0 ]
