#!/bin/sh
# 向 Codex CLI 询问当前登录的账号，只输出 { email, plan }。不直接读存放 token 的 auth.json。
# 从 Finder 启动的 Herdr 没有终端里的 PATH，补上 codex 和 node 常见的安装位置。
PATH="$PATH:$HOME/.bun/bin:$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin"
{
  printf '%s\n' \
    '{"id":1,"method":"initialize","params":{"clientInfo":{"name":"usage-panel","version":"1.0"}}}' \
    '{"method":"initialized"}' \
    '{"id":2,"method":"account/read","params":{"refreshToken":false}}'
  sleep 4
} | codex app-server 2>/dev/null |
  jq -c 'select(.id == 2) | .result.account | select(. != null) | { email, plan: .planType }'
