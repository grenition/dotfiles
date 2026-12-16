#!/bin/sh
set -eu

DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/herdr"

mkdir -p "$CONFIG_DIR/scripts"
cd "$DIR"
for file in config.toml scripts/*.sh; do
  target="$CONFIG_DIR/$file"
  if [ -f "$target" ] && [ ! -L "$target" ]; then
    backup=$(mktemp "$target.bak.XXXXXX")
    mv "$target" "$backup"
    echo "Saved $target to $backup"
  fi
  ln -sfn "$DIR/$file" "$target"
done

echo "Herdr configuration installed"
