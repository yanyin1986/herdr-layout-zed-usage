// 没有界面：打开后用 Zed 打开当前 pane 所在的目录，然后关闭自己。
import { View, div } from "gpui-kit";
import { checking, closeOverlay, exec, focused, notify, props, spaces } from "herdr";

export default class OpenInZed extends View {
  init(_props, cx) {
    if (checking()) return;
    const at = focused();
    const machine = spaces().find((s) => s.id === at?.space)?.machine;
    cx.spawn(async () => {
      try {
        if (machine) throw new Error(`当前 pane 在 ${machine} 上，只能打开这台电脑的目录`);
        if (!at?.cwd) throw new Error("当前 pane 没有目录");
        const r = await exec("zed", [at.cwd]);
        if (r.code !== 0) throw new Error(r.stderr.trim() || `exit ${r.code}`);
      } catch (e) {
        notify({ title: "无法用 Zed 打开", body: String(e?.message ?? e), level: "error" });
      } finally {
        closeOverlay(props().overlay);
      }
    });
  }

  render() {
    return div();
  }
}
