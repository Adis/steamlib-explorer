// Single-key keyboard shortcuts. They never fire while typing in a field or
// with Ctrl, Alt or Cmd held, so they can't get in the way of the browser's
// own keys or of text entry. Help lists them (#help/keyboard).

import { useEffect, useRef } from "react";

/** Whether a key press belongs to a text field rather than to the page. */
function isTyping(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/**
 * Calls handler when one of keys (KeyboardEvent.key values such as "/",
 * "1" or "]") is pressed on the page.
 */
export function useShortcut(keys: string[], handler: (key: string) => void, enabled = true) {
  const latest = useRef(handler);
  latest.current = handler;
  const keyList = keys.join("\u0000");
  useEffect(() => {
    if (!enabled) return;
    const wanted = keyList.split("\u0000");
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing || e.defaultPrevented) return;
      if (!wanted.includes(e.key) || isTyping(e.target)) return;
      e.preventDefault();
      latest.current(e.key);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keyList, enabled]);
}

/** The explorer's name search box, when it's on the page. */
export function focusSearch() {
  const box = document.querySelector<HTMLInputElement>('input[aria-label="Search by name"]');
  if (!box) return false;
  box.focus();
  box.select();
  return true;
}
