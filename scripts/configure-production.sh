#!/usr/bin/env bash
set -euo pipefail
set +x
origin=https://hectara.edbelluti.com
check() {
  local login status webhook
  login=$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -H "Origin: $origin" -d 'email=invalid' "$origin/api/billing/pt-br/login")
  status=$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' "$origin/api/billing/pt-br/status")
  webhook=$(curl -sS --max-time 10 -o /dev/null -w '%{http_code}' -d '{}' "$origin/api/stripe/webhook")
  printf 'Invalid email %s (expected 400), guest status %s (expected 401), unsigned webhook %s (expected 400)\n' "$login" "$status" "$webhook"
  [[ "$login/$status/$webhook" == 400/401/400 ]]
}
if [[ ${1:-} == --check ]]; then
  check
  exit
fi
if [[ ! -t 0 ]]; then echo "Run this in an interactive terminal."; exit 1; fi
printf 'Update the three runtime secrets on the production hectara Worker. Input is hidden. Ctrl+C cancels before upload.\n'
prompt_secret() {
  local value
  while true; do
    printf '%s: ' "$1" >&2
    IFS= read -rs value || exit 1
    printf '\n' >&2
    if [[ "$value" =~ $2 ]]; then printf '%s' "$value"; return; fi
    echo "Unexpected format. Paste the value only." >&2
  done
}
stripe=$(prompt_secret STRIPE_SECRET_KEY '^(sk|rk)_(test|live)_[a-zA-Z0-9_-]+$')
webhook=$(prompt_secret STRIPE_WEBHOOK_SECRET '^whsec_[a-zA-Z0-9_-]+$')
resend=$(prompt_secret RESEND_API_KEY '^re_[a-zA-Z0-9_-]+$')
printf '{"STRIPE_SECRET_KEY":"%s","STRIPE_WEBHOOK_SECRET":"%s","RESEND_API_KEY":"%s"}\n' "$stripe" "$webhook" "$resend" |
  npx --yes wrangler@4.175.0 secret bulk --name hectara
unset stripe webhook resend
for delay in 2 5 10; do
  sleep "$delay"
  if check; then echo 'Runtime checks passed. Test checkout and email delivery separately.'; exit 0; fi
done
echo 'Runtime checks still failing. Retry with npm run check:production.'
exit 1
