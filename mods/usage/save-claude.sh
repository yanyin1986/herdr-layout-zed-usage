#!/bin/sh
# 由 ~/.claude/statusline-command.sh 调用：stdin 是 Claude Code 给 status line 的 JSON。
# 只保存限额百分比、重置时间、模型名和上下文占用，不保存对话内容或凭证。
dir="$HOME/.local/state/herdr-usage"
# 每个账号（CLAUDE_CONFIG_DIR）一个文件，用量互不混合：claude.json、claude-account2.json……
name=$(basename "${CLAUDE_CONFIG_DIR:-.claude}")
file="$dir/${name#.}.json"
mkdir -p "$dir" || exit 0
tmp="$file.$$"
old=$(cat "$file" 2>/dev/null)
[ -n "$old" ] || old='{}'

# 空闲的 session 会反复送来旧数值，所以同一个窗口只取较大的用量，窗口重置后才换新。
jq -c --argjson old "$old" --arg term "${HC_TERMINAL_ID:-}" '
  def pick($o; $n):
    if $n == null or $n.resets_at == null then $o
    elif $o == null or $n.resets_at > $o.resets_at
      or ($n.resets_at == $o.resets_at and $n.used_percentage > $o.used_percentage)
    then { used_percentage: $n.used_percentage, resets_at: $n.resets_at, at: now }
    else $o end;
  . as $in
  | {
      five_hour: pick($old.five_hour; $in.rate_limits.five_hour),
      seven_day: pick($old.seven_day; $in.rate_limits.seven_day),
      sessions: (
        (($old.sessions // {}) | with_entries(select(.value.at > now - 172800)))
        + (if $term == "" then {} else
            { ($term): { model: $in.model.display_name, context: $in.context_window.used_percentage, at: now } }
          end)
      )
    }' >"$tmp" 2>/dev/null && [ -s "$tmp" ] && mv -f "$tmp" "$file"
rm -f "$tmp"
