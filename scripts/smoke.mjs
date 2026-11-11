import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';

const baseUrl = process.env.CG_URL ?? 'http://127.0.0.1:4173/?ui=0';
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await import('node:fs/promises').then(({ mkdtemp }) => mkdtemp(path.join(os.tmpdir(), 'cg-smoke-')));
const output = path.resolve('reports/screens');
const screenshotPrefix = ['CG_M3_INTERACT', 'CG_M3_STORY', 'CG_M3_UI', 'CG_T2_03', 'CG_T2_06'].some((name) => process.env[name] === '1') ? 'm3' : process.env.CG_M2_ACTION ? 'm2' : 'm1';
await mkdir(output, { recursive: true });
const browser = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-networking',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore', windowsHide: true });

let socket;
try {
  const portFile = path.join(profile, 'DevToolsActivePort');
  let port;
  for (let i = 0; i < 100; i++) {
    try { port = Number((await readFile(portFile, 'utf8')).split(/\r?\n/)[0]); break; }
    catch { if (browser.exitCode !== null) throw new Error(`Chrome exited (${browser.exitCode})`); await delay(100); }
  }
  if (!port) throw new Error('Chrome did not open its DevTools port.');
  let target;
  for (let i = 0; i < 100; i++) {
    const targets = await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json());
    target = targets.find((item) => item.type === 'page');
    if (target) break;
    await delay(100);
  }
  if (!target) throw new Error('Chrome did not create a page target.');

  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  let nextId = 0;
  const pending = new Map();
  const browserErrors = [];
  const requests = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (!request) return; // reply to a command that already timed out
      clearTimeout(request.timer);
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') browserErrors.push({
      text: message.params.exceptionDetails.text,
      stack: message.params.exceptionDetails.stackTrace?.callFrames?.slice(0, 6),
    });
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') browserErrors.push(message.params.entry.text);
    // Shader compile failures arrive as console.error (THREE.WebGLProgram) and WebGL warnings; both must fail the run.
    if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) browserErrors.push(`console.${message.params.type}: ` + message.params.args.map((arg) => arg.value ?? arg.description).join(' ').slice(0, 400));
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'warning' && /WebGL|THREE/i.test(message.params.entry.text)) browserErrors.push(`log.warning: ` + message.params.entry.text.slice(0, 300));
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
  });
  // Every command must be answered within CG_CDP_TIMEOUT_MS (default 3 min); a lost reply or a closed socket
  // fails the run with the command's name instead of hanging for ever.
  const cdpTimeoutMs = Number(process.env.CG_CDP_TIMEOUT_MS ?? 180000);
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    const timer = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`CDP ${method} got no reply in ${cdpTimeoutMs} ms: ${JSON.stringify(params).slice(0, 240)}`));
    }, cdpTimeoutMs);
    pending.set(id, { resolve, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  socket.addEventListener('close', () => {
    for (const request of pending.values()) { clearTimeout(request.timer); request.reject(new Error('DevTools socket closed.')); }
    pending.clear();
  });
  // CG_SMOKE_PATIENCE=n multiplies the length of the wall-clock wait loops (story, repairs, fountain). Software
  // rendering can run the scene several times slower than real time; the checks themselves use scene time and
  // are not relaxed by this.
  const patience = Math.max(1, Number(process.env.CG_SMOKE_PATIENCE ?? 1));
  // CG_SMOKE_TRACE=1 prints each step (time since start + start of the expression) to stderr; polling loops print once.
  const trace = process.env.CG_SMOKE_TRACE === '1';
  const traceStart = Date.now();
  const recentlyTraced = [];
  await Promise.all([cdp('Page.enable'), cdp('Runtime.enable'), cdp('Log.enable'), cdp('Network.enable')]);
  await cdp('Page.navigate', { url: baseUrl });
  await delay(1800);
  const evaluate = async (expression) => {
    if (trace && !recentlyTraced.includes(expression)) { recentlyTraced.push(expression); if (recentlyTraced.length > 3) recentlyTraced.shift(); console.error(`[${((Date.now() - traceStart) / 1000).toFixed(1)}s] ${expression.slice(0, 110).replace(/\s+/g, ' ')}`); }
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(JSON.stringify({ text: result.exceptionDetails.text, exception: result.exceptionDetails.exception?.description, stack: result.exceptionDetails.stackTrace?.callFrames?.slice(0, 4) }));
    return result.result.value;
  };
  let ready = false;
  for (let i = 0; i < 100; i++) { ready = await evaluate('Boolean(window.__cg?.ready)'); if (ready) break; await delay(100); }
  if (!ready) {
    const stateErrors = await evaluate('window.__cg?.errors ?? []');
    const pageState = await evaluate('({ href: location.href, title: document.title, readyState: document.readyState, body: document.body?.innerText, scripts: [...document.scripts].map((s) => s.src) })');
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm1-startup-failure.png'), Buffer.from(shot.data, 'base64'));
    throw new Error(`window.__cg.ready did not become true. State: ${JSON.stringify({ pageState, stateErrors, browserErrors, requests: requests.filter((url) => url.startsWith('http')) })}`);
  }
  let m3Ui = null;
  if (process.env.CG_M3_UI === '1') {
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    m3Ui = await evaluate(`(() => { const loading=document.querySelector('.loading'),button=loading.querySelector('button'),progress=loading.querySelector('.progress span'); return {visible:getComputedStyle(loading).visibility!=='hidden'&&getComputedStyle(loading).opacity!=='0',buttonEnabled:!button.disabled,progress:parseFloat(progress.style.width),title:loading.querySelector('h1').textContent}; })()`);
    const loadingShot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm3-00-loading.png'), Buffer.from(loadingShot.data, 'base64'));
    if (!m3Ui.visible || !m3Ui.buttonEnabled || m3Ui.progress !== 100 || m3Ui.title !== 'The Clockwork Garden') throw new Error(`Loading screen check failed: ${JSON.stringify(m3Ui)}`);
  }
  await evaluate(`document.querySelector('.loading button')?.click()`);
  await delay(800);

  for (const [name, width, height] of [[`${screenshotPrefix}-01-frozen.png`, 1366, 768], [`${screenshotPrefix}-02-frozen-1280.png`, 1280, 720], [`${screenshotPrefix}-03-frozen-1920.png`, 1920, 1080]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await delay(100);
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, name), Buffer.from(shot.data, 'base64'));
  }
  await evaluate(`document.querySelector('.overlay').hidden = false`);
  if (process.env.CG_M3_UI === '1') {
    await evaluate(`document.querySelector('.credits-open').click()`);
    m3Ui.credits = await evaluate(`({ visible:!document.querySelector('.credits-panel').hidden, text:document.querySelector('.credits-body').textContent, tables:document.querySelectorAll('.credits-body table').length, links:[...document.querySelectorAll('.credits-body a')].map((a) => a.target === '_blank' && a.rel === 'noopener'), rawMarkdown:((t) => /^#|[|]---/m.test(t) || t.includes(String.fromCharCode(96)))(document.querySelector('.credits-body').textContent) })`);
    if (!m3Ui.credits.visible || !m3Ui.credits.text.includes('CC0 1.0 Universal') || !m3Ui.credits.text.includes('three.js') || m3Ui.credits.tables < 2 || !m3Ui.credits.links.length || !m3Ui.credits.links.every(Boolean) || m3Ui.credits.rawMarkdown) throw new Error(`Credits panel check failed: ${JSON.stringify(m3Ui.credits)}`);
    await cdp('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    await cdp('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
    m3Ui.credits.escCloses = await evaluate(`document.querySelector('.credits-panel').hidden`);
    if (!m3Ui.credits.escCloses) throw new Error('Esc did not close the Credits panel.');
    await evaluate(`document.querySelector('.credits-open').click()`);
    await evaluate(`document.querySelector('.credits-close').click()`);
    m3Ui.credits.closeButtonCloses = await evaluate(`document.querySelector('.credits-panel').hidden`);
    if (!m3Ui.credits.closeButtonCloses) throw new Error('Close button did not close the Credits panel.');
    m3Ui.beginHidesLoading = await evaluate(`document.querySelector('.loading').classList.contains('hidden')`);
    if (!m3Ui.beginHidesLoading) throw new Error('Begin button did not close the loading screen.');
  }
  for (const [name, width, height] of [[`${screenshotPrefix}-04-ui-1280.png`, 1280, 720], [`${screenshotPrefix}-05-ui-1920.png`, 1920, 1080]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await delay(100);
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, name), Buffer.from(shot.data, 'base64'));
  }
  const cameraBeforeDrag = await evaluate('window.__cg.camera.position.toArray()');
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 960, y: 420 });
  await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 960, y: 420, button: 'left', buttons: 1, clickCount: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 1040, y: 455, button: 'left', buttons: 1 });
  await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 1040, y: 455, button: 'left', buttons: 0 });
  await delay(300);
  const cameraAfterDrag = await evaluate('window.__cg.camera.position.toArray()');
  const orbitMoved = Math.hypot(...cameraAfterDrag.map((v, i) => v - cameraBeforeDrag[i])) > 0.1;
  if (!orbitMoved) throw new Error(`Explore orbit drag did not move the camera: ${JSON.stringify({ cameraBeforeDrag, cameraAfterDrag })}`);
  let m2Repair = null;
  if (process.env.CG_M2_ACTION === '0') {
    await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
    await evaluate(`(() => { window.__cg.__repairDone=false; window.__cg.__repairError=null; window.__cg.actions.repair(0).then(()=>window.__cg.__repairDone=true,error=>{window.__cg.__repairError=String(error);window.__cg.errors.push(String(error));}); return 'started'; })()`);
    let waveShot = false;
    let surpriseDuringWave = 0;
    for (let i = 0; i < 500 * patience; i++) {
      const sample = await evaluate(`({ done: window.__cg.__repairDone, error: window.__cg.__repairError, radius: window.__cg.state.waveRadius[0] })`);
      if (!surpriseDuringWave && sample.radius > 0.1) surpriseDuringWave = await evaluate(`window.__cg.tiko.morphValue('Surprised')`);
      if (!waveShot && sample.radius > 1.5 && sample.radius < 8.5) {
        const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        await writeFile(path.join(output, 'm2-06-windmill-wave.png'), Buffer.from(shot.data, 'base64'));
        waveShot = true;
      }
      if (sample.error || sample.done) break;
      await delay(120);
    }
    const initialSad = await evaluate(`window.__cg.tiko.morphValue('Sad')`);
    m2Repair = await evaluate(`({ done: window.__cg.__repairDone, error: window.__cg.__repairError, state: { repaired: window.__cg.state.repaired, busy: window.__cg.state.busy, life: window.__cg.state.life[0], radius: window.__cg.state.waveRadius[0], glow: window.__cg.state.waveGlow[0] }, actor: { position: window.__cg.tiko.root.position.toArray(), idle: window.__cg.tiko.actions.get('Idle').isRunning(), playCounts: window.__cg.tiko.playCounts, sad:window.__cg.tiko.morphValue('Sad'), surprised:window.__cg.tiko.morphValue('Surprised') }, initialSad:${initialSad}, surpriseDuringWave:${surpriseDuringWave}, sparks: window.__cg.effects.sparks.count(), actionStats: window.__cg.actions.stats(), gears: window.__cg.machines.windmill.userData.gearSpeeds, hubRotation: window.__cg.machines.windmill.userData.hub.rotation.z, sprayLife:window.__cg.effects.fountainSpray.lifeValue() })`);
    const expected = m2Repair.gears;
    if (!waveShot || !m2Repair.done || m2Repair.error || !m2Repair.state.repaired[0] || m2Repair.state.busy || m2Repair.state.life < 0.98 || Math.abs(m2Repair.state.radius - 9.5) > 0.02 || Math.abs(expected[1] + expected[0] * 0.5) > 0.001 || Math.abs(expected[2] + expected[1] * 3) > 0.001 || Math.hypot(m2Repair.actor.position[0] + 5.6, m2Repair.actor.position[2] + 1.6) > 0.1 || m2Repair.actor.playCounts.Punch !== 2 || m2Repair.sparks !== 2 || m2Repair.surpriseDuringWave < 0.25) {
      throw new Error(`m2 repair check failed: ${JSON.stringify({ waveShot, m2Repair })}`);
    }
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm2-07-windmill-restored.png'), Buffer.from(shot.data, 'base64'));
  }
  let m2Sequence = null;
  if (process.env.CG_M2_ACTION === 'sequence') {
    await cdp('Page.navigate', { url: `${new URL(baseUrl).origin}/?mode=interact&autostart=1&ui=0` });
    let freshReady = false;
    for (let i = 0; i < 100; i++) { freshReady = await evaluate('Boolean(window.__cg?.ready)'); if (freshReady) break; await delay(100); }
    if (!freshReady) throw new Error('Fresh Interact-mode page did not become ready.');
    await evaluate(`(() => { window.__cg.__sequenceDone=false; window.__cg.__sequenceOrder=[]; window.__cg.__sequenceError=null; window.__cg.__dupRepair=null; (()=>{ const watch=()=>{ if (window.__cg.state.fountain.phase==='fill') { window.__cg.__dupRepair={ statsBefore: window.__cg.actions.stats().repairs[1] }; window.__cg.actions.repair(1).then((r)=>{ window.__cg.__dupRepair.result=r; }); } else requestAnimationFrame(watch); }; requestAnimationFrame(watch); })(); (async()=>{for(const id of [2,0,1]){const ok=await window.__cg.actions.repair(id);if(!ok)throw new Error('repair '+id+' returned false');window.__cg.__sequenceOrder.push(id);}window.__cg.__sequenceDone=true;})().catch(e=>{window.__cg.__sequenceError=String(e);window.__cg.errors.push(String(e));}); return 'started'; })()`);
    let complete = false;
    for (let i = 0; i < 3000 * patience; i++) {
      const result = await evaluate(`({ done: window.__cg.__sequenceDone, error: window.__cg.__sequenceError })`);
      if (result.error) throw new Error(`Repair sequence failed: ${result.error}`);
      if (result.done) { complete = true; break; }
      await delay(100);
    }
    m2Sequence = await evaluate(`({ done: window.__cg.__sequenceDone, order: window.__cg.__sequenceOrder, error: window.__cg.__sequenceError, state: { repaired: window.__cg.state.repaired, busy: window.__cg.state.busy, finaleDone: window.__cg.state.finaleDone, finaleRadius: window.__cg.state.waveRadius[3] }, stats: window.__cg.actions.stats(), skyRestore: window.__cg.sky.restoreValue(), petalBursts:window.__cg.effects.petals.count(), sprayLife:window.__cg.effects.fountainSpray.lifeValue(), fountain:{ phase:window.__cg.fountain.phase, level:window.__cg.fountain.level, history:window.__cg.fountain.history }, dupRepair:window.__cg.__dupRepair, faces:{sad:window.__cg.tiko.morphValue('Sad'),surprised:window.__cg.tiko.morphValue('Surprised')} })`);
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm2-08-finale.png'), Buffer.from(shot.data, 'base64'));
    if (!complete || !m2Sequence.done || JSON.stringify(m2Sequence.order) !== '[2,0,1]' || JSON.stringify(m2Sequence.state.repaired) !== '[true,true,true]' || m2Sequence.state.busy || !m2Sequence.state.finaleDone || Math.abs(m2Sequence.state.finaleRadius - 40) > 0.02 || m2Sequence.stats.finaleStarts !== 1 || JSON.stringify(m2Sequence.stats.repairs) !== '[1,1,1]' || Math.abs(m2Sequence.skyRestore - 1) > 0.001 || m2Sequence.petalBursts !== 1 || JSON.stringify(m2Sequence.fountain.history) !== '["spray","fill","complete","done"]' || m2Sequence.fountain.level !== 1 || !m2Sequence.dupRepair || m2Sequence.dupRepair.result !== false || m2Sequence.sprayLife < 0.9 || m2Sequence.faces.sad > 0.12 || m2Sequence.faces.surprised > 0.12) {
      throw new Error(`A-06 sequence check failed: ${JSON.stringify(m2Sequence)}`);
    }
  }
  let m3Interact = null;
  if (process.env.CG_M3_INTERACT === '1') {
    await cdp('Page.navigate', { url: `${new URL(baseUrl).origin}/?mode=interact&autostart=1&ui=1` });
    let interactReady = false;
    for (let i = 0; i < 100; i++) { interactReady = await evaluate('Boolean(window.__cg?.ready)'); if (interactReady) break; await delay(100); }
    if (!interactReady) throw new Error('Fresh Interact page did not become ready.');
    const viewport = await evaluate('({ width: innerWidth, height: innerHeight })');
    const beforeDrag = await evaluate('({ camera: window.__cg.camera.position.toArray(), stats: window.__cg.actions.stats() })');
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 170, y: 190 });
    await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: 170, y: 190, button: 'left', buttons: 1, clickCount: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 255, y: 230, button: 'left', buttons: 1 });
    await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 255, y: 230, button: 'left', buttons: 0 });
    await delay(350);
    const afterDrag = await evaluate('({ camera: window.__cg.camera.position.toArray(), stats: window.__cg.actions.stats() })');
    if (JSON.stringify(beforeDrag.stats) !== JSON.stringify(afterDrag.stats) || Math.hypot(...afterDrag.camera.map((v, i) => v - beforeDrag.camera[i])) < 0.1) {
      throw new Error(`Interact drag check failed: ${JSON.stringify({ beforeDrag, afterDrag })}`);
    }
    const order = [2, 0, 1];
    let fountainClick = null;
    for (const id of order) {
      await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
      const candidates = await evaluate(`(() => { const root=window.__cg.machines.roots[${id}], result=[], Vector3=window.__cg.camera.position.constructor; root.updateMatrixWorld(true); root.traverse(object=>{if(!object.isMesh)return; const attr=object.geometry.attributes.position; if(!attr)return; const stride=Math.max(1,Math.floor(attr.count/60)); for(let i=0;i<attr.count;i+=stride){const point=new Vector3().fromBufferAttribute(attr,i); object.localToWorld(point); point.project(window.__cg.camera); if(Math.abs(point.x)<.98&&Math.abs(point.y)<.98&&point.z<1)result.push({x:(point.x+1)*innerWidth/2,y:(1-point.y)*innerHeight/2,ndc:[point.x,point.y,point.z]});}}); return result; })()`);
      if (!candidates.length) throw new Error(`Machine ${id} has no projected mesh candidates.`);
      let target = null;
      let label = '';
      for (const candidate of candidates) {
        await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: candidate.x, y: candidate.y });
        await delay(90);
        label = await evaluate(`document.querySelector('.hover-label').textContent`);
        if (label === ['Windmill', 'Fountain', 'Greenhouse'][id]) { target = candidate; break; }
      }
      if (!target) throw new Error(`Machine ${id} hover label did not appear on its meshes; got ${JSON.stringify({ label, candidates: candidates.length })}.`);
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', buttons: 1, clickCount: 1 });
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', buttons: 0 });
      let completed = false;
      for (let i = 0; i < 1800 * patience; i++) {
        const status = await evaluate(`({ repaired:window.__cg.state.repaired[${id}], busy:window.__cg.state.busy, count:window.__cg.actions.stats().repairs[${id}] })`);
        if (id === 1 && !fountainClick) {
          const phase = await evaluate('window.__cg.fountain.phase');
          if (phase === 'fill' || phase === 'complete') {
            await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: target.x, y: target.y, button: 'left', buttons: 1, clickCount: 1 });
            await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: target.x, y: target.y, button: 'left', buttons: 0 });
            fountainClick = { phase, repairsAfterClick: await evaluate('window.__cg.actions.stats().repairs[1]') };
          }
        }
        if (status.count > 0 && status.repaired && !status.busy) { completed = true; break; }
        await delay(100);
      }
      if (!completed) throw new Error(`Interact click did not complete repair ${id}: ${JSON.stringify(await evaluate(`({ target: ${JSON.stringify(target)}, elementAtTarget: (() => { const e = document.elementFromPoint(${target.x}, ${target.y}); return e ? e.tagName + "." + e.className : null; })(), label: document.querySelector(".hover-label").textContent, mode: window.__cg.state.mode, busy: window.__cg.state.busy, repaired: window.__cg.state.repaired, stats: window.__cg.actions.stats(), waveRadius: window.__cg.state.waveRadius, tiko: { action: window.__cg.tiko.currentAction(), position: window.__cg.tiko.root.position.toArray() }, errors: window.__cg.errors, size: [innerWidth, innerHeight] })`))}`);
    }
    const result = await evaluate('({ fountain:{ history:window.__cg.fountain.history, level:window.__cg.fountain.level }, repaired:window.__cg.state.repaired, stats:window.__cg.actions.stats(), finale:window.__cg.state.finaleDone, radius:window.__cg.state.waveRadius[3], errors:window.__cg.errors, finalePetals:window.__cg.effects.petals.count() })');
    const finaleShot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm3-interact-finale.png'), Buffer.from(finaleShot.data, 'base64'));
    if (JSON.stringify(result.repaired) !== '[true,true,true]' || JSON.stringify(result.stats.repairs) !== '[1,1,1]' || !result.finale || Math.abs(result.radius - 40) > 0.02 || result.errors.length || !fountainClick || fountainClick.repairsAfterClick !== 1 || JSON.stringify(result.fountain.history) !== '["spray","fill","complete","done"]') throw new Error(`Interact acceptance check failed: ${JSON.stringify({ result, fountainClick })}`);
    result.fountainClick = fountainClick;
    let t2Critters = null;
    if (process.env.CG_T2_03 === '1') {
      const clickCritter = async (id, expectedLabel) => {
        const candidates = await evaluate(`(() => { const item=window.__cg.critters.interactables.find(x=>x.id==='${id}'), root=item.root, result=[], Vector3=window.__cg.camera.position.constructor, Matrix4=root.matrix.constructor; root.updateMatrixWorld(true); root.traverse(object=>{if(!object.isMesh)return; const attr=object.geometry.attributes.position; if(!attr)return; const count=object.isInstancedMesh?Math.min(object.count,6):1; for(let instance=0;instance<count;instance++){const matrix=new Matrix4(); if(object.isInstancedMesh)object.getMatrixAt(instance,matrix); const stride=Math.max(1,Math.floor(attr.count/30)); for(let i=0;i<attr.count;i+=stride){const point=new Vector3().fromBufferAttribute(attr,i); if(object.isInstancedMesh)point.applyMatrix4(matrix); object.localToWorld(point); point.project(window.__cg.camera); if(Math.abs(point.x)<.98&&Math.abs(point.y)<.98&&point.z<1)result.push({x:(point.x+1)*innerWidth/2,y:(1-point.y)*innerHeight/2});}}}); return result; })()`);
        for (const point of candidates) {
          await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: point.x, y: point.y }); await delay(70);
          if (await evaluate(`document.querySelector('.hover-label').textContent`) !== expectedLabel) continue;
          await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: point.x, y: point.y, button: 'left', buttons: 1, clickCount: 1 });
          await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: point.x, y: point.y, button: 'left', buttons: 0 });
          return point;
        }
        throw new Error(`Could not click ${expectedLabel}; projected candidates: ${candidates.length}`);
      };
      const flowerPoint = await clickCritter('flower-patch', 'Flower Patch');
      await delay(250);
      const flowerResult = await evaluate('({ petals:window.__cg.effects.flowerPetals.count(), scale:window.__cg.critters.flowerPatch.scale.y })');
      if (flowerResult.petals !== 1 || flowerResult.scale <= 1) throw new Error(`Flower patch response failed: ${JSON.stringify(flowerResult)}`);
      const birdPoint = await clickCritter('bird', 'Resting Bird');
      if (!(await evaluate('window.__cg.critters.birdFlying'))) throw new Error('Bird did not start its flight loop.');
      let birdReturned = false;
      for (let i = 0; i < 800 * patience; i++) { if (!(await evaluate('window.__cg.critters.birdFlying'))) { birdReturned = true; break; } await delay(100); }
      if (!birdReturned) throw new Error('Bird did not return to its perch.');
      const lanternPoint = await clickCritter('lantern', 'Garden Lantern');
      if (!(await evaluate('window.__cg.critters.lanternOn'))) throw new Error('Lantern did not turn on.');
      await cdp('Input.dispatchMouseEvent', { type: 'mouseMoved', x: lanternPoint.x, y: lanternPoint.y });
      await cdp('Input.dispatchMouseEvent', { type: 'mousePressed', x: lanternPoint.x, y: lanternPoint.y, button: 'left', buttons: 1, clickCount: 1 });
      await cdp('Input.dispatchMouseEvent', { type: 'mouseReleased', x: lanternPoint.x, y: lanternPoint.y, button: 'left', buttons: 0 });
      if (await evaluate('window.__cg.critters.lanternOn')) throw new Error('Lantern did not turn off on the second click.');
      const bloom = await evaluate('window.__cg.critters.flowerBloom');
      if (!bloom) throw new Error('Restoration flowers do not use GARDEN_BLOOM.');
      t2Critters = { flowerPoint, flowerResult, flowerBloom: bloom, birdPoint, birdReturned, lanternPoint, lanternToggled: true };
    }
    await evaluate(`document.querySelector('.reset').click()`);
    await delay(250);
    const reset = await evaluate('({ fountain:{ phase:window.__cg.fountain.phase, level:window.__cg.fountain.level, spray:window.__cg.fountain.spray, ring:window.__cg.fountain.ring }, repaired:window.__cg.state.repaired, radius:window.__cg.state.waveRadius, life:window.__cg.state.life, busy:window.__cg.state.busy, finale:window.__cg.state.finaleDone })');
    if (JSON.stringify(reset.repaired) !== '[false,false,false]' || reset.radius.some(Boolean) || reset.life.some(Boolean) || reset.busy || reset.finale || reset.fountain.phase !== 'frozen' || reset.fountain.level || reset.fountain.spray || reset.fountain.ring) throw new Error(`resetWorld check failed: ${JSON.stringify(reset)}`);
    m3Interact = { beforeDrag, afterDrag, order, result, reset, viewport, t2Critters };
  }
  let m3Story = null;
  if (process.env.CG_M3_STORY === '1') {
    await cdp('Page.navigate', { url: `${new URL(baseUrl).origin}/?mode=story&autostart=1&ui=0` });
    let storyReady = false;
    for (let i = 0; i < 100; i++) { storyReady = await evaluate('Boolean(window.__cg?.ready)'); if (storyReady) break; await delay(100); }
    if (!storyReady) throw new Error('Story page did not become ready.');
    let handoverReady = false;
    for (let i = 0; i < 300 * patience; i++) {
      const status = await evaluate('({ elapsed:window.__cg.story.elapsed, mode:window.__cg.state.mode, active:window.__cg.state.storyPlaying })');
      if (status.elapsed > 2 && status.active) { handoverReady = true; break; }
      await delay(100);
    }
    if (!handoverReady) throw new Error('Story did not begin for hand-over check.');
    const openingSad = await evaluate('window.__cg.tiko.morphValue(\'Sad\')');
    if (openingSad < 0.25) throw new Error(`Story opening did not show Tiko as Sad: ${openingSad}`);
    const establishingShot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm3-story-establishing.png'), Buffer.from(establishingShot.data, 'base64'));
    // Read, switch and re-read in one page task (no Story frame can slip in between), then compare after two
    // Explore frames so the first OrbitControls updates are included.
    const handover = await evaluate(`new Promise((resolve) => { const before = window.__cg.camera.position.toArray(); document.querySelector('[data-mode="explore"]').click(); requestAnimationFrame(() => requestAnimationFrame(() => resolve({ before, after: window.__cg.camera.position.toArray() }))); })`);
    const cameraBeforeHandover = handover.before;
    const cameraAfterHandover = handover.after;
    const handoverDelta = Math.hypot(...cameraAfterHandover.map((v, i) => v - cameraBeforeHandover[i]));
    if (handoverDelta > 0.08 || (await evaluate('window.__cg.state.mode')) !== 'explore') throw new Error(`Story hand-over jumped: ${handoverDelta}`);
    await evaluate(`(() => { const controls=window.__cg.controls; controls.target.set(50,12,0); window.__cg.camera.position.set(65,20,0); controls.update(); })()`);
    // Wait for real frames, not wall time: the target clamp runs after controls.update(), so the distance
    // clamp only lands on the following frame (a fixed 500 ms was too short under load).
    await delay(500);
    await evaluate('new Promise((resolve) => { let n = 0; const tick = () => (++n >= 4 ? resolve() : requestAnimationFrame(tick)); requestAnimationFrame(tick); })');
    const bounds = await evaluate('({ target:window.__cg.controls.target.toArray(), distance:window.__cg.controls.getDistance(), polar:window.__cg.controls.getPolarAngle() })');
    if (Math.hypot(bounds.target[0], bounds.target[2]) > 10.01 || bounds.target[1] > 6.01 || bounds.distance > 42.01 || bounds.distance < 5.99 || bounds.polar > 1.451) throw new Error(`Explore bounds check failed: ${JSON.stringify(bounds)}`);
    await evaluate(`document.querySelector('[data-mode="story"]').click()`);
    let firstChapterCard = null;
    for (let i = 0; i < 10; i++) {
      firstChapterCard = await evaluate('({ title:document.querySelector(".chapter-card span").textContent, shown:document.querySelector(".chapter-card").classList.contains("shown") })');
      if (firstChapterCard.shown) break;
      await delay(100);
    }
    if (!firstChapterCard.shown || firstChapterCard.title !== 'I · The Frozen Garden') throw new Error(`Chapter card did not appear: ${JSON.stringify(firstChapterCard)}`);
    await evaluate(`document.querySelector('[data-chapter="2"]').click()`);
    const chapterJump = await evaluate('({ chapter:window.__cg.state.chapter, repaired:window.__cg.state.repaired, life:window.__cg.state.life, playing:window.__cg.state.storyPlaying })');
    if (chapterJump.chapter !== 3 || JSON.stringify(chapterJump.repaired) !== '[true,false,false]' || JSON.stringify(chapterJump.life) !== '[1,0,0]' || !chapterJump.playing) throw new Error(`Chapter dot jump failed: ${JSON.stringify(chapterJump)}`);
    let fountainPause = null;
    for (let i = 0; i < 3000 * patience; i++) { if ((await evaluate('window.__cg.fountain.phase')) === 'fill') break; await delay(50); }
    await evaluate(`document.querySelector('[data-story="toggle"]').click()`);
    const fillBefore = await evaluate('({ phase:window.__cg.fountain.phase, level:window.__cg.fountain.level, spray:window.__cg.effects.fountainSpray.lifeValue() })');
    await delay(1500);
    const fillAfter = await evaluate('({ phase:window.__cg.fountain.phase, level:window.__cg.fountain.level, spray:window.__cg.effects.fountainSpray.lifeValue() })');
    fountainPause = { fillBefore, fillAfter };
    if (fillBefore.phase !== 'fill' || fillAfter.phase !== 'fill' || fillAfter.level !== fillBefore.level) throw new Error(`Pause did not freeze the fountain fill: ${JSON.stringify(fountainPause)}`);
    await evaluate(`document.querySelector('[data-story="toggle"]').click()`);
    await evaluate(`document.querySelector('[data-chapter="3"]').click()`);
    const fountainJump = await evaluate('({ chapter:window.__cg.state.chapter, phase:window.__cg.fountain.phase, level:window.__cg.fountain.level, spray:window.__cg.fountain.spray, ring:window.__cg.fountain.ring, glow:window.__cg.fountain.glow, history:window.__cg.fountain.history })');
    if (fountainJump.chapter !== 4 || fountainJump.phase !== 'done' || fountainJump.level !== 1 || fountainJump.spray !== 1 || fountainJump.ring || fountainJump.glow || fountainJump.history.length) throw new Error(`Chapter jump past the fountain did not show the finished basin: ${JSON.stringify(fountainJump)}`);
    await evaluate(`document.querySelector('[data-story="restart"]').click()`);
    const chapterReset = await evaluate('({ chapter:window.__cg.state.chapter, repaired:window.__cg.state.repaired, playing:window.__cg.state.storyPlaying })');
    if (chapterReset.chapter !== 1 || chapterReset.repaired.some(Boolean) || !chapterReset.playing) throw new Error(`Story restart after chapter jump failed: ${JSON.stringify(chapterReset)}`);
    let pausedCheck = false;
    for (let i = 0; i < 500 * patience; i++) {
      const chapter = await evaluate('window.__cg.state.chapter');
      if (chapter >= 1 && (await evaluate('window.__cg.story.elapsed')) > 5) { pausedCheck = true; break; }
      await delay(100);
    }
    if (!pausedCheck) throw new Error('Story failed to reach the pause check.');
    await evaluate(`document.querySelector('[data-story="toggle"]').click()`);
    const pauseBefore = await evaluate('({ elapsed:window.__cg.story.elapsed, mixer:window.__cg.tiko.mixer.time })');
    await delay(1600);
    const pauseAfter = await evaluate('({ elapsed:window.__cg.story.elapsed, mixer:window.__cg.tiko.mixer.time })');
    if (Math.abs(pauseAfter.elapsed - pauseBefore.elapsed) > 0.001 || Math.abs(pauseAfter.mixer - pauseBefore.mixer) > 0.001) throw new Error(`Pause did not freeze story and Tiko: ${JSON.stringify({ pauseBefore, pauseAfter })}`);
    await evaluate(`document.querySelector('[data-story="toggle"]').click()`);
    await evaluate(`document.querySelector('[data-story="restart"]').click()`);
    // Record story time, chapter and camera position every frame (preallocated buffer) for the full run.
    await evaluate(`(() => { const max = 40000, rec = window.__cg.__camRec = { n: 0, data: new Float32Array(max * 5), chapterStart: {}, walking: 0, walkingInFrame: 0, ch1: 0, ch1InFrame: 0 }; const cam = window.__cg.camera, st = window.__cg.state, story = window.__cg.story, tiko = window.__cg.tiko; const head = cam.position.clone(), feet = cam.position.clone(); const tick = () => { if (st.mode !== 'story') { rec.end = story.elapsed; return; } if (!(st.chapter in rec.chapterStart)) rec.chapterStart[st.chapter] = story.elapsed; if (rec.n < max) { const i = rec.n++ * 5; rec.data[i] = story.elapsed; rec.data[i + 1] = st.chapter; rec.data[i + 2] = cam.position.x; rec.data[i + 3] = cam.position.y; rec.data[i + 4] = cam.position.z; } { const r = tiko.root.position; head.set(r.x, r.y + 1.6, r.z).project(cam); feet.set(r.x, r.y, r.z).project(cam); const inFrame = Math.abs(head.x) <= 1 && Math.abs(head.y) <= 1 && Math.abs(feet.x) <= 1 && Math.abs(feet.y) <= 1 ? 1 : 0; if (tiko.currentAction() === 'Walking') { rec.walking++; rec.walkingInFrame += inFrame; } if (st.chapter === 1) { rec.ch1++; rec.ch1InFrame += inFrame; } } requestAnimationFrame(tick); }; requestAnimationFrame(tick); })()`);
    const restartState = await evaluate('({ elapsed:window.__cg.story.elapsed, playing:window.__cg.state.storyPlaying, chapter:window.__cg.state.chapter, repaired:window.__cg.state.repaired, radius:window.__cg.state.waveRadius, life:window.__cg.state.life })');
    if (!restartState.playing || restartState.chapter !== 1 || JSON.stringify(restartState.repaired) !== '[false,false,false]' || restartState.radius.some(Boolean) || restartState.life.some(Boolean)) throw new Error(`Restart did not reset the frozen story: ${JSON.stringify(restartState)}`);
    let storyComplete = false;
    let closingCardSeen = false;
    for (let i = 0; i < 5000 * patience; i++) {
      const status = await evaluate('({ mode:window.__cg.state.mode, playing:window.__cg.state.storyPlaying, chapter:window.__cg.state.chapter, elapsed:window.__cg.story.elapsed, errors:window.__cg.errors })');
      if (await evaluate('document.querySelector(".chapter-card span").textContent') === 'The garden remembers.') closingCardSeen = true;
      if (!status.playing && status.mode === 'explore' && status.chapter === 4) { storyComplete = true; break; }
      if (status.errors.length) throw new Error(`Story browser errors: ${JSON.stringify(status.errors)}`);
      await delay(100);
    }
    const storyStatus = await evaluate('({ mode:window.__cg.state.mode, playing:window.__cg.state.storyPlaying, chapter:window.__cg.state.chapter, elapsed:window.__cg.story.elapsed, repaired:window.__cg.state.repaired, finale:window.__cg.state.finaleDone, errors:window.__cg.errors })');
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm3-story-ending.png'), Buffer.from(shot.data, 'base64'));
    if (!storyComplete || storyStatus.elapsed < 90 || storyStatus.elapsed > 130 || JSON.stringify(storyStatus.repaired) !== '[true,true,true]' || !storyStatus.finale || storyStatus.errors.length || !closingCardSeen || JSON.stringify(await evaluate('window.__cg.fountain.history')) !== '["spray","fill","complete","done"]') throw new Error(`A-07 story check failed: ${JSON.stringify({ storyStatus, closingCardSeen })}`);
    // STATUS #12: across all of chapter 4 (greenhouse beat and finale), sampled every 0.1 s, the camera
    // must stay below the roof line (y < 2.8) whenever it is over the greenhouse footprint (x -2.1..3.1, z 5.55..9.45).
    const greenhouseCamera = await evaluate(`(() => { const rec = window.__cg.__camRec, d = rec.data, start = rec.chapterStart[4]; const samples = []; let j = 0; for (let t = start; t <= rec.end + 1e-6; t += 0.1) { while (j + 1 < rec.n && d[(j + 1) * 5] <= t) j++; const i = j * 5; const p = [d[i + 2], d[i + 3], d[i + 4]]; const inside = p[0] > -2.1 && p[0] < 3.1 && p[2] > 5.55 && p[2] < 9.45; samples.push({ t: +(t - start).toFixed(1), p: p.map((v) => +v.toFixed(2)), inside, ok: !inside || p[1] < 2.8 }); } const inside = samples.filter((s) => s.inside); return { chapterStart: rec.chapterStart, frames: rec.n, samples: samples.length, insideSamples: inside.length, maxInsideY: inside.length ? Math.max(...inside.map((s) => s.p[1])) : null, bad: samples.filter((s) => !s.ok), walkingFrames: rec.walking, walkingInFramePct: rec.walking ? +(100 * rec.walkingInFrame / rec.walking).toFixed(1) : 0, ch1Frames: rec.ch1, ch1InFramePct: rec.ch1 ? +(100 * rec.ch1InFrame / rec.ch1).toFixed(1) : 0 }; })()`);
    if (greenhouseCamera.samples < 100 || greenhouseCamera.bad.length) throw new Error(`Chapter 4 camera went above the greenhouse roof: ${JSON.stringify(greenhouseCamera)}`);
    // Chapter I: Tiko fully in frame for at least 95 % of the chapter.
    if (greenhouseCamera.ch1Frames < 50 || greenhouseCamera.ch1InFramePct < 95) throw new Error(`Tiko left the frame in chapter I: ${JSON.stringify({ ch1Frames: greenhouseCamera.ch1Frames, ch1InFramePct: greenhouseCamera.ch1InFramePct })}`);
    // Story framing: Tiko must be fully in frame (head and feet on screen) while he walks.
    if (greenhouseCamera.walkingFrames < 50 || greenhouseCamera.walkingInFramePct < 95) throw new Error(`Tiko left the frame while walking in Story: ${JSON.stringify({ walkingFrames: greenhouseCamera.walkingFrames, walkingInFramePct: greenhouseCamera.walkingInFramePct })}`);
    m3Story = { fountainPause, fountainJump, fountainHistory: await evaluate('window.__cg.fountain.history'), handoverDelta, bounds, chapterJump, chapterReset, pauseBefore, pauseAfter, restartState, firstChapterCard, openingSad, closingCardSeen, greenhouseCamera, result: storyStatus };
  }
  if (process.env.CG_M2_ACTION !== 'sequence' && !m3Interact && !m3Story) await delay(30000);
  let t2Quality = null;
  if (process.env.CG_T2_06 === '1') {
    t2Quality = await evaluate('({ low:window.__cg.quality.low, averageFrameTime:window.__cg.quality.averageFrameTime, grassCount:window.__cg.vegetation.grass.count, pixelRatio:window.__cg.info().pixelRatio })');
    if (!t2Quality.low || t2Quality.grassCount !== 2500 || t2Quality.pixelRatio > 1) throw new Error(`Automatic quality drop failed: ${JSON.stringify(t2Quality)}`);
  }
  await cdp('Emulation.setDeviceMetricsOverride', { width: 1366, height: 768, deviceScaleFactor: 1, mobile: false });
  await delay(2200);
  const stateErrors = await evaluate('window.__cg.errors');
  const info = await evaluate('window.__cg.info()');
  const actor = await evaluate(`({ height: window.__cg.tiko?.root.userData.modelHeight, idleRunning: window.__cg.tiko?.actions.get('Idle')?.isRunning(), danceRunning: window.__cg.tiko?.actions.get('Dance')?.isRunning(), mixerTime: window.__cg.tiko?.mixer.time, castsShadow: (() => { let count=0; window.__cg.tiko?.root.traverse(o=>{if(o.isMesh&&o.castShadow)count++}); return count; })() })`);
  const webgl = await evaluate(`(() => { const c=document.createElement('canvas'); const g=c.getContext('webgl2')||c.getContext('webgl'); return g ? g.getParameter(g.VERSION) : 'unavailable'; })()`);
  const origin = new URL(baseUrl).origin;
  const parameterUrl = `${origin}/?mode=interact&repaired=101&autostart=1&ui=0&cam=12,10,12`;
  await cdp('Page.navigate', { url: parameterUrl });
  let parameterReady = false;
  for (let i = 0; i < 100; i++) { parameterReady = await evaluate('Boolean(window.__cg?.ready)'); if (parameterReady) break; await delay(100); }
  const parameterState = await evaluate(`({ fountain: { phase: window.__cg?.fountain.phase, level: window.__cg?.fountain.level }, mode: window.__cg?.state.mode, repaired: window.__cg?.state.repaired, camera: window.__cg?.camera.position.toArray(), autostart: document.querySelector('.loading')?.classList.contains('hidden'), uiHidden: document.querySelector('.overlay')?.hidden })`);
  const parameterErrors = await evaluate('window.__cg?.errors ?? []');
  const expectedCamera = JSON.stringify(parameterState.camera?.map((n) => Math.round(n * 100) / 100));
  const externalRequests = requests.filter((url) => /^https?:/.test(url) && new URL(url).origin !== origin);
  if (stateErrors?.length || parameterErrors?.length || browserErrors.length || externalRequests.length) throw new Error(`Browser errors or external requests: ${JSON.stringify({ stateErrors, parameterErrors, browserErrors, externalRequests })}`);
  if (!parameterReady || parameterState.mode !== 'interact' || JSON.stringify(parameterState.repaired) !== '[true,false,true]' || expectedCamera !== '[12,10,12]' || !parameterState.autostart || !parameterState.uiHidden || parameterState.fountain.phase !== 'frozen' || parameterState.fountain.level !== 0) {
    throw new Error(`URL parameter check failed: ${JSON.stringify({ parameterReady, parameterState })}`);
  }
  if (Math.abs(actor.height - 1.6) > 0.02 || (!m2Sequence && !actor.idleRunning) || (m2Sequence && !actor.danceRunning) || actor.mixerTime < 5 || actor.castsShadow < 1) throw new Error(`Tiko animation check failed: ${JSON.stringify(actor)}`);
  console.log(JSON.stringify({ ready, info, actor, orbitMoved, m2Repair, m2Sequence, m3Interact, m3Story, m3Ui, t2Quality, webgl, networkRequests: requests.filter((url) => /^https?:/.test(url)), urlParameters: parameterState, screenshots: [`${screenshotPrefix}-01-frozen.png`, `${screenshotPrefix}-02-frozen-1280.png`, `${screenshotPrefix}-03-frozen-1920.png`, `${screenshotPrefix}-04-ui-1280.png`, `${screenshotPrefix}-05-ui-1920.png`, ...(m2Repair ? ['m2-06-windmill-wave.png', 'm2-07-windmill-restored.png'] : []), ...(m2Sequence ? ['m2-08-finale.png'] : []), ...(m3Interact ? ['m3-interact-finale.png'] : []), ...(m3Story ? ['m3-story-ending.png', 'm3-story-establishing.png'] : []), ...(m3Ui ? ['m3-00-loading.png'] : [])] }, null, 2));
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
  await Promise.race([new Promise((resolve) => browser.once('exit', resolve)), delay(1500)]);
  try { await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  catch (error) { console.warn(`Could not remove temporary Chrome profile ${profile}: ${error.message}`); }
}
