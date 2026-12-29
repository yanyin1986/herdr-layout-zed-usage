#!/bin/sh
# open.sh <bundle id> <目录>：用这个 App 打开目录。
# Xcode 和 Android Studio 要打开工程，所以先在目录里往下找两层，取最浅的。
id=$1 dir=$2 target=$2

shallowest() { awk -F/ '{ print NF, $0 }' | sort -n | head -1 | cut -d' ' -f2-; }
search() {
  find "$dir" -maxdepth 2 \( -name '.?*' -o -name node_modules -o -name Pods -o -name build \) -prune -o "$@" 2>/dev/null
}

case $id in
  com.apple.dt.Xcode)
    # workspace 优先；.xcodeproj 里面自带的那个不算。
    found=$(search -name '*.xcodeproj' -prune -o -name '*.xcworkspace' -prune -print | shallowest)
    [ -n "$found" ] || found=$(search -name '*.xcodeproj' -prune -print | shallowest) ;;
  com.google.android.studio)
    found=$(search \( -name settings.gradle -o -name settings.gradle.kts \) -print | shallowest)
    [ -z "$found" ] || found=$(dirname "$found") ;;
esac
[ -z "$found" ] || target=$found
[ -z "$OPEN_IN_DRY_RUN" ] || { echo "$target"; exit; }
exec open -b "$id" "$target"
