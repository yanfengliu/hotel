import { MOUSE, TOUCH } from 'three';

export function configureCameraControls(orbit, canvas) {
  orbit.mouseButtons.LEFT = MOUSE.PAN;
  orbit.mouseButtons.RIGHT = MOUSE.ROTATE;
  orbit.touches.ONE = TOUCH.PAN;
  orbit.touches.TWO = TOUCH.DOLLY_ROTATE;

  // Desktop trackpads report two-finger translation as pixel wheel deltas.
  // Pinch is delivered as Ctrl-wheel and goes through OrbitControls' zoom path.
  function rotate(event) {
    if (!orbit.enabled || !orbit.enableRotate || event.ctrlKey || event.deltaMode !== 0) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const radiansPerPixel = 2 * Math.PI * orbit.rotateSpeed / Math.max(1, canvas.clientHeight);
    if (event.deltaX) orbit.rotateLeft(event.deltaX * radiansPerPixel);
    if (event.deltaY) orbit.rotateUp(event.deltaY * radiansPerPixel);
  }
  const options = { capture: true, passive: false };
  canvas.addEventListener('wheel', rotate, options);
  return () => canvas.removeEventListener('wheel', rotate, options);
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
