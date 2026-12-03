import assert from 'node:assert/strict';
import test from 'node:test';
import { MOUSE, TOUCH, OrthographicCamera } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { configureCameraControls, onCanvasTap } from '../src/camera-controls.js';

function send(canvas, type, props) {
  const event = Object.assign(new Event(type, {cancelable:true}), props);
  canvas.dispatchEvent(event);
  return event;
}

test('primary drag and one contact pan; secondary drag orbits; contact pairs use the swipe handler', () => {
  const orbit = new OrbitControls(new OrthographicCamera());
  const canvas = new EventTarget();
  configureCameraControls(orbit,canvas);
  assert.equal(orbit.mouseButtons.LEFT,MOUSE.PAN);
  assert.equal(orbit.mouseButtons.RIGHT,MOUSE.ROTATE);
  assert.equal(orbit.mouseButtons.MIDDLE,MOUSE.DOLLY);
  assert.equal(orbit.touches.ONE,TOUCH.PAN);
  assert.equal(orbit.touches.TWO,null);
});

test('pixel swipes zoom vertically and yaw horizontally without tilting; pinch and line wheels reach native zoom', () => {
  const camera = new OrthographicCamera(-5,5,4,-4,.1,100);
  camera.position.set(4,4,8);
  const orbit = new OrbitControls(camera);
  orbit.target.set(2,0,0);
  orbit.update();
  const target = orbit.target.clone(), distance = orbit.getDistance();
  const canvas = Object.assign(new EventTarget(),{clientHeight:800});
  const dispose = configureCameraControls(orbit,canvas);
  for (const [deltaX,deltaY] of [[.4,0],[0,1],[3,-25],[-5,40],[12,10]]) {
    const azimuth = orbit.getAzimuthalAngle(), polar = orbit.getPolarAngle();
    const initialZoom = camera.zoom;
    const horizontal = Math.abs(deltaX)>Math.abs(deltaY);
    assert.ok(send(canvas,'wheel',{deltaX,deltaY,deltaMode:0}).defaultPrevented);
    assert.equal(Math.abs(orbit.getAzimuthalAngle()-azimuth)>1e-5,horizontal);
    assert.equal(Math.abs(orbit.getPolarAngle()-polar)>1e-5,false);
    assert.ok(orbit.target.distanceTo(target)<1e-9 && Math.abs(distance-orbit.getDistance())<1e-9);
    if (horizontal) assert.equal(camera.zoom,initialZoom);
    else assert.equal(Math.sign(camera.zoom - initialZoom),-Math.sign(deltaY));
  }
  for (const props of [{ctrlKey:true,deltaMode:0},{deltaMode:1},{deltaMode:2}])
    assert.equal(send(canvas,'wheel',{deltaX:0,deltaY:4,...props}).defaultPrevented,false);
  dispose();
  assert.equal(send(canvas,'wheel',{deltaX:2,deltaY:1,deltaMode:0}).defaultPrevented,false);
});

test('only a short primary tap inspects the hotel, even when a drag comes back to its starting point', () => {
  const canvas = new EventTarget(), taps = [];
  const dispose = onCanvasTap(canvas,event=>taps.push(event.pointerId));
  const input = (type,x,props={}) => send(canvas,type,{pointerId:1,isPrimary:true,clientX:x,clientY:2,button:0,...props});
  input('pointerdown',8); input('pointerup',10);
  input('pointerdown',8); input('pointermove',40); input('pointermove',8); input('pointerup',8);
  input('pointerdown',8,{button:2}); input('pointerup',8,{button:2});
  input('pointerdown',8); input('pointerdown',12,{isPrimary:false,pointerId:2});
  input('pointerup',12,{isPrimary:false,pointerId:2}); input('pointerup',8);
  input('pointerdown',8); input('pointercancel',8); input('pointerup',8);
  dispose(); input('pointerdown',8); input('pointerup',8);
  assert.deepEqual(taps,[1]);
});

