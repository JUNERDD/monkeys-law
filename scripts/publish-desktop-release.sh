#!/usr/bin/env bash
set -euo pipefail

fail() {
  echo "$*" >&2
  exit 1
}

# Only the signer subprocess receives the private key.
desktop_release_private_pem=${DESKTOP_UPDATE_PRIVATE_KEY:-}
unset DESKTOP_UPDATE_PRIVATE_KEY
repo=${GITHUB_REPOSITORY:?}
version=$(node -p "require('./apps/desktop/package.json').version")
tag="v$version"
prefix="Monkeys-Law-$version"
names=("$prefix-mac-arm64.dmg" "$prefix-win-x64.exe" "$prefix-linux-amd64.deb")
sidecar=desktop-update-signatures.json
stage=$(mktemp -d)
trap 'rm -rf -- "$stage"' EXIT
release=$(gh api --paginate "repos/$repo/releases?per_page=100" |
  jq -c --arg tag "$tag" '.[] | select(.tag_name == $tag)')

if [[ -n "$release" ]]; then
  if [[ $(jq -r '.draft' <<<"$release") == false ]]; then
    unset desktop_release_private_pem
    printf '%s\n' "$release" > "$stage/release.json"
    node scripts/desktop-release-signatures.mjs verify "$stage/release.json" > "$stage/expected.json"
    echo "Verified the three published installers for $tag."
    if [[ -n "${GITHUB_OUTPUT:-}" && $(jq -r '.prerelease' <<<"$release") == false ]]; then
      if ! curl --fail --silent --show-error --max-time 10 https://downloads.monkeyslaw.cc/latest.json |
        jq -e --slurpfile expected "$stage/expected.json" '. == $expected[0]' >/dev/null; then
        echo 'needs_mirror=true' >> "$GITHUB_OUTPUT"
      fi
    fi
    exit 0
  fi
  [[ $(jq -r '.target_commitish' <<<"$release") == "${GITHUB_SHA:?}" ]] ||
    fail "Draft $tag targets a different commit. Resume its original workflow run."
fi

ref="refs/tags/$tag"
tag_ref=$(gh api "repos/$repo/git/matching-refs/tags/$tag" |
  jq -r --arg ref "$ref" '.[] | select(.ref == $ref) | .ref')
if [[ -n "$tag_ref" ]]; then
  tag_commit=$(gh api "repos/$repo/commits/$tag" --jq '.sha')
  [[ "$tag_commit" == "${GITHUB_SHA:?}" ]] || fail "$ref already points to $tag_commit."
fi

gh run download "${GITHUB_RUN_ID:?}" --repo "$repo" --pattern 'desktop-*' --dir "$stage"
files=()
for name in "${names[@]}"; do
  matches=("$stage"/desktop-*/"$name")
  [[ ${#matches[@]} -eq 1 && -s "${matches[0]}" ]] || fail "Expected one nonempty $name."
  files+=("${matches[0]}")
done
DESKTOP_UPDATE_PRIVATE_KEY="$desktop_release_private_pem" node scripts/desktop-release-signatures.mjs \
  sign "$version" "$stage/$sidecar" "${files[@]}"
unset desktop_release_private_pem
files+=("$stage/$sidecar")

if [[ -z "$release" ]]; then
  prerelease=false
  if [[ ${version%%+*} == *-* ]]; then prerelease=true; fi
  notes="Choose the macOS (Apple silicon), Windows (x64) or Debian/Ubuntu (amd64) installer under Assets. Game assets and offline play are included.

For the latest stable version, visit the [public download page](https://downloads.monkeyslaw.cc/). No GitHub account is required.

[Verified build]($GITHUB_SERVER_URL/$repo/actions/runs/$GITHUB_RUN_ID)"
  gh release create "$tag" --repo "$repo" --draft --prerelease="$prerelease" \
    --target "$GITHUB_SHA" --title "Monkey's Law $version" --notes "$notes"
  release='{"assets":[]}'
fi

for file in "${files[@]}"; do
  name=${file##*/}
  state=$(jq -r --arg name "$name" '.assets[] | select(.name == $name) | .state' <<<"$release")
  case "$state" in
    '') gh release upload "$tag" --repo "$repo" "$file" ;;
    starter) gh release upload "$tag" --repo "$repo" --clobber "$file" ;;
    uploaded) ;;
    *) fail "Unexpected upload state for $name: $state" ;;
  esac
done

id=$(gh release view "$tag" --repo "$repo" --json databaseId --jq '.databaseId')
assets=$(gh api "repos/$repo/releases/$id/assets")
for file in "${files[@]}"; do
  hash=$(shasum -a 256 <"$file")
  jq -e --arg name "${file##*/}" --arg digest "sha256:${hash%% *}" \
    'any(.[]; .name == $name and .state == "uploaded" and .digest == $digest)' \
    <<<"$assets" >/dev/null || fail "Uploaded bytes do not match ${file##*/}."
done
gh release edit "$tag" --repo "$repo" --draft=false
if [[ ${version%%+*} != *-* && -n "${GITHUB_OUTPUT:-}" ]]; then
  echo 'needs_mirror=true' >> "$GITHUB_OUTPUT"
fi
