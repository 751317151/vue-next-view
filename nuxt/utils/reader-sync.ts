/** One listener set per client app. Disk reads remain owned by each drawer. */
export function connectReaderSync(
  browser: Window, document: Document, drawers: Record<string, () => unknown>,
) {
  const syncAll = () => { for (const sync of Object.values(drawers)) sync(); };
  const onStorage = (event: StorageEvent) => {
    try { if (event.storageArea !== browser.localStorage) return; }
    catch { syncAll(); return; }
    if (event.key === null) syncAll();
    else if (Object.hasOwn(drawers, event.key)) drawers[event.key]!();
  };
  const onVisible = () => { if (document.visibilityState === 'visible') syncAll(); };
  browser.addEventListener('storage', onStorage);
  browser.addEventListener('focus', syncAll);
  browser.addEventListener('pageshow', syncAll);
  document.addEventListener('visibilitychange', onVisible);
  return {
    syncAll,
    disconnect() {
      browser.removeEventListener('storage', onStorage);
      browser.removeEventListener('focus', syncAll);
      browser.removeEventListener('pageshow', syncAll);
      document.removeEventListener('visibilitychange', onVisible);
    },
  };
}
