# herdr-layout-zed-usage

**English** | [简体中文](README.zh-CN.md)

A layout for the [Herdr](https://herdr.dev) desktop app. It adds a **usage panel** and an **Open in menu** to Herdr's built-in `main` layout. Made for macOS, based on Herdr 0.1.21.

The mods' interface text is in Chinese.

<img src="preview.png" width="800" alt="The layout with sample projects: usage panel at the bottom left, Open in menu at the top right">

## Usage panel

Sits at the bottom of the sidebar and shows how much quota is **left** for each Claude Code account, Codex and Antigravity. Claude and Codex refresh every minute, Antigravity every five.

Antigravity has two quota groups, shown separately: **G** for Gemini models, **C** for Claude and GPT models.

### Collapsed

One number per account or quota group: its tightest limit. The number changes color below 25% and again below 10%. Hover over it to see which limit it is and when it resets.

<img src="images/collapsed.png" width="254" alt="Collapsed usage panel: the remaining percentage of five sources on two lines">

### Expanded

Click the arrow on the right to expand it to one row per limit. The header also shows how much context the current Claude Code session has used, and the thin line below it fills up until the next refresh.

<img src="images/expanded.png" width="254" alt="Expanded usage panel: one row with a progress bar per limit">

### Full panel

Click the usage block or press `⌘⇧U` to see accounts, plans and reset times. All accounts and numbers in these pictures are examples.

<img src="images/panel.png" width="317" alt="Full panel: 5-hour and 7-day limits for each account">

### Choose what to show

Click 设置 (Settings) in the full panel and tick the sources you want. This applies to the sidebar too, and the block resizes to fit.

<img src="images/settings.png" width="317" alt="Settings: a checkbox for each Claude account, Codex and the two Antigravity groups">

## Open in menu

Sits next to Files and Changes at the top right. Pick an app to open the current pane's folder in it.

<img src="images/open-in.png" width="275" alt="Open in menu listing Zed, Xcode, Android Studio, Antigravity IDE, terminals and Finder">

- It looks for installed apps each time it opens. It knows Zed, Xcode, Android Studio, VS Code, Cursor, Windsurf, the JetBrains IDEs and more; the full list is at the top of `mods/open-in/main.js`.
- `⌘⇧E` opens the folder in the app you picked last.
- For Xcode and Android Studio it looks up to two levels down for a project and opens that. If there is none, it opens the folder itself.
- It only works for folders on this computer, not on remote machines.

## Install

You need [`jq`](https://jqlang.org). The Codex account name also needs the `codex` command, and Antigravity usage needs its `agy` command, signed in. Without `agy`, Antigravity is left out.

1. Copy `layouts/main-zed-button.json` to `~/.config/herdr-app/layouts/`, and the three folders in `mods/` to `~/.config/herdr-app/mods/`. Don't overwrite anything with the same name.
2. Merge the shortcuts in `keys.json` into `~/.config/herdr-app/keys.json`.
3. For Claude usage, add these lines to your Claude Code status line script, right after it reads its input with `input=$(cat)`:

   ```sh
   usage_save="$HOME/.config/herdr-app/mods/usage/save-claude.sh"
   [ -f "$usage_save" ] && { printf '%s' "$input" | sh "$usage_save"; } >/dev/null 2>&1 &
   ```

   Each account (`CLAUDE_CONFIG_DIR`) needs `statusLine` set in its `settings.json`. Codex and Antigravity need no setup.
4. Switch to the layout:

   ```sh
   herdr-app do layout.switch '{"name":"main-zed-button"}'
   ```

You can also give this repository to your coding agent and ask it to follow [RECIPE.md](RECIPE.md).

## What the mods read and run

- `usage` reads the limits saved by `save-claude.sh` in `~/.local/state/herdr-usage/`, the account e-mail, organization and plan in Claude Code's config (such as `~/.claude.json`), and the limits in the session logs in `~/.codex/sessions`. The full panel also starts `codex app-server` to ask which account is signed in.
- For Antigravity, `usage` runs `agy usage --json` every five minutes. **This goes online**: `agy` asks Google for your quota with its own sign-in. It stops when both Antigravity groups are hidden.
- The scripts make no other network requests and don't read tokens.
- `open-in` uses `osascript` to find installed apps, saves their icons in `~/.config/herdr-app/open-in-icons/`, and opens folders with `open`.

## License

[MIT](LICENSE), except for the parts adapted from [Herdr](https://github.com/herdrdev/herdr-app), which stay under the [Apache License 2.0](LICENSE-APACHE):

- `mods/sheet-tabs-zed/`, from Herdr's `sheet-tabs`. Changed: the Open in button, and the mod's own name in its paths.
- `layouts/main-zed-button.json`, from Herdr's `main`. Changed: the usage block, and `sheet-tabs-zed` as the tab bar.

App names and icons in the screenshots belong to their owners. This project is not affiliated with Herdr, Anthropic, OpenAI or the makers of those apps.
