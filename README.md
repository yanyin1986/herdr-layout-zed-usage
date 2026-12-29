# herdr-layout-zed-usage

[Herdr](https://herdr.dev) 的布局，在自带的 `main` 上加了**用量面板**和 **Zed 按钮**。基于 Herdr 0.1.21，macOS 用。

## 用量面板

在侧栏底部显示 Claude Code 各账号和 Codex 的**剩余**额度，每分钟刷新一次。

### 收起

每个账号只显示最紧张的那个限额。低于 25% 和低于 10% 时会变色，鼠标停在数字上能看到是哪个限额、多久后重置。

<img src="images/collapsed.png" width="254" alt="收起的用量面板：一行显示三个账号的剩余百分比">

### 展开

点右侧的箭头展开，每个限额一行。标题旁边是当前 Claude Code session 的上下文占用，下面的细线是距离下次刷新的进度。

<img src="images/expanded.png" width="254" alt="展开的用量面板：每个限额一行，带进度条">

### 完整面板

点击用量区块，或按 `⌘⇧U` 打开。可以看到账号、套餐和重置时间（图中是示例账号）。

<img src="images/panel.png" width="317" alt="完整面板：各账号的 5 小时和 7 天限额">

## Zed 按钮

在右上角 Files、Changes 旁边。点击或按 `⌘⇧E`，用 Zed 打开当前 pane 所在的目录。

<img src="images/zed-button.png" width="228" alt="右上角的 Files、Changes 和 Zed 按钮">

## 安装

见 [RECIPE.md](RECIPE.md)，里面也写了每个脚本会读取什么。也可以把这个仓库交给 agent，让它照着安装。
