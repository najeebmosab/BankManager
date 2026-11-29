import { useCallback, useState } from 'react';

export const SIDEBAR_STORAGE_KEY = 'bm-sidebar';

// Storage is a convenience: it may be blocked or throw, and the shell works without it.
function readCollapsed(): boolean {
  try {
    return window.sessionStorage.getItem(SIDEBAR_STORAGE_KEY) === 'collapsed';
  } catch {
    return false;
  }
}

function writeCollapsed(collapsed: boolean): void {
  try {
    window.sessionStorage.setItem(SIDEBAR_STORAGE_KEY, collapsed ? 'collapsed' : 'expanded');
  } catch {
    // The choice then lasts only as long as the page.
  }
}

/** The desktop sidebar choice, remembered for the browser tab session. */
export function useSidebarCollapsed(): readonly [boolean, () => void] {
  const [collapsed, setCollapsed] = useState(readCollapsed);
  const toggle = useCallback(() => {
    writeCollapsed(!collapsed);
    setCollapsed(!collapsed);
  }, [collapsed]);
  return [collapsed, toggle];
}
