import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, appHome, checking, closeOverlay, exec, focused, props, run, settings, theme, window } from "herdr";

const REFRESH_MS = 60_000;
// 刷新进度条走一格的间隔。每次重绘都会重绘整个窗口，所以不做逐帧动画。
const TICK_MS = 2_000;
const BAR_WIDTH = 288;
// 侧栏区块收起时的高度；低于 FOLD_BELOW 就按收起显示，拖分隔线也算。
const FOLDED_HEIGHT = 36;
const FOLD_BELOW = 60;

/** 剩余时间：「2天3小时」「4小时12分」「8分」。 */
function until(seconds) {
  const m = Math.max(0, Math.ceil(seconds / 60));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60);
  if (d) return `${d}天${h}小时`;
  if (h) return `${h}小时${m % 60}分`;
  return `${m}分`;
}

function ago(seconds) {
  return seconds < 60 ? "刚刚" : `${until(seconds)}前`;
}

function windowLabel(minutes) {
  return minutes % 1440 === 0 ? `${minutes / 1440} 天` : `${Math.round(minutes / 60)} 小时`;
}

/** 过了重置时间，旧数值就不再成立；新数值要等 agent 下一次请求。 */
function remaining(t, used, resetsAt, now) {
  const reset = resetsAt != null && resetsAt <= now;
  const left = reset ? 100 : Math.max(0, Math.min(100, 100 - used));
  return { reset, left, color: left < 10 ? t.blocked : left < 25 ? t.working : t.accent };
}

const capitalize = (s) => (s ? s[0].toUpperCase() + s.slice(1) : "");

/** 「Max 5x」「Team · 组织名」。个人账号的组织名只是邮箱的重复，不显示。 */
function claudePlan(profile) {
  if (!profile) return "";
  const times = /_(\d+x)$/.exec(profile.tier ?? "")?.[1];
  const plan = [capitalize((profile.type ?? "").replace(/^claude_/, "")), times].filter(Boolean).join(" ");
  const org = profile.org && !profile.org.includes(profile.email) ? profile.org : "";
  return [plan, org].filter(Boolean).join(" · ");
}

export default class Usage extends View {
  init(_props, cx) {
    this.data = null;
    this.error = null;
    // 窗口看不见时暂停；重新露出来时如果已经到点，下一格就刷新。
    cx.timer.every(TICK_MS, (cx) => {
      if (window()?.visible === false) return;
      if (Date.now() - this.refreshedAt >= REFRESH_MS) this.refresh(cx);
      else if (props()?.compact && !this.folded()) cx.notify();
    });
    this.refresh(cx);
    // 账号只有完整面板显示，打开时问一次就够。
    this.codexAccount = null;
    if (!props()?.compact && !checking()) cx.spawn(async (cx) => {
      const r = await exec("/bin/sh", [`${appHome()}/mods/usage/codex-account.sh`]).catch(() => null);
      try { this.codexAccount = JSON.parse(r?.stdout ?? ""); } catch { return; }
      cx.notify();
    });
  }

  refresh(cx) {
    if (this.loading) return;
    this.loading = true;
    this.refreshedAt = Date.now();
    cx.spawn(async (cx) => {
      try {
        const r = await exec("/bin/sh", [`${appHome()}/mods/usage/collect.sh`]);
        if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
        this.data = JSON.parse(r.stdout);
        this.error = null;
      } catch (e) {
        this.error = String(e?.message ?? e);
      }
      this.loading = false;
      cx.notify();
    });
  }

  bar(t, label, used, resetsAt, now) {
    const { reset, left, color } = remaining(t, used, resetsAt, now);
    return v_flex().gap(4)
      .child(h_flex().justify_between()
        .child(div().text_color(t.muted).child(label))
        .child(div().text_color(left < 10 ? t.blocked : t.foreground)
          .child(reset ? "已重置" : `已用 ${Math.round(used)}% · 剩 ${Math.round(left)}%`)))
      .child(div().w(BAR_WIDTH).h(6).rounded(3).bg(t.border)
        .child(div().h(6).rounded(3).w(BAR_WIDTH * left / 100).bg(color)))
      .when(!reset && resetsAt != null, (el) =>
        el.child(div().text_size(11).text_color(t.dim).child(`${until(resetsAt - now)}后重置`)));
  }

  section(t, icon, title, plan, note, rows) {
    return v_flex().gap(8)
      .child(h_flex().justify_between().items_center()
        .child(h_flex().flex_1().min_w(0).gap(8).items_center()
          .child(image(icon).size(20).flex_none())
          .child(v_flex().flex_1().min_w(0)
            .when(Boolean(title), (el) => el.child(div().truncate().font_semibold().child(title)))
            .when(Boolean(plan), (el) => el.child(div().truncate().text_size(11).text_color(t.dim).child(plan)))))
        .child(div().flex_none().text_size(11).text_color(t.dim).child(note)))
      .children(rows);
  }

