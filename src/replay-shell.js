import { bindFullscreen } from './display-mode.js';

const toggles = document.querySelectorAll('.replay-actions button[aria-controls]');
let openToggle = null;

function closePanel(restoreFocus = false) {
  if (!openToggle) return;
  document.getElementById(openToggle.getAttribute('aria-controls')).hidden = true;
  openToggle.setAttribute('aria-expanded', 'false');
  if (restoreFocus) openToggle.focus();
  openToggle = null;
}

for (const toggle of toggles) {
  const panel = document.getElementById(toggle.getAttribute('aria-controls'));
  const close = panel.querySelector('.panel-close');
  toggle.addEventListener('click', () => {
    const opening = panel.hidden;
    closePanel();
    if (!opening) return;
    panel.hidden = false;
    panel.scrollTop = 0;
    toggle.setAttribute('aria-expanded', 'true');
    openToggle = toggle;
    close.focus({ preventScroll: true });
  });
  close.addEventListener('click', () => closePanel(true));
}

document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && openToggle) closePanel(true);
});

bindFullscreen(document.getElementById('replay-fullscreen'));
