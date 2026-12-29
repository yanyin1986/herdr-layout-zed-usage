# main-zed-button

Herdr's built-in `main` layout (from 0.1.21) with two additions, for macOS. The mods' interface text is in Chinese; translate the strings if the person prefers another language.

- **Usage panel** at the bottom of the sidebar: the quota left for each Claude Code account and for Codex.
- **Open in menu** at the top right, next to Files and Changes: opens the focused pane's folder in an installed editor, a terminal or Finder.

## Install these files

1. Copy `layouts/main-zed-button.json` to `~/.config/herdr-app/layouts/`, and the folders `mods/usage`, `mods/open-in` and `mods/sheet-tabs-zed` to `~/.config/herdr-app/mods/`. Never overwrite: if a name is taken, rename the new one and every reference to it. The names also appear in the mods' own paths.
2. Merge `keys.json` into `~/.config/herdr-app/keys.json`: `cmd-shift-u` opens the full usage panel, and `cmd-shift-e` opens the folder in the app picked last. Ask before replacing a key that is already used.
3. For Claude usage, ask the person before changing their Claude Code status line script, then add this right after it reads its input with `input=$(cat)`:

   ```sh
   usage_save="$HOME/.config/herdr-app/mods/usage/save-claude.sh"
   [ -f "$usage_save" ] && { printf '%s' "$input" | sh "$usage_save"; } >/dev/null 2>&1 &
   ```

   Each account (`CLAUDE_CONFIG_DIR`) needs `statusLine` set in its `settings.json`. Without this step there is no Claude data. It appears after the next exchange with Claude Code. Codex needs no setup.
4. Check the mods, then switch:

   ```sh
   herdr-app check ~/.config/herdr-app/mods/usage
   herdr-app check ~/.config/herdr-app/mods/open-in
   herdr-app check ~/.config/herdr-app/mods/sheet-tabs-zed
   herdr-app do layout.switch '{"name":"main-zed-button"}'
   ```

Needs `jq`. The Codex account name also needs the `codex` command.

## What it runs and reads

Tell the person this before installing.

- `usage` runs `collect.sh` every minute. It reads:
  - `~/.local/state/herdr-usage/`: limits, model name and context use, saved there by `save-claude.sh`
  - Claude Code's config, such as `~/.claude.json`: account e-mail, organization and plan
  - `~/.codex/sessions`: the limits in the latest session logs
- The full panel also runs `codex-account.sh`, which starts `codex app-server` and asks it which account is signed in.
- `open-in` runs `scan.js` with `osascript` to find installed apps, and saves their icons in `~/.config/herdr-app/open-in-icons/`. `open.sh` then runs `open -b <app> <folder>`.
- The scripts make no network requests themselves and don't read tokens.

## Build it from scratch

If the files don't work on this Herdr version, clone `main` and `sheet-tabs` and add:

1. **Usage block**, id `usage`, below the agents list in the sidebar, 156 px high, at least 30.
   - Expanded: one row per limit, with the program's icon, the window (`5h`, `7d`), a bar and the percentage left. A thin line shows the time to the next refresh.
   - Collapsed: a single line with each account's tightest limit. The arrow runs `layout.resize` on the block, and a height below 60 px counts as collapsed, so Herdr remembers the state.
   - A bar or number changes color below 25% and again below 10%. After a limit's reset time it counts as full.
   - A click anywhere but the arrow opens the full panel, with accounts, plans and reset times.
2. **Open in button** in the tab bar, which opens a popup below it.
   - Find apps by bundle identifier with `NSWorkspace`, so their location doesn't matter. Show the last result at once and scan again each time the menu opens.
   - Remember the last app picked. The shortcut opens the folder in it without showing the menu.
   - For Xcode, open the nearest `.xcworkspace` or `.xcodeproj` within two levels; for Android Studio, the nearest folder with `settings.gradle` or `settings.gradle.kts`. Otherwise open the folder.
   - On a remote pane, show a notice instead.

## License

MIT (`LICENSE`), except `mods/sheet-tabs-zed` and `layouts/main-zed-button.json`, which are adapted from Herdr and stay under Apache-2.0 (`LICENSE-APACHE`). `README.md` lists the changes.