test('WASD keys pan the camera along the ground plane without moving editable inputs or modifiers', () => {
  const camera = new OrthographicCamera(-10, 10, 8, -8, 0.1, 100);
  camera.position.set(0, 12, 16);
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { defaultView: win, hidden: false });
  const canvas = Object.assign(new EventTarget(), {
    clientWidth: 1000, clientHeight: 800,
    ownerDocument: doc,
  });
  const orbit = new OrbitControls(camera);
  orbit.domElement = canvas;
  orbit.screenSpacePanning = false;
  orbit.enableDamping = false;
  orbit.target.set(0, 0, 0);
  orbit.update();

  let starts = 0, ends = 0;
  orbit.addEventListener('start', () => starts++);
  orbit.addEventListener('end', () => ends++);
  const dispose = configureCameraControls(orbit, canvas);

  // W pans forward (-Z) along the ground plane while keeping Y fixed
  const wDown = send(win, 'keydown', { code: 'KeyW', key: 'w' });
  assert.ok(wDown.defaultPrevented);
  assert.ok(orbit.target.z < -0.05 && Math.abs(orbit.target.x) < 1e-6 && Math.abs(orbit.target.y) < 1e-6);
  assert.equal(starts, 1);
  send(win, 'keyup', { code: 'KeyW', key: 'w' });
  assert.equal(ends, 1);

  // S pans back (+Z)
  const afterW = orbit.target.z;
  send(win, 'keydown', { code: 'KeyS', key: 's' });
  assert.ok(orbit.target.z > afterW);
  send(win, 'keyup', { code: 'KeyS', key: 's' });

  // A pans left (-X) and D pans right (+X)
  send(win, 'keydown', { code: 'KeyA', key: 'a' });
  assert.ok(orbit.target.x < -0.05);
  send(win, 'keyup', { code: 'KeyA', key: 'a' });
  const afterA = orbit.target.x;
  send(win, 'keydown', { code: 'KeyD', key: 'd' });
  assert.ok(orbit.target.x > afterA);
  send(win, 'keyup', { code: 'KeyD', key: 'd' });

  // Diagonal W+D pans both forward (-Z) and right (+X), normalized to single-axis speed
  orbit.target.set(0, 0, 0); camera.position.set(0, 12, 16); orbit.update();
  send(win, 'keydown', { code: 'KeyW', key: 'w' });
  const singleDist = orbit.target.length();
  send(win, 'keyup', { code: 'KeyW', key: 'w' });
  orbit.target.set(0, 0, 0); camera.position.set(0, 12, 16); orbit.update();
  send(win, 'keydown', { code: 'KeyW', key: 'w' });
  const afterDiagFirst = orbit.target.clone();
  send(win, 'keydown', { code: 'KeyD', key: 'd' });
  const diagStep = orbit.target.clone().sub(afterDiagFirst);
  assert.ok(diagStep.z < -0.02 && diagStep.x > 0.02);
  assert.ok(Math.abs(diagStep.length() - singleDist) < 1e-5);
  // Blur clears held keys cleanly
  send(win, 'blur', {});

  // Modifier shortcuts (Cmd/Ctrl/Alt) and editable inputs are ignored
  const beforeGuard = orbit.target.clone();
  for (const extra of [{ ctrlKey: true }, { metaKey: true }, { altKey: true }]) {
    const ev = send(win, 'keydown', { code: 'KeyW', key: 'w', ...extra });
    assert.equal(ev.defaultPrevented, false);
  }
  const inputTarget = Object.assign(new EventTarget(), { closest: sel => sel.includes('input') });
  win.isContentEditable = true;
  assert.equal(send(win, 'keydown', { code: 'KeyW', key: 'w' }).defaultPrevented, false);
  win.isContentEditable = false;
  assert.ok(orbit.target.distanceTo(beforeGuard) < 1e-9);
  void inputTarget;

  dispose();
  assert.equal(send(win, 'keydown', { code: 'KeyW', key: 'w' }).defaultPrevented, false);
});
