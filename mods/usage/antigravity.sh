#!/bin/sh
# 用 Antigravity 自己的 `agy usage` 查询限额，结果存到本地给 collect.sh 读。
# 它会联网，要几秒钟，所以单独运行，不跟着每分钟的刷新。
# 用法：antigravity.sh <秒>：已有结果比这个新，就不再查询。
# 从 Finder 启动的 Herdr 没有终端里的 PATH，补上 agy 常见的安装位置。
PATH="$PATH:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
command -v agy >/dev/null || exit 0
dir="$HOME/.local/state/herdr-usage"
file="$dir/antigravity.json"
mkdir -p "$dir" && cd "$dir" || exit 1
[ -f "$file" ] && [ $(($(date +%s) - $(stat -f %m "$file"))) -lt "${1:-0}" ] && exit 0

tmp="$file.$$"
trap 'rm -f "$tmp"' EXIT
agy usage --json </dev/null 2>/dev/null | jq -ce '
  def epoch: if . == null then null else sub("\\.[0-9]+"; "") | (try fromdateiso8601 catch null) end;
  { at: (now | floor),
    groups: [.command.data.groups[] | {
      name,
      id: (.buckets[0].id | sub("-[^-]*$"; "")),
      windows: [.buckets[]
        | select(.disabled != true and (.remaining_fraction | type) == "number")
        | { minutes: ({ "5h": 300, weekly: 10080 }[.window] // null),
            used: ((1 - .remaining_fraction) * 100), resets_at: (.reset_time | epoch) }
        | select(.minutes != null)] | sort_by(.minutes)
    }] } | select(.groups | length > 0)' >"$tmp" && mv -f "$tmp" "$file" || { echo "agy usage 没有返回限额" >&2; exit 1; }
