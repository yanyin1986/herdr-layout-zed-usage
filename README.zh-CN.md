# herdr-layout-zed-usage

[English](README.md) | **简体中文**

[Herdr](https://herdr.dev) 桌面版的布局，在自带的 `main` 布局上加了**用量面板**和 **Open in 菜单**。macOS 用，基于 Herdr 0.1.21。

<img src="preview.png" width="800" alt="整个布局，用的是示例项目：左下角是用量面板，右上角是 Open in 菜单">

## 用量面板

在侧栏底部显示 Claude Code 各账号、Codex 和 Antigravity 的**剩余**额度。Claude 和 Codex 每分钟刷新一次，Antigravity 每 5 分钟一次。

Antigravity 有两组限额，分开显示：**G** 是 Gemini 模型，**C** 是 Claude 和 GPT 模型。

### 收起

每个账号或限额组只显示一个数字：最紧张的那个限额。低于 25% 和低于 10% 时会变色。鼠标停在数字上，能看到是哪个限额、多久后重置。

<img src="images/collapsed.png" width="254" alt="收起的用量面板：两行显示五个来源的剩余百分比">

### 展开

点右侧的箭头展开，每个限额一行。标题旁边是当前 Claude Code session 的上下文占用，下面的细线是距离下次刷新的进度。

<img src="images/expanded.png" width="254" alt="展开的用量面板：每个限额一行，带进度条">

### 完整面板

点击用量区块，或按 `⌘⇧U`，可以看到账号、套餐和重置时间。这些图里的账号和数字都是示例。

<img src="images/panel.png" width="317" alt="完整面板：各账号的 5 小时和 7 天限额">

### 选择要显示的内容

在完整面板里点「设置」，勾选要显示的来源。侧栏会一起生效，并自动调整高度。

<img src="images/settings.png" width="317" alt="设置：Claude 各账号、Codex 和 Antigravity 的两组各有一个勾选框">

## Open in 菜单

在右上角 Files、Changes 旁边。选一个 App，打开当前 pane 所在的目录。

<img src="images/open-in.png" width="275" alt="Open in 菜单：Zed、Xcode、Android Studio、Antigravity IDE，以及终端和 Finder">

- 每次打开菜单都会查找已安装的 App。认得 Zed、Xcode、Android Studio、VS Code、Cursor、Windsurf、JetBrains 系列等，完整列表在 `mods/open-in/main.js` 开头。
- `⌘⇧E` 直接用上次选的 App 打开。
- Xcode 和 Android Studio 会往下找两层，直接打开工程；没找到就打开目录本身。
- 只支持这台电脑上的目录，不支持远程机器。

## 安装

需要 [`jq`](https://jqlang.org)。要显示 Codex 的账号，还需要 `codex` 命令。要显示 Antigravity 的用量，需要已登录的 `agy` 命令；没有 `agy` 就不显示这一项。

1. 把 `layouts/main-zed-button.json` 复制到 `~/.config/herdr-app/layouts/`，把 `mods/` 下的三个文件夹复制到 `~/.config/herdr-app/mods/`。同名的不要覆盖。
2. 把 `keys.json` 里的快捷键合并进 `~/.config/herdr-app/keys.json`。
3. 要显示 Claude 的用量，在 Claude Code 的 status line 脚本里，读完输入（`input=$(cat)`）之后加上：

   ```sh
   usage_save="$HOME/.config/herdr-app/mods/usage/save-claude.sh"
   [ -f "$usage_save" ] && { printf '%s' "$input" | sh "$usage_save"; } >/dev/null 2>&1 &
   ```

   每个账号（`CLAUDE_CONFIG_DIR`）的 `settings.json` 都要设好 `statusLine`。Codex 和 Antigravity 不需要设置。
4. 切换到这个布局：

   ```sh
   herdr-app do layout.switch '{"name":"main-zed-button"}'
   ```

也可以把这个仓库交给你的 coding agent，让它照着 [RECIPE.md](RECIPE.md)（英文）安装。

## 这些 mod 会读取和运行什么

- `usage` 读取 `save-claude.sh` 存在 `~/.local/state/herdr-usage/` 里的限额、Claude Code 配置（如 `~/.claude.json`）里的账号邮箱、组织和套餐，以及 `~/.codex/sessions` 日志里的限额。打开完整面板时，还会启动 `codex app-server` 查询当前登录的账号。
- 对于 Antigravity，`usage` 每 5 分钟运行一次 `agy usage --json`。**这一步会联网**：`agy` 用它自己的登录向 Google 查询限额。两组都隐藏后就不再查询。
- 除此之外脚本不联网，也不读取 token。
- `open-in` 用 `osascript` 查找已安装的 App，把图标存到 `~/.config/herdr-app/open-in-icons/`，用 `open` 打开目录。

## 许可

[MIT](LICENSE)。改自 [Herdr](https://github.com/herdrdev/herdr-app) 的部分除外，它们保留 [Apache License 2.0](LICENSE-APACHE)：

- `mods/sheet-tabs-zed/`，改自 Herdr 的 `sheet-tabs`。改动：加了 Open in 按钮，路径换成这个 mod 自己的名字。
- `layouts/main-zed-button.json`，改自 Herdr 的 `main`。改动：加了用量区块，标签栏换成 `sheet-tabs-zed`。

截图里的 App 名称和图标归各自所有者。本项目与 Herdr、Anthropic、OpenAI 以及这些 App 的开发者没有关联。
