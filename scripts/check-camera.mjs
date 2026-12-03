import assert from 'node:assert/strict';
import { resolve } from 'node:path';

// The four labels are projections of fixed points in the hotel. A pan translates
// all four equally; a zoom scales their spacing; an orbit changes their shape.
async function landmarks(page) {
  return page.locator('.world-zone-label').evaluateAll(async labels => {
    const positions = () => labels.map(label =>
      label.style.transform.match(/translate\(([\d.-]+)px,\s*([\d.-]+)px\)/).slice(1).map(Number));
    // Measure while the gesture is still moving. The map projection updates on
    // the animation loop and does not require rasterizing every damping frame.
    for (let frame = 0; frame < 4; frame++) await new Promise(requestAnimationFrame);
    return positions();
  });
}

function compare(before, after) {
  const vectors = points => points.slice(1).flatMap(([x,y]) => [x-points[0][0], y-points[0][1]]);
  const a = vectors(before), b = vectors(after);
  const dot = (x,y) => x.reduce((sum,v,i) => sum + v*y[i], 0);
  const scale = dot(a,b) / dot(a,a);
  return {
    travel: Math.hypot(after[0][0]-before[0][0], after[0][1]-before[0][1]),
    scale, shapeError: Math.max(...a.map((v,i) => Math.abs(b[i]-v*scale)))
  };
}

export async function checkCamera(page, capture, openViewTools) {
  await openViewTools();
  await page.getByRole('button',{name:'Toggle map labels'}).click();
  await page.keyboard.press('Escape');
  const reset = async () => {
    await openViewTools();
    await page.locator('#reset-view').click();
    await page.keyboard.press('Escape');
    return landmarks(page);
  };
  const origin = await reset();
  const wing = await page.locator('.world-zone-label').filter({hasText:'Guest wing'}).boundingBox();
  await page.mouse.click(wing.x + wing.width/2, wing.y + wing.height + page.viewportSize().height*.1);
  const selection = page.locator('#picked');
  const selectedRoom = await selection.innerText();
  assert.match(selectedRoom,/Room \d+/,'A short click inspects a guest room');
  await page.mouse.move(680,620);await page.mouse.down();
  await page.mouse.move(715,625,{steps:4});await page.mouse.move(680,620,{steps:4});await page.mouse.up();
  assert.equal(await selection.innerText(),selectedRoom,'A round-trip pan keeps the current selection');
  await page.keyboard.press('Escape');
  await landmarks(page);
  await reset();
  await page.mouse.move(700,520);
  await page.mouse.down();
  await page.mouse.move(765,548,{steps:6});
  await page.mouse.up();
  const panned = await landmarks(page);
  const pan = compare(origin,panned);
  assert.ok(pan.travel>25 && pan.shapeError<1 && Math.abs(pan.scale-1)<.004, 'Primary drag must translate the hotel: '+JSON.stringify(pan));
  await page.screenshot({path:resolve(capture,'camera-pan.png')});

  for (const [dx,dy] of [[48,0],[32,-22]]) {
    const before = await reset();
    await page.mouse.move(700,520);
    await page.mouse.wheel(dx,dy);
    const change = compare(before,await landmarks(page));
    assert.ok(change.shapeError>2, 'Horizontal two-finger movement must orbit: '+JSON.stringify({dx,dy,change}));
  }
  await page.screenshot({path:resolve(capture,'camera-orbit.png')});
  for (const [dx,dy] of [[0,38],[5,-42],[-6,51]]) {
    const before = await reset();
    await page.mouse.move(700,520); await page.mouse.wheel(dx,dy);
    const change = compare(before,await landmarks(page));
    assert.ok(change.shapeError<1 && Math.sign(change.scale-1)===-Math.sign(dy) && Math.abs(change.scale-1)>.02,
      'Vertical swipes zoom without orbiting: '+JSON.stringify({dx,dy,change}));
  }
  const beforeSecondary = await reset();
  await page.mouse.move(700,520);
  await page.mouse.down({button:'right'});await page.mouse.move(755,525,{steps:5});await page.mouse.up({button:'right'});
  assert.ok(compare(beforeSecondary,await landmarks(page)).shapeError>2,'Secondary click-drag must orbit');
  const beforePinch = await reset();
  const restored = compare(origin,beforePinch);
  assert.ok(restored.travel<1 && restored.shapeError<1 && Math.abs(restored.scale-1)<.004,
    'Reset restores the preset even during rotation inertia: '+JSON.stringify(restored));
  await page.mouse.move(700,520);
  await page.keyboard.down('Control');
  try { await page.mouse.wheel(0,-65); } finally { await page.keyboard.up('Control'); }
  const pinch = compare(beforePinch,await landmarks(page));
  assert.ok(pinch.scale>1.02 && pinch.shapeError<1, 'Pinch/Ctrl-wheel must zoom: '+JSON.stringify(pinch));
  const touch = await page.context().newCDPSession(page);
  const dispatch = (type, points) => touch.send('Input.dispatchTouchEvent',{type,touchPoints:points.map(([id,x,y])=>({id,x,y}))});
  try {
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:2});
    const before = await reset();
    await dispatch('touchStart',[[1,650,500]]);
    await dispatch('touchMove',[[1,695,515]]);
    await dispatch('touchEnd',[]);
    const one = compare(before,await landmarks(page));
    assert.ok(one.travel>15 && one.shapeError<1 && Math.abs(one.scale-1)<.004,'One contact pans: '+JSON.stringify(one));
    const beforeTwo = await reset();
    await dispatch('touchStart',[[1,635,500],[2,750,500]]);
    for (const dx of [8,16,24,32]) await dispatch('touchMove',[[1,635+dx,500],[2,750+dx,500]]);
    await dispatch('touchEnd',[]);
    const two = compare(beforeTwo,await landmarks(page));
    assert.ok(two.shapeError>2,'Two contacts rotate: '+JSON.stringify(two));
    const beforeVertical = await reset();
    await dispatch('touchStart',[[1,630,500],[2,750,500]]);
    for (const dy of [-10,-20,-30,-40]) await dispatch('touchMove',[[1,632,500+dy],[2,752,500+dy]]);
    await dispatch('touchEnd',[]);
    const vertical = compare(beforeVertical,await landmarks(page));
    assert.ok(vertical.scale>1.02 && vertical.shapeError<1,'Two-contact vertical swipe zooms without orbiting: '+JSON.stringify(vertical));
    const beforeSpread = await reset();
    await dispatch('touchStart',[[1,630,500],[2,750,500]]);
    for (const dx of [5,10,15,20]) await dispatch('touchMove',[[1,630-dx,500],[2,750+dx,500]]);
    await dispatch('touchEnd',[]);
    const spread = compare(beforeSpread,await landmarks(page));
    assert.ok(spread.scale>1.1 && spread.shapeError<2,'Spreading two contacts must zoom: '+JSON.stringify(spread));
  } finally {
    await touch.send('Emulation.setTouchEmulationEnabled',{enabled:false});
    await touch.detach();
    await reset();
    await openViewTools();
    await page.getByRole('button',{name:'Toggle map labels'}).click();
    await page.keyboard.press('Escape');
  }
}
