// 用别的 App 打开当前 pane 所在的目录。
// props.menu：标签栏「Open in」按钮的下拉菜单；没有 props 时（快捷键）直接用上次选的 App。
import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { appHome, checking, closeOverlay, exec, focused, notify, props, setShared, shared, spaces, theme } from "herdr";

const EDITORS = [
  "dev.zed.Zed", "com.apple.dt.Xcode", "com.google.android.studio",
  "com.microsoft.VSCode", "com.microsoft.VSCodeInsiders", "com.vscodium",
  "com.todesktop.230313mzl4w4u92", // Cursor
  "com.exafunction.windsurf", "com.google.antigravity-ide", "dev.kiro.desktop", "com.trae.app",
  "com.jetbrains.intellij", "com.jetbrains.intellij.ce", "com.jetbrains.pycharm", "com.jetbrains.pycharm.ce",
  "com.jetbrains.WebStorm", "com.jetbrains.goland", "com.jetbrains.CLion", "com.jetbrains.rider",
  "com.jetbrains.PhpStorm", "com.jetbrains.rubymine", "com.jetbrains.rustrover",
  "com.sublimetext.4", "com.sublimetext.3", "com.panic.Nova", "com.barebones.bbedit", "com.macromates.TextMate",
];
const OTHERS = ["com.mitchellh.ghostty", "com.googlecode.iterm2", "dev.warp.Warp-Stable", "com.apple.Terminal", "com.apple.finder"];

// 上次扫描的结果和上次选的 App。先显示旧结果，菜单打开时不用等。
const APPS = "open-in.apps", LAST = "open-in.last";
// 图标放在 mods/ 外面：写进 mods/ 会让 mod 重新加载。
const ICONS = "open-in-icons";

async function scan() {
  const r = await exec("osascript", ["-l", "JavaScript", `${appHome()}/mods/open-in/scan.js`, `${appHome()}/${ICONS}`, ...EDITORS, ...OTHERS]);
  if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
  const apps = JSON.parse(r.stdout);
  if (JSON.stringify(apps) !== JSON.stringify(shared(APPS))) setShared(APPS, apps);
  return apps;
}

function place() {
  const at = focused();
  return { cwd: at?.cwd, machine: spaces().find((s) => s.id === at?.space)?.machine };
}

async function openIn(id, { cwd, machine }) {
  try {
    if (machine) throw new Error(`当前 pane 在 ${machine} 上，只能打开这台电脑的目录`);
    if (!cwd) throw new Error("当前 pane 没有目录");
    const r = await exec("/bin/sh", [`${appHome()}/mods/open-in/open.sh`, id, cwd]);
    if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
    setShared(LAST, id);
  } catch (e) {
    notify({ title: "无法打开当前目录", body: String(e?.message ?? e), level: "error" });
  }
}

export default class OpenIn extends View {
  init(_props, cx) {
    this.at = 0;
    this.error = null;
    if (checking()) return;
    this.place = place();
    if (!props()?.menu) {
      cx.spawn(async () => {
        try {
          const id = shared(LAST) ?? (await scan().catch(() => []))[0]?.id;
          if (id) await openIn(id, this.place);
          else notify({ title: "没有找到可用的 App", level: "error" });
        } finally {
          closeOverlay(props().overlay);
        }
      });
      return;
    }
    this.focus = cx.focus_handle();
    this.focus.focus();
    cx.spawn(async (cx) => {
      try { await scan(); } catch (e) { this.error = String(e?.message ?? e); }
      cx.notify();
    });
  }

  // 打开之后才关菜单：菜单一关，没做完的步骤（记住选择、报错）会被取消。
  pick(app) {
    if (this.picked) return;
    this.picked = true;
    openIn(app.id, this.place).finally(() => closeOverlay(props().overlay));
  }

  render() {
    if (!props()?.menu) return div();
    const t = theme();
    const apps = shared(APPS) ?? [];
    const last = shared(LAST) ?? apps[0]?.id;
    const firstOther = apps.findIndex((a) => OTHERS.includes(a.id));
    return v_flex().id("open-in-menu").when(Boolean(this.focus), (el) => el.track_focus(this.focus))
      .w_full().p(5).bg(t.popover).text_size(12.8).text_color(t.foreground)
      .on_key_down((e, cx) => {
        if (e.key === "escape") closeOverlay(props().overlay);
        else if ((e.key === "up" || e.key === "down") && apps.length) this.at = (this.at + (e.key === "down" ? 1 : apps.length - 1)) % apps.length;
        else if (e.key === "enter" && apps[this.at]) this.pick(apps[this.at]);
        else return;
        cx.stop_propagation();
        cx.notify();
      })
      .when(!apps.length, (el) => el.child(div().px(8).py(6).text_color(this.error ? t.blocked : t.dim).child(this.error ?? "正在查找已安装的 App…")))
      .children(apps.flatMap((app, i) => {
        const row = h_flex().id(`app-${app.id}`).h(31).px(8).gap(9).rounded(7).items_center().flex_none().cursor_pointer()
          .when(i === this.at, (el) => el.bg(t.selected)).hover((s) => s.bg(t.hover))
          .on_click(() => this.pick(app))
          .child(app.icon ? image(`${ICONS}/${app.id}.png`).size(18).flex_none() : svg("mods/open-in/open-in.svg").size(16).flex_none().text_color(t.muted))
          .child(div().flex_1().min_w(0).truncate().child(app.name))
          .when(app.id === last, (el) => el.child(div().flex_none().text_size(11).text_color(t.dim).child("⌘⇧E")));
        return i === firstOther && i > 0 ? [div().h(1).mx(8).my(4).flex_none().bg(t.border), row] : [row];
      }));
  }
}
