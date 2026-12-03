import * as T from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { dishModels } from './dining-menu.js';
import { actorPose, loadModels, poseModel, releaseModel } from './assets.js';
import { configureCameraControls } from './camera-controls.js';
import { makeStage, showSample } from './motion-study-stage.js';
import { collectMotionSamples } from './motion-study-samples.js';
import { clock } from './lounge-replay.js';

const byId = name => document.getElementById(name);
const captions = document.querySelectorAll('.motion-captions section');

function makeFloorMap(renderer) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 256;
  const ink = tile.getContext('2d');
  ink.fillStyle = '#fffef8';
  ink.fillRect(0, 0, 256, 256);
  ink.fillStyle = '#e8e4d8';
  ink.fillRect(0, 0, 256, 1);
  ink.fillRect(0, 0, 1, 256);
  const texture = new T.CanvasTexture(tile);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(150, 150);
  texture.colorSpace = T.SRGBColorSpace;
  texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return texture;
}

async function openStudy() {
  const samples = collectMotionSamples();
  const ids = Object.values(samples).flat().flatMap(({ person, props }) => [person.model, ...props.map(p => p.id)]);
  await loadModels([...ids,...dishModels]);
  const canvas = byId('motion-world');
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.setScissorTest(true);
  const floorMap = makeFloorMap(renderer);
  const stages = [makeStage(floorMap), makeStage(floorMap)];
  const camera = new T.OrthographicCamera(-2, 2, 2, -2, .05, 100);
  const panelCamera = camera.clone();
  const controls = new OrbitControls(camera, canvas);
  controls.minZoom = .55;
  controls.maxZoom = 4;
  controls.minPolarAngle = .25;
  controls.maxPolarAngle = Math.PI * .495;
  controls.rotateSpeed = .55;
  controls.maxTargetRadius = 3.6;
  controls.listenToKeyEvents(canvas);
  const unbind = configureCameraControls(controls, canvas);
  const play = byId('motion-play'), scrub = byId('motion-scrub');
  const duration = Number(scrub.max);
  let position = 0, playing = false, dirty = true, width = 1, height = 1, last = null;

  function resetView() {
    controls.target.set(0, .92, .18);
    const station = byId('motion-station').value;
    if (station === 'trays') camera.position.set(2.30, 1.99, 3.05);
    else if (station === 'bar') camera.position.set(1.11, 2.81, 3.61);
    else if (station === 'guests') camera.position.set(-3.00, 3.65, .53);
    else camera.position.set(-3.24, 2.81, 1.78);
    camera.zoom = 1;
    camera.updateProjectionMatrix();
    controls.update();
    dirty = true;
  }
  function choose(key) {
    samples[key].forEach((sample, i) => {
      showSample(stages[i], sample);
      captions[i].querySelector('.motion-source').textContent = sample.person.name + ' · ' + clock(sample.minute);
      captions[i].querySelector('h2').textContent = sample.title;
    });
    resetView();
  }
  function setPlaying(value) {
    playing = value;
    last = null;
    play.textContent = value ? 'Pause' : 'Play';
    play.setAttribute('aria-pressed', String(value));
  }
  function render() {
    panelCamera.position.copy(camera.position);
    panelCamera.quaternion.copy(camera.quaternion);
    panelCamera.zoom = camera.zoom;
    stages.forEach(({ scene, actor, person }, i) => {
      const left = i === 0 ? 0 : Math.floor(width / 2);
      const w = i === 0 ? Math.floor(width / 2) : width - left;
      const aspect = w / height;
      panelCamera.left = -camera.top * aspect;
      panelCamera.right = camera.top * aspect;
      panelCamera.top = camera.top;
      panelCamera.bottom = camera.bottom;
      panelCamera.updateProjectionMatrix();
      poseModel(actor, actorPose(person), position, person);
      renderer.setViewport(left, 0, w, height);
      renderer.setScissor(left, 0, w, height);
      renderer.render(scene, panelCamera);
    });
    const elapsed = position.toFixed(1) + ' s';
    byId('motion-clock').textContent = elapsed;
    scrub.value = String(position);
    scrub.setAttribute('aria-valuetext', elapsed);
    dirty = false;
  }
  function resize() {
    width = Math.max(2, canvas.clientWidth);
    height = Math.max(1, canvas.clientHeight);
    // OrbitControls measures drags across the canvas; each pane crops that full camera horizontally.
    const aspect = width / height;
    const span = Math.max(1.50, 1.98 / aspect);
    camera.left = -span * aspect;
    camera.right = span * aspect;
    camera.top = span;
    camera.bottom = -span;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
    dirty = true;
  }
  play.addEventListener('click', () => {
    if (position >= duration) position = 0;
    setPlaying(!playing);
  });
  scrub.addEventListener('input', () => {
    position = Number(scrub.value);
    setPlaying(false);
    render();
  });
  byId('motion-station').addEventListener('change', event => choose(event.target.value));
  byId('motion-reset').addEventListener('click', resetView);
  controls.addEventListener('change', () => { dirty = true; });
  document.addEventListener('visibilitychange', () => { last = null; });
  const sizeObserver = new ResizeObserver(resize);
  sizeObserver.observe(canvas);
  choose(byId('motion-station').value);
  resize();
  render();
  byId('motion-loading').hidden = true;
  setPlaying(!window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  window.__motionStudyReady = true;
  renderer.setAnimationLoop(now => {
    if (document.hidden) return;
    if (playing) {
      if (last !== null) position = Math.min(duration, position + (now - last) / 1000);
      if (position >= duration) setPlaying(false);
      dirty = true;
    }
    last = now;
    if (dirty) render();
  });
  window.addEventListener('pagehide', event => {
    if (event.persisted) return;
    renderer.setAnimationLoop(null);
    sizeObserver.disconnect();
    unbind();
    controls.dispose();
    for (const stage of stages) {
      releaseModel(stage.actor);
      stage.ground.geometry.dispose();
      stage.ground.material.dispose();
      stage.light.shadow.dispose();
    }
    floorMap.dispose();
    renderer.dispose();
  });
}

openStudy().catch(error => {
  byId('motion-loading').textContent = 'The motion study could not open. Check WebGL and reload.';
  console.error(error);
});
