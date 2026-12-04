#!/bin/sh
set -eu

[ "$(uname -s)" = Darwin ] || exit 0

dir=$(cd "$(dirname "$0")" && pwd)
agents="$HOME/Library/LaunchAgents"
label=local.caps-lock-input-source
mkdir -p "$agents"
install -C -m 644 "$dir/$label.plist" "$agents/"

# Bind F18 to “Select next source in Input menu”.
defaults write com.apple.symbolichotkeys AppleSymbolicHotKeys -dict-add 61 '
<dict>
    <key>enabled</key><true/>
    <key>value</key>
    <dict>
        <key>type</key><string>standard</string>
        <key>parameters</key>
        <array><integer>65535</integer><integer>79</integer><integer>8388608</integer></array>
    </dict>
</dict>'
defaults write NSGlobalDomain TISRomanSwitchState -int 0
/System/Library/PrivateFrameworks/SystemAdministration.framework/Resources/activateSettings -u

domain="gui/$(id -u)"
if launchctl print "$domain/$label" >/dev/null 2>&1; then
    launchctl bootout "$domain/$label"
fi
launchctl bootstrap "$domain" "$agents/$label.plist"
echo "Caps Lock input switching configured"