  /** 这个终端里 Claude Code session 的模型和上下文占用。 */
  session(address) {
    return (this.data?.claude ?? []).map((a) => a.sessions?.[address]).filter(Boolean)
      .sort((a, b) => b.at - a.at)[0];
  }

  current(t) {
    const address = focused()?.terminal;
    const agent = agents().find((a) => a.address === address);
    if (!agent) return null;
    const session = this.session(address);
    const context = session?.context == null ? "" : ` · 上下文 ${Math.round(session.context)}%`;
    return h_flex().justify_between().items_center().px(8).py(6).rounded(6).bg(t.raised)
      .child(!agent.program.icon ? div().child(agent.program.name)
        : agent.program.tint ? svg(agent.program.icon).size(16).text_color(t.foreground) : image(agent.program.icon).size(16))
      .child(div().text_color(t.muted).child(`${session?.model ?? ""}${context}`));
  }

  /** 高度由布局保存，所以收起状态不用另存。 */
  folded() {
    return this.height != null && this.height < FOLD_BELOW;
  }

  foldButton(t, rowCount) {
    const folded = this.folded();
    // 展开后的高度：标题 30、进度条 6、每行 22、底边 6，再加分隔线。
    const px = folded ? 30 + 6 + 22 * rowCount + 6 + 4 : FOLDED_HEIGHT;
    return div().id("usage-fold").p(3).flex_none().rounded(4).cursor_pointer().hover((s) => s.bg(t.hover))
      .tooltip(folded ? "展开" : "收起")
      .on_click(() => run("layout.resize", { id: "usage", px }))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(12).text_color(t.dim));
  }

  /** 收起时只有一行：每个账号一个数字，取它最紧张的限额。 */
  renderFolded(t, now, rows, narrow) {
    const tightest = new Map();
    for (const [who, label, used, resetsAt] of rows) {
      const { left } = remaining(t, used, resetsAt, now);
      const best = tightest.get(who.name);
      if (!best || left < best.left) tightest.set(who.name, { who, label, left, resetsAt });
    }
    let shown = [...tightest.values()];
    if (narrow) shown = shown.sort((a, b) => a.left - b.left).slice(0, 1);
    return h_flex().id("usage-compact").size_full().px(narrow ? 0 : 16).items_center().text_size(12)
      .on_size_change((size, cx) => { this.width = size.width; this.height = size.height; cx.notify(); })
      .child(h_flex().id("usage-open").flex_1().h_full().min_w(0).gap(14).items_center().overflow_hidden()
        .cursor_pointer().on_click(() => run("mod.open", { name: "usage" }))
        .when(narrow, (el) => el.justify_center())
        .when(Boolean(this.error), (el) => el.child(div().text_color(t.blocked).child("读取失败")))
        .children(shown.map(({ who, label, left, resetsAt }, i) => h_flex().id(`account-${i}`).flex_none().gap(4).items_center()
          .tooltip(`${who.name} ${label}：剩 ${Math.round(left)}%${resetsAt == null || resetsAt <= now ? "" : `，${until(resetsAt - now)}后重置`}`)
          .when(!narrow, (el) => el.child(image(who.icon).size(14).flex_none())
            .when(Boolean(who.mark), (el) => el.child(div().text_size(11).text_color(t.dim).child(who.mark))))
          .child(div().text_color(left < 10 ? t.blocked : left < 25 ? t.working : t.foreground).child(`${Math.round(left)}%`)))))
      .when(!narrow, (el) => el.child(this.foldButton(t, rows.length)));
  }

  /** 侧栏里的紧凑版（props.compact）：每个限额一行，点击打开完整面板。 */
  renderCompact(t, now) {
    const width = (this.width ?? 254 * settings().zoom) / settings().zoom;
    const narrow = width < 160;
    const rows = [
      ...(this.data?.claude ?? []).flatMap((a) => {
        // 同一个图标靠后面的小字区分账号：claude-account2 显示「2」。
        const suffix = a.account.replace(/^claude-?/, "");
        const who = { name: suffix ? `Claude · ${suffix}` : "Claude", icon: "icons/claude.svg", mark: suffix.replace(/^account/, "") };
        return [["5h", a.five_hour], ["7d", a.seven_day]].filter(([, w]) => w)
          .map(([label, w]) => [who, label, w.used_percentage, w.resets_at]);
      }),
      ...(this.data?.codex ?? []).flatMap((c) => c.windows.map((w) =>
        [{ name: c.name === "codex" ? "Codex" : `Codex · ${c.name}`, icon: "icons/codex.svg", mark: c.name === "codex" ? "" : c.name }, w.window_minutes % 1440 ? `${Math.round(w.window_minutes / 60)}h` : `${w.window_minutes / 1440}d`, w.used_percent, w.resets_at])),
    ];
    if (this.folded()) return this.renderFolded(t, now, rows, narrow);
    const session = this.session(focused()?.terminal);
    const barWidth = Math.max(20, width - 32 - 32 - 24 - 36 - 24);
    return v_flex().id("usage-compact").size_full().min_h(0).px(narrow ? 0 : 8).pb(6).text_size(12).text_color(t.muted)
      .overflow_y_scrollbar()
      .on_size_change((size, cx) => { this.width = size.width; this.height = size.height; cx.notify(); })
      .when(!narrow, (el) => el.child(h_flex().h(30).flex_none().px(8).gap(6).items_center()
        .text_size(11.5).font_medium().text_color(t.dim)
        .child(h_flex().id("usage-open").flex_1().h_full().items_center().justify_between()
          .cursor_pointer().on_click(() => run("mod.open", { name: "usage" }))
          .child("用量（剩余）")
          .when(session?.context != null, (el) => el.child(div().child(`上下文 ${Math.round(session.context)}%`))))
        .child(this.foldButton(t, rows.length))))
      .when(!narrow, (el) => el.child(div().id("next-refresh").mx(8).mb(4).w(width - 32).h(2).flex_none().rounded(1).bg(t.border)
        .child(div().h(2).rounded(1).bg(t.dim).w((width - 32) * Math.min(1, (Date.now() - this.refreshedAt) / REFRESH_MS)))))
      .when(Boolean(this.error), (el) => el.child(div().px(8).truncate().text_color(t.blocked).child("读取失败")))
      .children(rows.map(([who, label, used, resetsAt], i) => {
        const { reset, left, color } = remaining(t, used, resetsAt, now);
        const percent = div().text_color(left < 10 ? t.blocked : t.foreground).child(`${Math.round(left)}%`);
        const row = h_flex().id(`limit-${i}`).h(22).flex_none().items_center()
          .cursor_pointer().on_click(() => run("mod.open", { name: "usage" }))
          .tooltip(`${who.name} ${label}：剩 ${Math.round(left)}%${reset || resetsAt == null ? "" : `，${until(resetsAt - now)}后重置`}`);
        return narrow ? row.justify_center().text_size(11).child(percent) : row.px(8).gap(8)
          .child(h_flex().w(32).flex_none().gap(4).items_center()
            .child(image(who.icon).size(14).flex_none())
            .child(div().min_w(0).truncate().text_size(11).child(who.mark)))
          .child(div().w(24).flex_none().text_color(t.dim).child(label))
          .child(div().w(barWidth).flex_none().h(5).rounded(3).bg(t.border)
            .child(div().h(5).rounded(3).w(barWidth * left / 100).bg(color)))
          .child(h_flex().w(36).flex_none().justify_end().child(percent));
      }));
  }

  render() {
    const t = theme();
    const now = Date.now() / 1000;
    if (props()?.compact) return this.renderCompact(t, now);
    const claude = this.data?.claude?.length ? this.data.claude : [{ account: "claude" }];
    const codex = this.data?.codex ?? [];
    const current = this.current(t);
    const empty = (text) => div().text_color(t.dim).child(text);

    return v_flex().id("usage").size_full().p(16).gap(16).bg(t.surface).text_size(12.5).text_color(t.foreground)
      .overflow_y_scrollbar()
      .child(h_flex().justify_between().items_center()
        .child(div().text_size(14).font_semibold().child("用量与余量"))
        .child(h_flex().gap(4)
          .child(this.button(t, "refresh", "刷新", (_e, cx) => this.refresh(cx)))
          .child(this.button(t, "close", "✕", () => closeOverlay(props().overlay)))))
      .when(Boolean(this.error), (el) => el.child(div().text_color(t.blocked).child(`读取失败：${this.error}`)))
      .when(Boolean(current), (el) => el.child(current))
      .children(claude.map((account) => {
        const windows = [["5 小时", account.five_hour], ["7 天", account.seven_day]].filter(([, w]) => w);
        const suffix = account.account.replace(/^claude-?/, "");
        return this.section(t, "icons/claude.svg", account.profile?.email ?? suffix, claudePlan(account.profile),
          windows.length ? ago(now - Math.max(...windows.map(([, w]) => w.at))) : "",
          windows.length
            ? windows.map(([label, w]) => this.bar(t, label, w.used_percentage, w.resets_at, now))
            : [empty("还没有数据，和 Claude Code 对话一轮后出现")]);
      }))
      .children(codex.length
        ? codex.map((c) => this.section(t, "icons/codex.svg", this.codexAccount?.email ?? "",
          [capitalize(c.plan), c.name === "codex" ? "" : c.name].filter(Boolean).join(" · "),
          ago(now - Date.parse(c.at) / 1000),
          c.windows.map((w) => this.bar(t, windowLabel(w.window_minutes), w.used_percent, w.resets_at, now))))
        : [this.section(t, "icons/codex.svg", this.codexAccount?.email ?? "", capitalize(this.codexAccount?.plan), "", [empty("最近 8 天没有使用记录")])]);
  }

  button(t, id, label, act) {
    return div().id(id).px(6).py(2).rounded(4).text_color(t.muted).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(act).child(label);
  }
}
