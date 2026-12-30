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

mkdir -p -- "$CONFIG_DIR"
if [ "$CONFIG_DIR" -ef "$DIR" ]; then
  echo "Herdr Desktop configuration directory is the source directory" >&2
  exit 1
fi

for directory in "$CONFIG_DIR/layouts" "$CONFIG_DIR/mods"; do
  if [ -L "$directory" ] || [ ! -d "$directory" ]; then
    rm -f -- "$directory"
    mkdir -- "$directory"
  fi
done

for link in "$CONFIG_DIR"/mods/* "$CONFIG_DIR"/layouts/*.json; do
  [ -L "$link" ] || continue
  is_config "$link" && continue
  target="$(readlink -- "$link")"
  relative="${link#"$CONFIG_DIR"/}"
  case "$target" in
    /*/"$relative") [ "${target%/*/*}" -ef "$DIR" ] && unlink -- "$link" ;;
  esac
done

for file in "$DIR"/mods/* "$DIR"/layouts/*.json "$DIR/settings.json" "$DIR/keys.json"; do
  is_config "$file" || continue
  link="$CONFIG_DIR/${file#"$DIR"/}"
  if [ -d "$link" ] && [ ! -L "$link" ]; then
    rm -r -- "$link"
  fi
  ln -sfn -- "$file" "$link"
done

echo "Herdr Desktop configuration installed"
