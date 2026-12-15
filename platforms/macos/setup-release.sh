#!/bin/bash
# Run once on the signing Mac. Secrets go to the repository's mac-release environment.
set -euo pipefail
repo=meliherdem06/GpCode
target="repos/$repo/environments/mac-release"
gh auth status --hostname github.com
gh api "repos/$repo/actions/workflows/release-mac.yml" --silent
echo "Developer ID Application sertifikanı özel anahtarıyla birlikte parola korumalı .p12 olarak dışa aktar."
echo "Sertifika ve imzalama bilgileri $repo → mac-release ortamına GitHub Secrets olarak aktarılacak."
read -r -p "P12 dosyasının tam yolu: " certificate
test -s "$certificate"
read -r -s -p "P12 parolası: " cert_password
echo
read -r -p "Apple hesabı e-postası: " apple_id
read -r -p "Apple Team ID: " team
read -r -s -p "Apple uygulamaya özgü parola: " app_password
echo
: "${cert_password:?}" "${apple_id:?}" "${team:?}" "${app_password:?}"
# Keep existing environment protection rules intact.
if ! gh api "$target" --silent 2>/dev/null; then
  gh api --method PUT "$target" --silent --input - <<'JSON'
{"deployment_branch_policy":{"protected_branches":false,"custom_branch_policies":true}}
JSON
fi
if [[ "$(gh api "$target" --jq '.deployment_branch_policy.custom_branch_policies')" != true ]]; then
  echo "GitHub → Settings → Environments → mac-release → Deployment branches and tags altında yalnızca main dalını seçip tekrar çalıştır."
  exit 1
fi
policies=$(gh api "$target/deployment-branch-policies" --jq '.branch_policies[] | .type + "/" + .name')
if [[ -z "$policies" ]]; then
  gh api --method POST "$target/deployment-branch-policies" -f name=main -f type=branch --silent
elif [[ "$policies" != branch/main ]]; then
  echo "mac-release ortamında yalnızca main dalına izin verip tekrar çalıştır."
  exit 1
fi
save_secret() {
  gh secret set "$1" --repo "$repo" --env mac-release
}
base64 < "$certificate" | tr -d '\r\n' | save_secret MAC_CERTIFICATE
printf '%s' "$cert_password" | save_secret MAC_CERT_PASSWORD
printf '%s' "$apple_id" | save_secret APPLE_ID
printf '%s' "$team" | save_secret APPLE_TEAM_ID
printf '%s' "$app_password" | save_secret APPLE_APP_PASSWORD
gh workflow run release-mac.yml --repo "$repo" --ref main
echo "Yayın başlatıldı. https://github.com/$repo/actions/workflows/release-mac.yml"
