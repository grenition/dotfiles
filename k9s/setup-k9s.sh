#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_DIR="${K9S_CONFIG_DIR:-${XDG_CONFIG_HOME:-$HOME/.config}/k9s}"

mkdir -p "$CONFIG_DIR/skins"
ln -sfn "$DIR/config.yaml" "$CONFIG_DIR/config.yaml"

for skin in "$DIR"/skins/*.yaml; do
  ln -sfn "$skin" "$CONFIG_DIR/skins/$(basename "$skin")"
done

echo "k9s configuration installed"
