import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { readFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkCamera } from './check-camera.mjs';
import { checkClockLayout } from './check-clock-layout.mjs';
import { chromium } from 'playwright-core';
import { build } from 'vite';

const root=fileURLToPath(new URL('../dist/',import.meta.url));
const capture=fileURLToPath(new URL('../output/browser/',import.meta.url));
await mkdir(capture,{recursive:true});
assert.ok(existsSync(resolve(root,'index.html')),'Run npm run build first');
const types={'.js':'text/javascript','.css':'text/css','.html':'text/html','.json':'application/json','.woff2':'font/woff2','.gz':'application/octet-stream','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost'), prefix='/juniper/';
  if(!url.pathname.startsWith(prefix)){res.writeHead(404).end();return;}
  const file=resolve(root,url.pathname.slice(prefix.length)||'index.html');
  if(!file.startsWith(resolve(root)+sep)){res.writeHead(403).end();return;}
  try{const body=await readFile(file);res.writeHead(200,{'Content-Type':types[extname(file)]||'application/octet-stream'}).end(body);}
  catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const suite = process.argv[2] ?? 'all';
assert.ok(['all','camera','hotel','people'].includes(suite), 'Expected the all, camera, people or hotel browser suite');
let browser;
async function checkBrowser() {
  const candidates=[process.env.CHROME_BIN,'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/usr/bin/google-chrome','/usr/bin/chromium'].filter(Boolean);
  const executablePath=candidates.find(existsSync);
  assert.ok(executablePath,'Install Chrome or set CHROME_BIN to its executable');
  browser=await chromium.launch({executablePath,args:['--no-sandbox','--disable-dev-shm-usage','--enable-unsafe-swiftshader']});
  const page=await browser.newPage({viewport:{width:1460,height:990},deviceScaleFactor:1});
  await page.addInitScript(()=>{
    const counts={created:0,deleted:0};
    window.textureCounts=counts;
    const gl=WebGL2RenderingContext.prototype;
    for(const [method,counter] of [['createTexture','created'],['deleteTexture','deleted']]){
      const original=gl[method];
      gl[method]=function(...args){
        const result=original.apply(this,args);
        if(method==='createTexture'?result:args[0])counts[counter]++;
        return result;
      };
    }
  });
  page.setDefaultTimeout(45000);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ABORTED'))errors.push(r.url()+' '+r.failure()?.errorText);});
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url());});
  const base='http://127.0.0.1:'+server.address().port+'/juniper/';
  const openTools = async name => {
    const disclosure = page.locator('#'+name+'-tools');
    if (!await disclosure.evaluate(element=>element.open)) await disclosure.locator('summary').click();
  };
  const text=id=>page.locator('#'+id).innerText();
  const checkImage=async(name,selector)=>{
    const encoded=await page.locator(selector).screenshot();
    assert.ok(encoded.length>20_000,'Expected detailed floor rendering, got '+encoded.length+' bytes');
    await page.screenshot({path:resolve(capture,name+'.png')});
  };
  async function fillsViewport(selector) {
    await page.waitForFunction(selector=>{
      const art=document.querySelector(selector), r=art?.getBoundingClientRect();
      const realBuffer=!(art instanceof HTMLCanvasElement) || (art.width>=innerWidth-1 && art.height>=innerHeight-1 &&
        Math.abs(art.width/Math.max(1,art.height)-innerWidth/innerHeight)<.005);
      return r && realBuffer && Math.abs(r.x)<1 && Math.abs(r.y)<1 && Math.abs(r.width-innerWidth)<1 &&
        Math.abs(r.height-innerHeight)<1 && document.documentElement.scrollHeight<=innerHeight+1;
    },selector);
  }
  async function nativeFullscreen(selector) {
    await page.locator(selector).click();
    await page.waitForFunction(selector=>document.fullscreenElement===document.documentElement &&
      document.querySelector(selector).getAttribute('aria-pressed')==='true',selector);
    assert.equal(await page.locator(selector).getAttribute('aria-pressed'),'true');
    await page.locator(selector).click();
    await page.waitForFunction(selector=>!document.fullscreenElement &&
      document.querySelector(selector).getAttribute('aria-pressed')==='false',selector);
  }
  if(suite==='people'||suite==='all'){
    const bundle=await build({configFile:false,logLevel:'error',build:{write:false,lib:{
      entry:fileURLToPath(new URL('./probe-cutaway.js',import.meta.url)),name:'CutawayProbe',formats:['iife'],
    }}});
    const probe=await browser.newPage();
    try {
      await probe.addScriptTag({content:bundle[0].output[0].code});
      for (const {sheltered,open} of await probe.evaluate(()=>CutawayProbe.sampleFinish())) {
        assert.ok(open>110 && sheltered+20<open,'Floor shade under a raised surface: '+sheltered+' / '+open);
      }
      const {readings,visible,hidden}=await probe.evaluate(()=>CutawayProbe.sampleCutaway());
      assert.ok(visible>20 && visible===hidden,'Cutaway must leave camera color and depth untouched');
      for(const {minute,covered,existing,open} of readings){
        for(const i of [0,1,2])assert.ok(covered[i]+4<open[i],minute+' sheltered floor '+i+' '+covered+' / '+open);
        assert.equal(covered[3],existing[3],minute+' pavement keeps its own outdoor light and shade');
        if(minute===490 || minute===750)assert.ok([0,1,2].some(i=>covered[i]+4<existing[i]),minute+' roof adds real shelter');
        if(minute===750){
          assert.ok(Math.abs(covered[4]-open[4])<=2,'Sun must reach the floor through glazing');
          assert.ok(covered[5]<.8*open[5],'Solid pier must interrupt the sunbeam');
        }
      }
      console.log('Verified cutaway roof, windows and outdoor daylight in the WebGL shadow pass.');
    } finally {await probe.close();}

    await page.goto(base);await page.waitForFunction(()=>window.__hotelReady,null,{timeout:75000});
    await page.locator('#pause').click();await page.getByRole('button',{name:'Operations',exact:true}).click();
    await page.locator('#people > summary').click();
    await page.locator('#person-selector').selectOption('chef');
    assert.match(await text('picked'),/Leo Park/);assert.match(await text('picked'),/\d\d:\d\d/);
    assert.ok((await text('person-intent')).length>4);
    assert.equal(await page.locator('#person-needs meter').count(),3);
    await page.locator('#person-history summary').click();
    await page.waitForFunction(()=>document.querySelectorAll('#day-log li').length>6);
    assert.match(await text('day-log'),/D1 · 0[67]:/);
    await page.locator('#person-selector').selectOption('shuttle-pm');
    assert.match(await text('picked'),/Jo Bennett/);
    assert.doesNotMatch(await text('picked'),/undefined/);
    await page.locator('#person-selector').selectOption('local-1');
    assert.match(await text('picked'),/Theo Lake/);
    assert.match(await text('day-log'),/breakfast/i);
    assert.equal(await page.locator('#person-needs meter').count(),5);
    await page.locator('#person-selector').selectOption('g3');
    assert.match(await text('picked'),/Jules Hart/);
    assert.match(await text('day-log'),/Sleeping in room 103/);
    await page.getByRole('button',{name:'Finance',exact:true}).click();
    await page.locator('#cash-details summary').click();
    assert.match(await text('cash-breakdown'),/Available cash\s*\$[\d,.]+/);
    assert.match(await text('cash-breakdown'),/margin\s*[\d.]+%/);
    await page.getByRole('button',{name:'Operations',exact:true}).click();
    await page.locator('#pantry summary').click();
    await page.waitForFunction(()=>document.querySelector('#pantry-stores').textContent.includes('Dry'));
    await page.getByRole('button',{name:'Studies',exact:true}).click();
    await page.getByRole('link',{name:'From delivery to breakfast'}).click();
    await page.waitForFunction(()=>window.__kitchenReady,null,{timeout:75000});
    await fillsViewport('#kitchen-world');await checkClockLayout(page,'#kitchen-clock','#kitchen-scrub');
    for(const id of ['dock','store','ticket','prep','pass','table']){
      await page.locator('#kitchen-'+id).click();
      assert.ok((await text('kitchen-detail')).length>12);
    }
    await checkImage('delivery-to-table','#kitchen-world');
    await page.locator('#kitchen-dock').click();await page.locator('#kitchen-play').click();
    await page.waitForFunction(()=>document.querySelector('#kitchen-scrub').valueAsNumber>Number(document.querySelector('#kitchen-scrub').min));
    await page.locator('#kitchen-play').click();
    await page.getByRole('link',{name:'Return to hotel'}).click();await page.waitForFunction(()=>window.__hotelReady);
    assert.ok(await page.locator('#studies-panel').isVisible());assert.equal(await text('clock'),'08:10');
    assert.deepEqual(errors,[]);
    console.log('Verified the live roster, personal history, pantry, six delivery replay chapters and hotel return.');
    if(suite==='people')return;
  }
  await page.goto(base);await page.waitForFunction(()=>window.__hotelReady,null,{timeout:75000});
  await page.getByRole('button',{name:'Pause simulation',exact:true}).click();
  assert.equal(await text('clock'),'08:10');
  assert.equal(await page.locator('#room-strip button').count(),8);
  assert.equal(await page.locator('#drawer').isVisible(),false);
  await fillsViewport('#world');
  await checkClockLayout(page, '#clock', '#pause');
  await checkImage('morning','#world');
  for(const selector of ['.property-hud h1', '#clock', '.command-dock button', '#drawer h2']){
    assert.match(await page.locator(selector).first().evaluate(el=>getComputedStyle(el).fontFamily),/^system-ui/);
  }
  assert.equal(await page.locator('.world-zone-label:visible').count(),0);
  assert.equal(await page.locator('#cash').isVisible(),false);
  assert.equal(await page.locator('#jump-service').isVisible(),false);
  assert.equal(await page.locator('#reset-view').isVisible(),false);
  await openTools('time');
  assert.ok(await page.locator('#jump-service').isVisible());
  await openTools('view');
  assert.equal(await page.locator('#jump-service').isVisible(),false);
  await page.keyboard.press('Escape');
  assert.ok(await page.locator('#view-tools summary').evaluate(el=>el===document.activeElement));
  assert.equal(await page.locator('#reset-view').isVisible(),false);
  await page.setViewportSize({width:1024,height:768});await fillsViewport('#world');
  if (suite === 'camera' || suite === 'all') {
    await checkCamera(page,capture,()=>openTools('view'));
    console.log('Verified primary and secondary drags, wheel gestures on both axes, direct touch and pinch.');
    if (suite === 'camera') { assert.deepEqual(errors,[]); return; }
  }
  await page.setViewportSize({width:1460,height:990});await fillsViewport('#world');
  await nativeFullscreen('#fullscreen');
  await page.keyboard.press('h');assert.equal(await page.locator('#game-hud').isVisible(),false);
  await page.keyboard.press('3');assert.equal(await page.locator('#speed').inputValue(),'4');
  await page.keyboard.down('Space');await page.keyboard.down('Space');await page.keyboard.up('Space');
  assert.equal(await text('live'),'Running');assert.ok(await page.locator('#show-hud').isVisible());
  await page.keyboard.press('Space');assert.equal(await text('live'),'Paused');
  await page.locator('#show-hud').click();assert.equal(await page.locator('#game-hud').isVisible(),true);
  await page.setViewportSize({width:1024,height:768});await fillsViewport('#world');
  for(const [key,rate] of [['1','1'],['2','2'],['3','4']]){
    await page.keyboard.press(key);assert.equal(await page.locator('#speed').inputValue(),rate);
    assert.ok(await page.locator('#drawer').isHidden());assert.equal(await text('live'),'Paused');
  }
  await page.getByRole('button',{name:'Operations',exact:true}).click();
  assert.ok(await page.locator('#operations-panel').isVisible());
  await page.keyboard.press('Escape');assert.equal(await page.locator('#drawer').isVisible(),false);
  await page.getByRole('button',{name:'Rooms',exact:true}).click();
  assert.equal(await text('occupancy'),'75%');
  await page.getByRole('button',{name:'Finance',exact:true}).click();
  assert.equal(await text('cash'),'$4,429');
  const rate=page.locator('#rate-input'),originalRate=await rate.inputValue();
  await rate.fill('');await rate.press('2');assert.equal(await rate.inputValue(),'2');
  assert.equal(await page.locator('#speed').inputValue(),'4');
  await rate.press('Space');assert.equal(await text('live'),'Paused');await rate.fill(originalRate);
  await page.getByRole('button',{name:'Operations',exact:true}).click();
  await fillsViewport('#world');
  await page.locator('#room-service').click();assert.match(await text('feedback'),/Room \d+ ordered/);
  await page.locator('#order-stock').click();assert.match(await text('feedback'),/already scheduled/);
  await openTools('time');
  await page.locator('#jump').click();assert.equal(await text('clock'),'08:25');
  await page.locator('#order-stock').click();assert.match(await text('feedback'),/portions ordered/);
  await page.getByRole('button',{name:'Rooms',exact:true}).click();await page.locator('#room-list [data-room="104"]').click();
  assert.match(await text('picked'),/Room 104.*Occupied/s);assert.equal(await page.locator('#view').inputValue(),'room104');
  assert.ok(await page.locator('#occupancy').isVisible());
  await openTools('view');
  await page.locator('#labels').click();assert.equal(await page.locator('#labels').getAttribute('aria-pressed'),'true');
  await page.locator('#zoom-in').click();await page.locator('#zoom-out').click();await page.locator('#reset-view').click();
  await page.getByRole('button',{name:'Finance',exact:true}).click();await page.locator('#rate-input').fill('189');await page.getByRole('button',{name:'Set rate'}).click();
  assert.match(await text('feedback'),/189/);assert.match(await text('account-rows'),/Open guest folios/);
  await openTools('time');
  await page.locator('#jump-service').selectOption('750');assert.equal(await text('clock'),'12:30');
  await page.getByRole('button',{name:'Rooms',exact:true}).click();
  assert.match(await text('occupied-count'),/[1-8] (guests? )?in town/);
  const dayRoom=page.locator('#room-list [data-room="103"]');
  await dayRoom.click();
  assert.match(await text('picked'),/Jules Hart/);assert.match(await text('picked'),/River Quarter/);
  assert.match(await text('picked'),/due back/i);
  await page.getByRole('button',{name:'Operations',exact:true}).click();assert.match(await text('service-period'),/Lunch/);
  await openTools('view');
  await page.locator('#view').selectOption('service');await page.locator('#view').selectOption('restaurant');
  await openTools('time');
  await page.locator('#jump-service').selectOption('1125');assert.match(await text('service-period'),/Dinner.*Bar/s);
  await page.getByRole('button',{name:'Journal',exact:true}).click();
  await page.locator('#event-filter').selectOption('restaurant');await checkImage('dinner','#world');
  await page.getByRole('button',{name:'Operations',exact:true}).click();
  await openTools('time');
  await page.locator('#jump-service').selectOption('1280');assert.match(await text('service-period'),/^Bar/);
  await openTools('time');
  await page.locator('#jump-service').selectOption('15');assert.equal((await text('day')).toUpperCase(),'DAY 02');
  await page.getByRole('button',{name:'Finance',exact:true}).click();
  assert.match(await text('ledger'),/overhead|payroll|night/i);await checkImage('night-audit','#world');
  const viewport=await page.locator('#world').boundingBox();
  await page.mouse.move(viewport.x+viewport.width*.6,viewport.y+viewport.height*.55);await page.mouse.down();
  await page.mouse.move(viewport.x+viewport.width*.7,viewport.y+viewport.height*.58,{steps:7});await page.mouse.up();
  await openTools('time');
  await page.locator('#speed').selectOption('480');await page.getByRole('button',{name:'Resume simulation'}).click();
  await page.waitForFunction(()=>document.querySelector('#clock').textContent!=='00:15');
  await page.getByRole('button',{name:'Studies',exact:true}).click();
  await page.getByRole('link',{name:'Lounge study'}).click();await page.waitForFunction(()=>window.__studyReady,null,{timeout:75000});
  assert.equal(await text('study-clock'),'11:08');await fillsViewport('#study-world');
  await checkClockLayout(page, '#study-clock', '#scrub');
  await nativeFullscreen('#replay-fullscreen');
  await page.locator('#replay-details-toggle').click();assert.match(await text('study-seats'),/Jules Hart/);assert.match(await text('study-seats'),/Maya Brooks/);
  await page.keyboard.press('Escape');await checkImage('lounge','#study-world');await page.locator('#study-reset').click();assert.equal(await text('study-clock'),'10:40');
  await page.locator('#study-play').click();await page.waitForFunction(()=>document.querySelector('#study-clock').textContent!=='10:40');
  await page.locator('#scrub').fill('683');await page.locator('#replay-details-toggle').click();assert.match(await text('study-seats'),/Luca Reyes/);
  await page.getByRole('link',{name:/Return to (the )?hotel/i}).click();await page.waitForFunction(()=>window.__hotelReady);
  assert.equal((await text('day')).toUpperCase(),'DAY 02');assert.equal(await page.locator('#rate-input').inputValue(),'189');
  await page.getByRole('link',{name:'A guest’s day',exact:true}).click();
  await page.waitForFunction(()=>window.__guestDayReady,null,{timeout:75000});
  await fillsViewport('#day-world');
  await checkClockLayout(page, '#day-clock', '#day-scrub');
  await page.locator('#day-guest').selectOption({label:'Jules Hart · Leisure'});
  await page.getByRole('button',{name:'In town',exact:true}).click();
  assert.match(await text('day-detail'),/River Quarter/);
  await page.getByRole('button',{name:'Returning',exact:true}).click();
  assert.match(await text('day-activity'),/Returning from River Quarter/);
  await page.getByRole('button',{name:'Evening',exact:true}).click();
  assert.match(await text('day-detail'),/Returned/);
  await page.getByRole('link',{name:'Return to hotel',exact:false}).click();await page.waitForFunction(()=>window.__hotelReady);
  assert.equal((await text('day')).toUpperCase(),'DAY 02');assert.equal(await page.locator('#rate-input').inputValue(),'189');
  await page.getByRole('link',{name:'Character motion',exact:true}).click();
  await page.waitForFunction(()=>window.__motionStudyReady,null,{timeout:75000});
  await fillsViewport('#motion-world');
  await checkClockLayout(page, '#motion-clock', '#motion-scrub');
  await nativeFullscreen('#replay-fullscreen');
  if(await page.locator('#motion-play').getAttribute('aria-pressed')==='true')await page.locator('#motion-play').click();
  await page.locator('#motion-scrub').fill('5.5');
  const still=await text('motion-clock');assert.match(still,/5\.5/);
  for(const [station,title] of [['bar','Mixing a drink'],['housekeeping','Making the bed'],['guests','Waiting for the shuttle'],['trays','Taking the tray inside'],['breakfast','Berry tart and juice'],['dinner','Roast and sparkling wine'],['reception','Settling a folio']]){
    await page.locator('#motion-station').selectOption(station);
    await page.getByRole('heading',{name:title,exact:true}).waitFor();
  }
  await checkImage('motion-reception','#motion-world');
  console.log('Verified the eight paired character motion scenes in the production build.');
  await page.locator('#motion-play').click();
  await page.waitForFunction(t=>document.querySelector('#motion-clock').textContent!==t,await text('motion-clock'));
  await page.locator('#motion-reset').click();
  await page.getByRole('link',{name:'Return to hotel',exact:false}).click();await page.waitForFunction(()=>window.__hotelReady);
  assert.equal((await text('day')).toUpperCase(),'DAY 02');assert.equal(await page.locator('#rate-input').inputValue(),'189');
  await page.getByRole('link',{name:'Dining route',exact:true}).click();
  await page.waitForFunction(()=>window.__routeStudyReady);
  await fillsViewport('#route-map');
  await checkClockLayout(page, '#route-clock', '#route-scrub');
  await page.locator('#replay-details-toggle').click();
  assert.match(await text('route-status'),/Leaving table 2/);
  await page.locator('#clearance-toggle').click();
  for(const id of ['desk-gap','bar-gap'])assert.ok(Number.parseFloat(await text(id))>=.30,id+' must clear the guest body radius');
  await page.locator('.clearance-studies').screenshot({path:resolve(capture,'furniture-clearance.png')});
  await page.keyboard.press('Escape');
  await page.locator('#route-play').click();
  await page.waitForFunction(()=>document.querySelector('#route-play').getAttribute('aria-pressed')==='true');
  await page.locator('#route-scrub').fill('0.5');await page.screenshot({path:resolve(capture,'dining-route.png')});
  await page.locator('#route-scrub').fill('1');await page.locator('#replay-details-toggle').click();assert.match(await text('route-status'),/Arrived at room 104/);
  await page.locator('#route-restart').click();assert.match(await text('route-status'),/Leaving table 2/);
  await page.getByRole('link',{name:'Return to hotel',exact:true}).click();
  await page.waitForFunction(()=>window.__hotelReady);
  await page.getByRole('link',{name:'Shuttle queue',exact:true}).click();
  await page.waitForFunction(()=>window.__curbStudyReady);
  await fillsViewport('#curb-map');
  await checkClockLayout(page, '#curb-clock', '#curb-scrub');
  await nativeFullscreen('#replay-fullscreen');
  await page.locator('#curb-scrub').fill('0.3');await page.screenshot({path:resolve(capture,'shuttle-queue.png')});
  await page.locator('#curb-scrub').fill('1');
  await page.locator('#replay-details-toggle').click();assert.match(await text('curb-count'),/2/);
  await page.locator('#curb-restart').click();await page.locator('#curb-play').click();
  await page.waitForFunction(()=>document.querySelector('#curb-play').textContent.includes('Pause'));
  await page.getByRole('link',{name:/Return to (the )?hotel/i}).click();
  await page.waitForFunction(()=>window.__hotelReady);
  if(await page.locator('#live').innerText()==='Running')await page.locator('#pause').click();
  const totals=[];
  for(let morning=0;morning<6;morning++){
    await openTools('time');
    await page.locator('#jump-service').selectOption('490');
    totals.push(await page.evaluate(()=>({...window.textureCounts})));
  }
  const live=totals.map(t=>t.created-t.deleted);
  assert.ok(totals.at(-1).deleted-totals[0].deleted>=10,'Departures must free GPU textures');
  assert.ok(Math.max(...live)-Math.min(...live)<12,'Live textures must stay bounded over six mornings: '+live);
  console.log('Outstanding WebGL textures across six mornings: '+live.join(', '));
  assert.deepEqual(errors,[]);
  console.log('Verified both hotel days, management controls, WebGL views and all five behavior studies in the production build.');
}
try { await checkBrowser(); } finally {
  await browser?.close();await new Promise(r=>server.close(r));
}
