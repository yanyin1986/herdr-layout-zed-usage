#!/bin/sh
# 输出 { claude, codex, antigravity }。只读本地文件，不联网，也不碰凭证。
claude=$(
  for f in "$HOME"/.local/state/herdr-usage/claude*.json; do
    [ -f "$f" ] || continue
    account=$(basename "$f" .json)
    # Claude Code 的账号资料（邮箱、套餐），和用量同属一个 CLAUDE_CONFIG_DIR。
    config="$HOME/.$account/.claude.json"
    [ "$account" = claude ] && config="$HOME/.claude.json"
    profile=$(jq -c '.oauthAccount | select(. != null) | { email: .emailAddress, org: .organizationName, type: .organizationType, tier: .organizationRateLimitTier }' "$config" 2>/dev/null)
    jq -c --arg account "$account" --argjson profile "${profile:-null}" '. + { account: $account, profile: $profile }' "$f"
  done | jq -cs 'sort_by(.account)'
)
[ -n "$claude" ] || claude='[]'

# Codex 每一轮都会把限额写进 session 日志。看最近改动的几个文件，每个只读末尾。
codex=$(
  find "${CODEX_HOME:-$HOME/.codex}/sessions" -name '*.jsonl' -mtime -8 -exec stat -f '%m %N' {} + 2>/dev/null |
    sort -rn | head -12 | cut -d' ' -f2- |
    while IFS= read -r f; do
      tail -c 400000 "$f" | grep '"rate_limits"' | tail -5
    done |
    jq -cRn '
      [inputs | fromjson? | select(.payload.rate_limits.primary != null)
        | { at: .timestamp, limits: .payload.rate_limits }]
      | group_by(.limits.limit_id)
      | map(max_by(.at)
        | { at, name: (.limits.limit_name // .limits.limit_id), plan: .limits.plan_type,
            windows: [.limits.primary, .limits.secondary | select(. != null)] })'
)
[ -n "$codex" ] || codex='[]'

# antigravity.sh 存下的结果。
antigravity=$(jq -c . "$HOME/.local/state/herdr-usage/antigravity.json" 2>/dev/null)
[ -n "$antigravity" ] || antigravity=null

jq -cn --argjson claude "$claude" --argjson codex "$codex" --argjson antigravity "$antigravity" \
  '{ claude: $claude, codex: $codex, antigravity: $antigravity }'
