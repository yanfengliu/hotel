import { MOUSE, TOUCH } from 'three';

const PAN_KEYS = {
  KeyW: 'KeyW', KeyA: 'KeyA', KeyS: 'KeyS', KeyD: 'KeyD',
  w: 'KeyW', a: 'KeyA', s: 'KeyS', d: 'KeyD',
};

function panKey(event) {
  return PAN_KEYS[event.code] ?? PAN_KEYS[event.key?.toLowerCase()] ?? null;
}

function isEditableTarget(target) {
  return Boolean(target && (target.isContentEditable || target.closest?.('input,textarea,select')));
}

export function configureCameraControls(orbit, canvas) {
  orbit.mouseButtons.LEFT = MOUSE.PAN;
  orbit.mouseButtons.RIGHT = MOUSE.ROTATE;
  orbit.touches.ONE = TOUCH.PAN;
  // OrbitControls' combined two-contact modes also tilt the camera. Read the
  // paired contacts together so a straight swipe and a pinch stay independent.
  orbit.touches.TWO = null;
  function swipe(dx, dy) {
    if (Math.abs(dx) > Math.abs(dy)) {
      if (orbit.enableRotate) orbit.rotateLeft(dx * 2 * Math.PI * orbit.rotateSpeed / Math.max(1, canvas.clientHeight));
    } else if (dy && orbit.enableZoom) {
      orbit.dollyOut(Math.exp(-dy * .003 * orbit.zoomSpeed));
    }
  }
  const options = { capture: true, passive: false };
  function wheel(event) {
    if (!orbit.enabled || event.ctrlKey || event.deltaMode !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    swipe(event.deltaX, event.deltaY);
  }
  function pair(touches) {
    if (touches.length !== 2) return null;
    const a = touches[0], b = touches[1];
    return { x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2,
      span: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) };
  }
  let previous = null;
  function touchCount(event) { previous = pair(event.touches); }
  function touchMove(event) {
    const now = pair(event.touches);
    if (now && previous && orbit.enabled) {
      event.preventDefault();
      const dx = now.x - previous.x, dy = now.y - previous.y;
      // A pinch moves the contacts apart much more than it moves their midpoint.
      if (Math.abs(now.span - previous.span) > Math.max(Math.abs(dx), Math.abs(dy))) {
        if (orbit.enableZoom && now.span && previous.span) orbit.dollyOut((now.span / previous.span) ** orbit.zoomSpeed);
      } else swipe(dx, dy);
    }
    previous = now;
  }

  // Smooth camera-relative ground panning via WASD, scaled to current zoom via OrbitControls.pan().
  const keyHost = canvas.ownerDocument?.defaultView ?? globalThis.window ?? canvas;
  const doc = canvas.ownerDocument ?? globalThis.document ?? null;
  const held = new Set();
  const basePanPxPerSec = 540;
  let rafId = null, lastTime = 0;

  function applyPan(dt) {
    if (!orbit.enabled || !orbit.enablePan || !held.size) return;
    const ix = (held.has('KeyA') ? 1 : 0) - (held.has('KeyD') ? 1 : 0);
    const iy = (held.has('KeyW') ? 1 : 0) - (held.has('KeyS') ? 1 : 0);
    const len = Math.hypot(ix, iy);
    if (!len) return;
    const step = basePanPxPerSec * (orbit.panSpeed ?? 1) * dt;
    orbit.pan((ix / len) * step, (iy / len) * step);
  }

  function tick(now) {
    rafId = null;
    if (!held.size) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastTime) / 1000));
    lastTime = now;
    if (dt > 0) applyPan(dt);
    if (held.size) rafId = globalThis.requestAnimationFrame(tick);
  }

  function stopPan() {
    if (rafId !== null && typeof globalThis.cancelAnimationFrame === 'function') {
      globalThis.cancelAnimationFrame(rafId);
    }
    rafId = null;
    if (held.size) {
      held.clear();
      orbit.dispatchEvent({ type: 'end' });
    }
  }

  function keydown(event) {
    if (!orbit.enabled || !orbit.enablePan) return;
    if (event.defaultPrevented || event.ctrlKey || event.metaKey || event.altKey || event.isComposing) return;
    if (isEditableTarget(event.target)) return;
    const code = panKey(event);
    if (!code) return;
    event.preventDefault();
    const wasIdle = held.size === 0;
    held.add(code);
    if (wasIdle) orbit.dispatchEvent({ type: 'start' });
    if (typeof globalThis.requestAnimationFrame === 'function') {
      if (wasIdle) {
        applyPan(1 / 60);
        lastTime = performance.now();
        rafId = globalThis.requestAnimationFrame(tick);
      }
    } else {
      applyPan(1 / 60);
    }
  }

  function keyup(event) {
    const code = panKey(event);
    if (!code || !held.has(code)) return;
    held.delete(code);
    if (!held.size) {
      if (rafId !== null && typeof globalThis.cancelAnimationFrame === 'function') {
        globalThis.cancelAnimationFrame(rafId);
      }
      rafId = null;
      orbit.dispatchEvent({ type: 'end' });
    }
  }

  function visibilityChange() {
    if (doc?.hidden) stopPan();
  }

  const handlers = {wheel, touchstart:touchCount, touchend:touchCount, touchcancel:touchCount, touchmove:touchMove};
  for (const [type, handle] of Object.entries(handlers)) canvas.addEventListener(type, handle, options);
  keyHost.addEventListener('keydown', keydown);
  keyHost.addEventListener('keyup', keyup);
  keyHost.addEventListener('blur', stopPan);
  doc?.addEventListener('visibilitychange', visibilityChange);

  return () => {
    stopPan();
    for (const [type, handle] of Object.entries(handlers)) canvas.removeEventListener(type, handle, options);
    keyHost.removeEventListener('keydown', keydown);
    keyHost.removeEventListener('keyup', keyup);
    keyHost.removeEventListener('blur', stopPan);
    doc?.removeEventListener('visibilitychange', visibilityChange);
  };
}

// A pan can end where it started. Once it moves past tap slop or another
// contact joins it, keep the entire gesture out of the picking path.
export function onCanvasTap(canvas, select) {
  let press;
  const cancel = () => { press = null; };
  function start(event) {
    press = event.button === 0 && event.isPrimary && !press ? event : null;
  }
  function move(event) {
    if (press?.pointerId === event.pointerId &&
        Math.hypot(event.clientX - press.clientX, event.clientY - press.clientY) > 5) cancel();
  }
  function end(event) {
    move(event);
    if (press?.pointerId === event.pointerId && event.button === 0) select(event);
    cancel();
  }
  const handlers = { pointerdown: start, pointermove: move, pointerup: end, pointercancel: cancel, lostpointercapture: cancel };
  for (const [type, handler] of Object.entries(handlers)) canvas.addEventListener(type, handler);
  return () => {
    for (const [type, handler] of Object.entries(handlers)) canvas.removeEventListener(type, handler);
  };
}
