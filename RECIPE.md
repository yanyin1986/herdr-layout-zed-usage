# main-zed-button

Herdr 自带布局 `main` 的改版（基于 0.1.21），macOS 用。多了两样东西：

- **用量**：侧栏底部显示 Claude Code 各账号和 Codex 的剩余额度。可以收起成一行；点击打开完整面板，里面有账号、套餐和重置时间。
- **Open in 按钮**：在右上角 Files、Changes 旁边，列出已安装的 IDE、终端和 Finder，选一个打开当前 pane 的目录。

## 安装

1. 把 `layouts/main-zed-button.json` 复制到 `~/.config/herdr-app/layouts/`，把 `mods/` 下的三个文件夹复制到 `~/.config/herdr-app/mods/`。同名的不要覆盖。
2. 把 `keys.json` 里的快捷键合并进 `~/.config/herdr-app/keys.json`：`⌘⇧U` 打开用量面板，`⌘⇧E` 用上次选的 App 打开。
3. 在 Claude Code 的 status line 脚本里，读完 stdin（`input=$(cat)`）之后加上：

   ```sh
   usage_save="$HOME/.config/herdr-app/mods/usage/save-claude.sh"
   [ -f "$usage_save" ] && { printf '%s' "$input" | sh "$usage_save"; } >/dev/null 2>&1 &
   ```

   每个账号（`CLAUDE_CONFIG_DIR`）的 `settings.json` 都要设好 `statusLine`。没有这一步就没有 Claude 的数据；Codex 不需要设置。
4. 检查并切换：

   ```sh
   herdr-app check ~/.config/herdr-app/mods/usage
   herdr-app check ~/.config/herdr-app/mods/open-in
   herdr-app check ~/.config/herdr-app/mods/sheet-tabs-zed
   herdr-app do layout.switch '{"name":"main-zed-button"}'
   ```

需要 `jq` 命令；Codex 的账号信息需要 `codex` 命令。

## 这些 mod 会做什么

- `usage` 每分钟运行 `collect.sh`，读取：
  - `~/.local/state/herdr-usage/`：`save-claude.sh` 存下的限额、模型名和上下文占用
  - `~/.claude.json` 等 Claude Code 配置里的邮箱、组织和套餐
  - `~/.codex/sessions` 日志里的限额
- 打开完整面板时，`codex-account.sh` 启动 `codex app-server` 查询当前账号。
- 脚本自己不联网，也不读取 token。
- `open-in` 用 `osascript` 运行 `scan.js`，查询已安装的 App，把图标存到 `~/.config/herdr-app/open-in-icons/`；选中后由 `open.sh` 运行 `open -b <App> <目录>`。

## 来源和许可

自己写的部分用 MIT（`LICENSE`）。`mods/sheet-tabs-zed` 和 `layouts/main-zed-button.json` 改自 Herdr，保留 Apache-2.0（`LICENSE-APACHE`），改了什么见 `README.md`。
