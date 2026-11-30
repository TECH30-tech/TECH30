// One extra history entry while the edit drawer is open, so Back reaches the
// drawer before it leaves the page.
const KEY = "t30Drawer";

type HistoryWindow = {
  history: Pick<History, "state" | "pushState" | "back">;
  addEventListener(type: "popstate", listener: () => void): void;
};

/** Called on Back. Return true to stay open: the entry is then pushed again. */
type OnBack = () => boolean;

export function createDrawerHistory(win: HistoryWindow) {
  let owner: OnBack | null = null;
  let leaving = false; // our own back() has not arrived yet

  const marked = () => Boolean(win.history.state?.[KEY]);
  // A fresh object each time: the Next router adds its own keys to it.
  const push = () => win.history.pushState({ [KEY]: true }, "");

  win.addEventListener("popstate", () => {
    if (leaving) {
      leaving = false;
      if (owner) push(); // reopened while the old entry was being removed
      return;
    }
    if (owner && !marked() && owner()) push();
  });

  /** Call when the drawer opens. Returns the function to call when it closes. */
  return function open(onBack: OnBack) {
    owner = onBack;
    if (!leaving && !marked()) push();

    return () => {
      if (owner !== onBack) return;
      owner = null;
      // Deferred, so React's immediate unmount and remount keeps the entry.
      queueMicrotask(() => {
        if (owner || leaving || !marked()) return; // Back already removed it
        leaving = true;
        win.history.back();
      });
    };
  };
}

let browser: ReturnType<typeof createDrawerHistory> | null = null;

export function openDrawerEntry(onBack: OnBack) {
  browser ??= createDrawerHistory(window);
  return browser(onBack);
}
