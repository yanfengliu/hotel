import { MOUSE, TOUCH } from 'three';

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
  const handlers = {wheel, touchstart:touchCount, touchend:touchCount, touchcancel:touchCount, touchmove:touchMove};
  for (const [type, handle] of Object.entries(handlers)) canvas.addEventListener(type, handle, options);
  return () => {
    for (const [type, handle] of Object.entries(handlers)) canvas.removeEventListener(type, handle, options);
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
