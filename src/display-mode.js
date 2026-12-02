// Browsers require an explicit user gesture for native fullscreen.
export function bindFullscreen(button) {
  const root = document.documentElement;
  if (!document.fullscreenEnabled || !root.requestFullscreen) {
    button.disabled = true;
    button.title = 'Fullscreen is unavailable in this window';
    button.setAttribute('aria-label', button.title);
    return;
  }

  function sync() {
    const active = Boolean(document.fullscreenElement);
    const label = active ? 'Exit fullscreen' : 'Enter fullscreen';
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-pressed', String(active));
    button.title = label;
  }

  button.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await root.requestFullscreen();
    } catch {
      button.title = 'Your browser could not switch display modes';
    }
  });
  document.addEventListener('fullscreenchange', sync);
  sync();
}
