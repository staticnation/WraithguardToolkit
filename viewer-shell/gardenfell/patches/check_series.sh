#!/bin/sh
# Checks the patch series: reverse-applies patches/0*.patch newest first to a copy of the
# tree (strictly: no fuzz, no offset needed to be tolerated beyond git apply's own), compares
# then applies the series forward again and compares with the tree byte for byte, and
# finally compares the SHA-256 list in VENDOR.md with the tree (the list is of the files as
# they stand, patches in, as VENDOR.md's Updating section generates it).
# Usage: patches/check_series.sh   (from anywhere; works on a copy under $TMPDIR, edits nothing)
set -u
here=$(cd "$(dirname "$0")/.." && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/rev"
( cd "$here" && tar -c --exclude=./target --exclude=./fixture --exclude=./patches . ) | tar -x -C "$tmp/rev"
fail=0
# The patch list, one path a line: read with `read -r`, never word-split, so a tree under a
# folder with a space in its name (`subset sort`) works.
for p in "$here"/patches/0*.patch; do printf '%s\n' "$p"; done > "$tmp/fwd.list"
sort -r "$tmp/fwd.list" > "$tmp/rev.list"
while IFS= read -r p; do
  if ! ( cd "$tmp/rev" && git apply -R --whitespace=nowarn "$p" ) 2>"$tmp/err"; then
    echo "REVERSE FAILS: $(basename "$p")"; sed 's/^/    /' "$tmp/err" | head -5; fail=1; break
  fi
  # git apply -R leaves an empty file behind for a plain-diff creation (`@@ -0,0 +1,N @@`)
  awk '/^\+\+\+ b\//{f=substr($2,3)} /^@@ -0,0 \+/{print f}' "$p" | while read -r f; do
    [ -f "$tmp/rev/$f" ] && [ ! -s "$tmp/rev/$f" ] && rm "$tmp/rev/$f"
  done
done < "$tmp/rev.list"
[ $fail = 0 ] && echo "reverse: all $(wc -l < "$tmp/fwd.list" | tr -d ' ') patches reverse cleanly"
if [ $fail = 0 ]; then
  while IFS= read -r p; do
    if ! ( cd "$tmp/rev" && git apply --whitespace=nowarn "$p" ) 2>"$tmp/err"; then
      echo "FORWARD FAILS: $(basename "$p")"; sed 's/^/    /' "$tmp/err" | head -5; fail=1; break
    fi
  done < "$tmp/fwd.list"
  if [ $fail = 0 ] || [ -d "$tmp/rev/crates" ]; then
    d=$(diff -rq "$here" "$tmp/rev" -x patches -x target -x fixture)
    if [ -n "$d" ]; then echo "FORWARD differs from the tree:"; echo "$d"; fail=1
    else echo "forward: the series reproduces the tree byte for byte"; fi
  fi
fi
# the list in VENDOR.md against the tree itself
sed -n '/^## File hashes/,$p' "$here/VENDOR.md" | grep -E '^[0-9a-f]{64}  \./' > "$tmp/list"
( cd "$here" && find . -type f ! -name VENDOR.md ! -name Cargo.toml ! -name Cargo.lock ! -path './target/*' ! -path './fixture/*' ! -path './patches/*' -print0 | sort -z | xargs -0 sha256sum ) > "$tmp/have"
if diff "$tmp/list" "$tmp/have" > "$tmp/hd"; then echo "hashes: VENDOR.md's list matches all $(wc -l < "$tmp/list") files"
else echo "HASH LIST differs from the tree (< VENDOR.md, > tree):"; cat "$tmp/hd"; fail=1; fi
exit $fail
