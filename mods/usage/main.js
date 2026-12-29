import { View, div, image, svg } from "gpui-kit";
import { h_flex, v_flex } from "gpui-base";
import { agents, appHome, checking, closeOverlay, exec, focused, props, run, setShared, settings, shared, theme, window } from "herdr";

const REFRESH_MS = 60_000;
// 刷新进度条走一格的间隔。每次重绘都会重绘整个窗口，所以不做逐帧动画。
const TICK_MS = 2_000;
const BAR_WIDTH = 288;
// 侧栏区块收起时的高度；低于 FOLD_BELOW 就按收起显示，拖分隔线也算。
const FOLDED_HEIGHT = 36, FOLDED_TWO_LINES = 56;
const FOLD_BELOW = 60;
// 收起时一行最多放几个；再多就排成两行。
const CHIPS_PER_LINE = 3;
// agy 要联网，查得慢一些。
const ANTIGRAVITY_SECONDS = 300;
// 不显示的来源的 id（完整面板的「设置」里选），和上次按多少行调整过高度。
const HIDDEN = "usage.hidden", FITTED = "usage.fitted";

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

function shortLabel(minutes) {
  return minutes % 1440 === 0 ? `${minutes / 1440}d` : `${Math.round(minutes / 60)}h`;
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

/**
 * 所有来源统一成一种格式。name 用在设置和提示里；同一个图标靠 mark 区分；
 * windows 是 [{ minutes, used, resets_at }]。
 */
function sources(data, codexAccount) {
  const claude = data?.claude?.length ? data.claude : [{ account: "claude" }];
  const codex = data?.codex?.length ? data.codex : [{ name: "codex", plan: codexAccount?.plan, windows: [] }];
  return [
    ...claude.map((a) => {
      const suffix = a.account.replace(/^claude-?/, "");
      const windows = [[300, a.five_hour], [10080, a.seven_day]].filter(([, w]) => w);
      return {
        id: a.account, name: suffix ? `Claude · ${suffix}` : "Claude", icon: "icons/claude.svg", mark: suffix.replace(/^account/, ""),
        title: a.profile?.email ?? suffix, plan: claudePlan(a.profile),
        at: windows.length ? Math.max(...windows.map(([, w]) => w.at)) : null,
        windows: windows.map(([minutes, w]) => ({ minutes, used: w.used_percentage, resets_at: w.resets_at })),
        empty: "还没有数据，和 Claude Code 对话一轮后出现",
      };
    }),
    ...codex.map((c) => {
      const extra = c.name === "codex" ? "" : c.name;
      return {
        id: `codex:${c.name}`, name: extra ? `Codex · ${extra}` : "Codex", icon: "icons/codex.svg", mark: extra,
        title: codexAccount?.email ?? "", plan: [capitalize(c.plan), extra].filter(Boolean).join(" · "),
        at: c.at ? Date.parse(c.at) / 1000 : null,
        windows: c.windows.map((w) => ({ minutes: w.window_minutes, used: w.used_percent, resets_at: w.resets_at })),
        empty: "最近 8 天没有使用记录",
      };
    }),
    ...(data?.antigravity?.groups ?? []).map((g) => {
      const group = g.name.replace(/ models$/i, "");
      return {
        id: `antigravity:${g.id}`, name: `Antigravity · ${group}`, icon: "icons/antigravity.svg", mark: group[0],
        title: "Antigravity", plan: group, at: data.antigravity.at, windows: g.windows, empty: "没有可显示的限额",
      };
    }),
  ];
}

const hidden = () => shared(HIDDEN) ?? [];
const visible = (list) => list.filter((s) => !hidden().includes(s.id));

export default class Usage extends View {
  init(_props, cx) {
    this.data = null;
    this.error = null;
    // 窗口看不见时暂停；重新露出来时如果已经到点，下一格就刷新。
    cx.timer.every(TICK_MS, (cx) => {
      if (window()?.visible === false) return;
      if (Date.now() - this.refreshedAt >= REFRESH_MS) this.refresh(cx);
      else {
        this.fit();
        if (props()?.compact && !this.folded()) cx.notify();
      }
    });
    this.refresh(cx);
    this.askAntigravity(ANTIGRAVITY_SECONDS, cx);
    cx.timer.every(60_000, (cx) => {
      if (window()?.visible !== false) this.askAntigravity(ANTIGRAVITY_SECONDS, cx);
    });
    // 账号只有完整面板显示，打开时问一次就够。
    this.codexAccount = null;
    if (!props()?.compact && !checking()) cx.spawn(async (cx) => {
      const r = await exec("/bin/sh", [`${appHome()}/mods/usage/codex-account.sh`]).catch(() => null);
      try { this.codexAccount = JSON.parse(r?.stdout ?? ""); } catch { return; }
      cx.notify();
    });
  }

  /** 结果比 maxAge 秒新就不查。两组都不显示时也不查。 */
  askAntigravity(maxAge, cx) {
    if (this.asking || checking()) return;
    const groups = (this.data?.antigravity?.groups ?? []).map((g) => `antigravity:${g.id}`);
    if (groups.length && groups.every((id) => hidden().includes(id))) return;
    this.asking = true;
    cx.spawn(async (cx) => {
      const r = await exec("/bin/sh", [`${appHome()}/mods/usage/antigravity.sh`, String(maxAge)]).catch((e) => ({ code: 1, stderr: String(e) }));
      this.asking = false;
      this.antigravityError = r.code === 0 ? null : r.stderr.trim() || `exit ${r.code}`;
      this.refresh(cx);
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
      this.fit();
      cx.notify();
    });
  }

  /** 显示的来源变了，就把侧栏区块调到刚好放得下；其他时候不动拖过的高度。 */
  fit() {
    if (!props()?.compact || !this.data || this.height == null) return;
    const shown = visible(sources(this.data)).filter((s) => s.windows.length);
    const rowCount = shown.reduce((n, s) => n + s.windows.length, 0);
    const key = `${shown.length}/${rowCount}`;
    if (shared(FITTED) === key) return;
    setShared(FITTED, key);
    run("layout.resize", { id: "usage", px: this.folded() ? this.foldedHeight(shown.length) : this.openHeight(rowCount) });
  }

  foldedHeight(count) {
    return count > CHIPS_PER_LINE ? FOLDED_TWO_LINES : FOLDED_HEIGHT;
  }

  /** 标题 30、进度条 6、每行 22、底边 6，再加分隔线。 */
  openHeight(rowCount) {
    return 30 + 6 + 22 * Math.max(1, rowCount) + 6 + 4;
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

  foldButton(t, shown, rowCount) {
    const folded = this.folded();
    const px = folded ? this.openHeight(rowCount) : this.foldedHeight(shown.length);
    return div().id("usage-fold").p(3).flex_none().rounded(4).cursor_pointer().hover((s) => s.bg(t.hover))
      .tooltip(folded ? "展开" : "收起")
      .on_click(() => run("layout.resize", { id: "usage", px }))
      .child(svg(`mods/workspace-chrome/chevron-${folded ? "right" : "down"}.svg`).size(12).text_color(t.dim));
  }

  tooltip(source, w, now) {
    const { reset, left } = remaining(theme(), w.used, w.resets_at, now);
    return `${source.name} ${shortLabel(w.minutes)}：剩 ${Math.round(left)}%${reset || w.resets_at == null ? "" : `，${until(w.resets_at - now)}后重置`}`;
  }

  /** 收起时每个来源一个数字，取它最紧张的限额。 */
  renderFolded(t, now, shown, rowCount, narrow) {
    const left = (w) => remaining(t, w.used, w.resets_at, now).left;
    let chips = shown.map((source) => ({ source, w: source.windows.reduce((a, b) => (left(b) < left(a) ? b : a)) }));
    if (narrow) chips = chips.sort((a, b) => left(a.w) - left(b.w)).slice(0, 1);
    const perLine = Math.max(CHIPS_PER_LINE, Math.ceil(chips.length / 2));
    const lines = [chips.slice(0, perLine), chips.slice(perLine)].filter((line) => line.length);
    const chip = ({ source, w }) => {
      const percent = left(w);
      return h_flex().id(`source-${source.id}`).gap(4).items_center().when(!narrow, (el) => el.flex_1().min_w(0))
        .tooltip(this.tooltip(source, w, now))
        .when(!narrow, (el) => el.child(image(source.icon).size(14).flex_none())
          .when(Boolean(source.mark), (el) => el.child(div().text_size(11).text_color(t.dim).child(source.mark))))
        .child(div().text_color(percent < 10 ? t.blocked : percent < 25 ? t.working : t.foreground).child(`${Math.round(percent)}%`));
    };
    return h_flex().id("usage-compact").size_full().px(narrow ? 0 : 16).items_center().text_size(12)
      .on_size_change((size, cx) => { this.width = size.width; this.height = size.height; cx.notify(); })
      .child(v_flex().id("usage-open").flex_1().h_full().min_w(0).gap(4).justify_center().overflow_hidden()
        .cursor_pointer().on_click(() => run("mod.open", { name: "usage" }))
        .when(Boolean(this.error), (el) => el.child(div().text_color(t.blocked).child("读取失败")))
        .when(!chips.length && !this.error && Boolean(this.data) && !narrow, (el) => el.child(div().text_color(t.dim).child("没有要显示的用量")))
        .children(lines.map((line) => h_flex().items_center().when(narrow, (el) => el.justify_center())
          .children(line.map(chip))
          // 第二行没排满时补空位，和第一行对齐。
          .children(narrow || lines.length < 2 ? [] : Array.from({ length: perLine - line.length }, () => div().flex_1())))))
      .when(!narrow, (el) => el.child(this.foldButton(t, shown, rowCount)));
  }

  /** 侧栏里的紧凑版（props.compact）：每个限额一行，点击打开完整面板。 */
  renderCompact(t, now) {
    const width = (this.width ?? 254 * settings().zoom) / settings().zoom;
    const narrow = width < 160;
    const shown = visible(sources(this.data)).filter((s) => s.windows.length);
    const rows = shown.flatMap((source) => source.windows.map((w) => ({ source, w })));
    if (this.folded()) return this.renderFolded(t, now, shown, rows.length, narrow);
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
        .child(this.foldButton(t, shown, rows.length))))
      .when(!narrow, (el) => el.child(div().id("next-refresh").mx(8).mb(4).w(width - 32).h(2).flex_none().rounded(1).bg(t.border)
        .child(div().h(2).rounded(1).bg(t.dim).w((width - 32) * Math.min(1, (Date.now() - this.refreshedAt) / REFRESH_MS)))))
      .when(Boolean(this.error), (el) => el.child(div().px(8).truncate().text_color(t.blocked).child("读取失败")))
      .when(!rows.length && !this.error && Boolean(this.data) && !narrow, (el) => el.child(div().px(8).text_color(t.dim).child("没有要显示的用量")))
      .children(rows.map(({ source, w }, i) => {
        const { left, color } = remaining(t, w.used, w.resets_at, now);
        const percent = div().text_color(left < 10 ? t.blocked : t.foreground).child(`${Math.round(left)}%`);
        const row = h_flex().id(`limit-${i}`).h(22).flex_none().items_center()
          .cursor_pointer().on_click(() => run("mod.open", { name: "usage" }))
          .tooltip(this.tooltip(source, w, now));
        return narrow ? row.justify_center().text_size(11).child(percent) : row.px(8).gap(8)
          .child(h_flex().w(32).flex_none().gap(4).items_center()
            .child(image(source.icon).size(14).flex_none())
            .child(div().min_w(0).truncate().text_size(11).child(source.mark)))
          .child(div().w(24).flex_none().text_color(t.dim).child(shortLabel(w.minutes)))
          .child(div().w(barWidth).flex_none().h(5).rounded(3).bg(t.border)
            .child(div().h(5).rounded(3).w(barWidth * left / 100).bg(color)))
          .child(h_flex().w(36).flex_none().justify_end().child(percent));
      }));
  }

  /** 选择要显示哪些来源，侧栏和完整面板一起生效。 */
  renderSettings(t, list) {
    return v_flex().gap(2).p(8).rounded(6).bg(t.raised)
      .child(div().px(6).pb(4).text_size(11).text_color(t.dim).child("要显示的用量"))
      .children(list.map((source) => {
        const on = !hidden().includes(source.id);
        return h_flex().id(`show-${source.id}`).h(28).px(6).gap(8).items_center().rounded(5).cursor_pointer().hover((s) => s.bg(t.hover))
          .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
          .on_click((_e, cx) => {
            setShared(HIDDEN, on ? [...hidden(), source.id] : hidden().filter((id) => id !== source.id));
            if (!on && source.id.startsWith("antigravity:")) this.askAntigravity(ANTIGRAVITY_SECONDS, cx);
            cx.notify();
          })
          .child(h_flex().size(14).flex_none().items_center().justify_center().rounded(3).border_1().border_color(on ? t.accent : t.dim)
            .when(on, (el) => el.bg(t.accent)).text_size(10).text_color(t.surface).child(on ? "✓" : ""))
          .child(image(source.icon).size(16).flex_none())
          .child(div().flex_none().child(source.name))
          .child(div().flex_1().min_w(0).truncate().text_size(11).text_color(t.dim).child(source.title === "Antigravity" ? "" : source.title));
      }));
  }

  render() {
    const t = theme();
    const now = Date.now() / 1000;
    if (props()?.compact) return this.renderCompact(t, now);
    const list = sources(this.data, this.codexAccount);
    const current = this.current(t);

    // 标题栏固定，只有下面的内容滚动。
    return v_flex().id("usage").size_full().bg(t.surface).text_size(12.5).text_color(t.foreground)
      .child(h_flex().flex_none().px(16).pt(14).pb(10).justify_between().items_center().border_b_1().border_color(t.border)
        .child(div().text_size(14).font_semibold().child("用量与余量"))
        .child(h_flex().gap(4)
          .child(this.button(t, "settings", this.choosing ? "完成" : "设置", (_e, cx) => { this.choosing = !this.choosing; cx.notify(); }))
          .child(this.button(t, "refresh", this.asking ? "刷新中…" : "刷新", (_e, cx) => { this.refresh(cx); this.askAntigravity(0, cx); cx.notify(); }))
          .child(this.button(t, "close", "✕", () => closeOverlay(props().overlay)))))
      .child(v_flex().id("usage-body").flex_1().min_h(0).p(16).gap(16).overflow_y_scrollbar()
        .when(Boolean(this.choosing), (el) => el.child(this.renderSettings(t, list)))
        .when(Boolean(this.error), (el) => el.child(div().text_color(t.blocked).child(`读取失败：${this.error}`)))
        .when(Boolean(this.antigravityError), (el) => el.child(div().text_color(t.blocked).child(`Antigravity 查询失败：${this.antigravityError}`)))
        .when(Boolean(current), (el) => el.child(current))
        .children(visible(list).map((s) => this.section(t, s.icon, s.title, s.plan, s.at == null ? "" : ago(now - s.at),
          s.windows.length
            ? s.windows.map((w) => this.bar(t, windowLabel(w.minutes), w.used, w.resets_at, now))
            : [div().text_color(t.dim).child(s.empty)]))));
  }

  button(t, id, label, act) {
    return div().id(id).px(6).py(2).rounded(4).text_color(t.muted).cursor_pointer()
      .hover((s) => s.bg(t.hover))
      .on_mouse_down("left", (_e, cx) => cx.stop_propagation())
      .on_click(act).child(label);
  }
}
