#!/bin/sh
set -eu

DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
CONFIG_DIR="${HERDR_APP_HOME:-${XDG_CONFIG_HOME:-$HOME/.config}/herdr-app}"

mkdir -p "$CONFIG_DIR/layouts" "$CONFIG_DIR/mods"
ln -sfn "$DIR/settings.json" "$DIR/keys.json" "$CONFIG_DIR/"
ln -sfn "$DIR"/layouts/*.json "$CONFIG_DIR/layouts/"
ln -sfn "$DIR"/mods/* "$CONFIG_DIR/mods/"

echo "Herdr Desktop configuration installed"
