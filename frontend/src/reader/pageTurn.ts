// 翻页交互：方向键 / PageUp / PageDown / 空格、滚轮。正文点击不翻页。
import { useEffect, useRef, type RefObject } from "react";

/** 双页需要的最小正文宽度，窄于此自动按单页显示 */
export const MIN_DOUBLE_WIDTH = 760;

export function usePageTurn(
  ref: RefObject<HTMLElement | null>,
  turn: (dir: -1 | 1) => void,
  opts: { wheel?: boolean } = {},
) {
  const turnRef = useRef(turn);
  const optsRef = useRef(opts);
  useEffect(() => {
    turnRef.current = turn;
    optsRef.current = opts;
  });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let lastWheel = 0;

    const onWheel = (e: WheelEvent) => {
      if (!optsRef.current.wheel || Math.abs(e.deltaY) < 8) return;
      // 内容可滚动（放大后）时先滚动，到边缘才翻页
      const sc = e.currentTarget as HTMLElement;
      // 只在明显超出（如放大后）时才算可滚动，忽略整页适配的舍入误差
      const canScroll = sc.scrollHeight > sc.clientHeight + 24;
      if (canScroll) {
        const atBottom = sc.scrollTop + sc.clientHeight >= sc.scrollHeight - 2;
        const atTop = sc.scrollTop <= 1;
        if ((e.deltaY > 0 && !atBottom) || (e.deltaY < 0 && !atTop)) return;
      }
      e.preventDefault();
      const now = Date.now();
      if (now - lastWheel < 350) return;
      lastWheel = now;
      turnRef.current(e.deltaY > 0 ? 1 : -1);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("wheel", onWheel);
    };
  }, [ref]);

  // 键盘翻页（输入框内不处理）
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest?.("input, textarea, select, [contenteditable]")) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key === "ArrowRight" || e.key === "PageDown" || (e.key === " " && !e.shiftKey)) {
        e.preventDefault();
        turnRef.current(1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp" || (e.key === " " && e.shiftKey)) {
        e.preventDefault();
        turnRef.current(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
}
