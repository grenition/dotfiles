#!/bin/sh
set -eu

DIR="$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/hunk"
BIN_DIR="$HOME/.local/bin"

mkdir -p "$CONFIG_DIR/extensions" "$BIN_DIR"
ln -sfn "$DIR/config.toml" "$CONFIG_DIR/config.toml"
ln -sfn "$DIR/extensions/navigation.ts" "$CONFIG_DIR/extensions/navigation.ts"
ln -sfn "$DIR/review.sh" "$BIN_DIR/hunk-review"

echo "Hunk configuration installed"
