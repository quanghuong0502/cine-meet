"use client";

import { useEffect } from "react";

const TEXT_INPUT =
  "input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=range]):not([type=file]):not([type=color]):not([readonly]):not([disabled]), textarea:not([readonly]):not([disabled]), select:not([disabled]), [contenteditable=true]";

/** Keep keyboard-aware UI aligned with the visible viewport as the browser resizes or pans it. */
export function KeyboardWatcher() {
  useEffect(() => {
    const root = document.documentElement;
    const viewport = window.visualViewport;
    let frame = 0;
    let restingHeight = window.innerHeight;
    let restingWidth = window.innerWidth;

    const clearKeyboard = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      delete root.dataset.keyboard;
      root.style.removeProperty("--vv-height");
      root.style.removeProperty("--vv-top");
    };

    const syncViewport = () => {
      if (!viewport || frame) return;
      const focused = document.activeElement?.matches(TEXT_INPUT);
      if (!focused || window.innerWidth !== restingWidth) {
        restingHeight = window.innerHeight;
        restingWidth = window.innerWidth;
      }
      if (!focused) {
        if (root.dataset.keyboard) clearKeyboard();
        return;
      }
      frame = requestAnimationFrame(() => {
        frame = 0;
        // Some browsers also shrink the layout viewport. Compare with its unfocused height.
        const ratio = viewport.height / Math.max(restingHeight, window.innerHeight);
        if (ratio < 0.82) {
          // The keyboard can reopen on the same field without another focusin.
          root.dataset.keyboard = "open";
        } else if (ratio >= 0.92) {
          clearKeyboard();
          return;
        }
        if (root.dataset.keyboard !== "open") return;
        root.style.setProperty("--vv-height", `${viewport.height}px`);
        root.style.setProperty("--vv-top", `${viewport.offsetTop}px`);
      });
    };
    window.addEventListener("resize", syncViewport);
    window.addEventListener("pageshow", syncViewport);
    viewport?.addEventListener("resize", syncViewport);
    viewport?.addEventListener("scroll", syncViewport);

    const onFocusIn = (event: FocusEvent) => {
      if (!(event.target instanceof Element) || !event.target.matches(TEXT_INPUT)) return;
      if (!viewport) root.dataset.keyboard = "open";
      syncViewport();
    };
    const onFocusOut = (event: FocusEvent) => {
      if (event.relatedTarget instanceof Element && event.relatedTarget.matches(TEXT_INPUT)) return;
      clearKeyboard();
    };

    document.addEventListener("focusin", onFocusIn);
    document.addEventListener("focusout", onFocusOut);
    return () => {
      clearKeyboard();
      window.removeEventListener("resize", syncViewport);
      window.removeEventListener("pageshow", syncViewport);
      viewport?.removeEventListener("resize", syncViewport);
      viewport?.removeEventListener("scroll", syncViewport);
      document.removeEventListener("focusin", onFocusIn);
      document.removeEventListener("focusout", onFocusOut);
    };
  }, []);

  return null;
}
