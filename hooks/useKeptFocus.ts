import { useEffect } from "react";

/** Parts of a page that make sense to land on. */
const LANDINGS = "li, section, aside, main";

const canHoldFocus = (element: Element) =>
  element.isConnected && !element.matches(":disabled");

function focusOn(element: HTMLElement) {
  if (element.tabIndex < 0 && !element.hasAttribute("tabindex")) {
    element.tabIndex = -1;
    element.addEventListener(
      "blur",
      () => element.removeAttribute("tabindex"),
      {
        once: true,
      },
    );
  }
  element.focus({ preventScroll: true });
}

/**
 * Browsers drop the focus when its element is moved, removed or disabled, which sends keyboard and screen reader users
 * back to the top of the page. This puts it back, or on the nearest part of the page that is still there.
 */
export function useKeptFocus() {
  useEffect(() => {
    /** What had the focus last, followed by everything around it. */
    let path: HTMLElement[] = [];

    function remember({ target }: Event) {
      path = [];
      for (
        let element = target as HTMLElement | null;
        element;
        element = element.parentElement
      )
        path.push(element);
    }
    // Clicking beside a field drops the focus on purpose. Clicking on one sets it again.
    const forget = () => {
      path = [];
    };
    function restore() {
      const { activeElement, body } = document;
      // A button that was just disabled can still be listed as active for a moment.
      if (
        activeElement &&
        activeElement !== body &&
        canHoldFocus(activeElement)
      )
        return;
      const [last, ...around] = path;
      if (!last) return;
      const landing = canHoldFocus(last)
        ? last
        : around.find(
            (element) => canHoldFocus(element) && element.matches(LANDINGS),
          );
      if (landing) focusOn(landing);
    }

    const observer = new MutationObserver(restore);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributeFilter: ["disabled"],
    });
    document.addEventListener("focusin", remember);
    document.addEventListener("pointerdown", forget);
    return () => {
      observer.disconnect();
      document.removeEventListener("focusin", remember);
      document.removeEventListener("pointerdown", forget);
    };
  }, []);
}
