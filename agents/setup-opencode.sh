#!/usr/bin/env bash
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
CONFIG_DIR="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"

sh "$DIR/scripts/link-skills.sh" "$CONFIG_DIR/skills"
sh "$DIR/scripts/link-agents-md.sh" "$CONFIG_DIR/AGENTS.md"
sh "$DIR/scripts/link-subagents.sh" opencode "$CONFIG_DIR/agents"

echo "Opencode configuration installed"
