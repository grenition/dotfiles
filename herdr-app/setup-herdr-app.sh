#!/bin/sh
set -eu

DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
CONFIG_DIR="${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}"

is_config() {
  case "${1%/*}" in
    */mods) [ -f "$1/main.js" ] || [ -f "$1/link.js" ] ;;
    *) [ -f "$1" ] ;;
  esac
}

mkdir -p "$CONFIG_DIR/layouts" "$CONFIG_DIR/mods"

for link in "$CONFIG_DIR"/mods/* "$CONFIG_DIR"/layouts/*.json; do
  [ -L "$link" ] || continue
  is_config "$link" && continue
  target="$(readlink "$link")"
  relative="${link#"$CONFIG_DIR"/}"
  case "$target" in
    /*/"$relative") [ "${target%/*/*}" -ef "$DIR" ] && unlink "$link" ;;
  esac
done

for file in "$DIR"/mods/* "$DIR"/layouts/*.json "$DIR/settings.json" "$DIR/keys.json"; do
  is_config "$file" || continue
  link="$CONFIG_DIR/${file#"$DIR"/}"
  if [ "$file" -ef "$link" ]; then
    touch -h "$link"
  else
    if [ -d "$link" ] && [ ! -L "$link" ]; then rm -r "$link"; fi
    ln -sfn "$file" "$link"
  fi
done

echo "Herdr Desktop configuration installed"
