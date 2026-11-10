import { spawn } from 'node:child_process';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';

const baseUrl = process.env.CG_URL ?? 'http://127.0.0.1:4173/?ui=0';
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await import('node:fs/promises').then(({ mkdtemp }) => mkdtemp(path.join(os.tmpdir(), 'cg-smoke-')));
const output = path.resolve('reports/screens');
const screenshotPrefix = process.env.CG_M2_ACTION ? 'm2' : 'm1';
await mkdir(output, { recursive: true });
const browser = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-background-networking',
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
      if (message.error) request.reject(new Error(message.error.message));
      else request.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') browserErrors.push({
      text: message.params.exceptionDetails.text,
      stack: message.params.exceptionDetails.stackTrace?.callFrames?.slice(0, 6),
    });
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') browserErrors.push(message.params.entry.text);
    if (message.method === 'Network.requestWillBeSent') requests.push(message.params.request.url);
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  await Promise.all([cdp('Page.enable'), cdp('Runtime.enable'), cdp('Log.enable'), cdp('Network.enable')]);
  await cdp('Page.navigate', { url: baseUrl });
  await delay(1800);
  const evaluate = async (expression) => {
    const result = await cdp('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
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
  await evaluate(`document.querySelector('.loading button')?.click()`);
  await delay(800);

  for (const [name, width, height] of [[`${screenshotPrefix}-01-frozen.png`, 1366, 768], [`${screenshotPrefix}-02-frozen-1280.png`, 1280, 720], [`${screenshotPrefix}-03-frozen-1920.png`, 1920, 1080]]) {
    await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await delay(100);
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, name), Buffer.from(shot.data, 'base64'));
  }
  await evaluate(`document.querySelector('.overlay').hidden = false`);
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
    for (let i = 0; i < 500; i++) {
      const sample = await evaluate(`({ done: window.__cg.__repairDone, error: window.__cg.__repairError, radius: window.__cg.state.waveRadius[0] })`);
      if (!waveShot && sample.radius > 1.5 && sample.radius < 8.5) {
        const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
        await writeFile(path.join(output, 'm2-06-windmill-wave.png'), Buffer.from(shot.data, 'base64'));
        waveShot = true;
      }
      if (sample.error || sample.done) break;
      await delay(120);
    }
    m2Repair = await evaluate(`({ done: window.__cg.__repairDone, error: window.__cg.__repairError, state: { repaired: window.__cg.state.repaired, busy: window.__cg.state.busy, life: window.__cg.state.life[0], radius: window.__cg.state.waveRadius[0], glow: window.__cg.state.waveGlow[0] }, actor: { position: window.__cg.tiko.root.position.toArray(), idle: window.__cg.tiko.actions.get('Idle').isRunning(), playCounts: window.__cg.tiko.playCounts }, sparks: window.__cg.effects.sparks.count(), actionStats: window.__cg.actions.stats(), gears: window.__cg.machines.windmill.userData.gearSpeeds, hubRotation: window.__cg.machines.windmill.userData.hub.rotation.z })`);
    const expected = m2Repair.gears;
    if (!waveShot || !m2Repair.done || m2Repair.error || !m2Repair.state.repaired[0] || m2Repair.state.busy || m2Repair.state.life < 0.98 || Math.abs(m2Repair.state.radius - 9.5) > 0.02 || Math.abs(expected[1] + expected[0] * 0.5) > 0.001 || Math.abs(expected[2] + expected[1] * 3) > 0.001 || Math.hypot(m2Repair.actor.position[0] + 5.6, m2Repair.actor.position[2] + 1.6) > 0.1 || m2Repair.actor.playCounts.Punch !== 2 || m2Repair.sparks !== 2) {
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
    await evaluate(`(() => { window.__cg.__sequenceDone=false; window.__cg.__sequenceOrder=[]; window.__cg.__sequenceError=null; (async()=>{for(const id of [2,0,1]){const ok=await window.__cg.actions.repair(id);if(!ok)throw new Error('repair '+id+' returned false');window.__cg.__sequenceOrder.push(id);}window.__cg.__sequenceDone=true;})().catch(e=>{window.__cg.__sequenceError=String(e);window.__cg.errors.push(String(e));}); return 'started'; })()`);
    let complete = false;
    for (let i = 0; i < 1500; i++) {
      const result = await evaluate(`({ done: window.__cg.__sequenceDone, error: window.__cg.__sequenceError })`);
      if (result.error) throw new Error(`Repair sequence failed: ${result.error}`);
      if (result.done) { complete = true; break; }
      await delay(100);
    }
    m2Sequence = await evaluate(`({ done: window.__cg.__sequenceDone, order: window.__cg.__sequenceOrder, error: window.__cg.__sequenceError, state: { repaired: window.__cg.state.repaired, busy: window.__cg.state.busy, finaleDone: window.__cg.state.finaleDone, finaleRadius: window.__cg.state.waveRadius[3] }, stats: window.__cg.actions.stats(), skyRestore: window.__cg.sky.restoreValue() })`);
    const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    await writeFile(path.join(output, 'm2-08-finale.png'), Buffer.from(shot.data, 'base64'));
    if (!complete || !m2Sequence.done || JSON.stringify(m2Sequence.order) !== '[2,0,1]' || JSON.stringify(m2Sequence.state.repaired) !== '[true,true,true]' || m2Sequence.state.busy || !m2Sequence.state.finaleDone || Math.abs(m2Sequence.state.finaleRadius - 40) > 0.02 || m2Sequence.stats.finaleStarts !== 1 || JSON.stringify(m2Sequence.stats.repairs) !== '[1,1,1]' || Math.abs(m2Sequence.skyRestore - 1) > 0.001) {
      throw new Error(`A-06 sequence check failed: ${JSON.stringify(m2Sequence)}`);
    }
  }
  if (process.env.CG_M2_ACTION !== 'sequence') await delay(30000);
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
  const parameterState = await evaluate(`({ mode: window.__cg?.state.mode, repaired: window.__cg?.state.repaired, camera: window.__cg?.camera.position.toArray(), autostart: document.querySelector('.loading')?.classList.contains('hidden'), uiHidden: document.querySelector('.overlay')?.hidden })`);
  const parameterErrors = await evaluate('window.__cg?.errors ?? []');
  const expectedCamera = JSON.stringify(parameterState.camera?.map((n) => Math.round(n * 100) / 100));
  const externalRequests = requests.filter((url) => /^https?:/.test(url) && new URL(url).origin !== origin);
  if (stateErrors?.length || parameterErrors?.length || browserErrors.length || externalRequests.length) throw new Error(`Browser errors or external requests: ${JSON.stringify({ stateErrors, parameterErrors, browserErrors, externalRequests })}`);
  if (!parameterReady || parameterState.mode !== 'interact' || JSON.stringify(parameterState.repaired) !== '[true,false,true]' || expectedCamera !== '[12,10,12]' || !parameterState.autostart || !parameterState.uiHidden) {
    throw new Error(`URL parameter check failed: ${JSON.stringify({ parameterReady, parameterState })}`);
  }
  if (Math.abs(actor.height - 1.6) > 0.02 || (!m2Sequence && !actor.idleRunning) || (m2Sequence && !actor.danceRunning) || actor.mixerTime < 5 || actor.castsShadow < 1) throw new Error(`Tiko animation check failed: ${JSON.stringify(actor)}`);
  console.log(JSON.stringify({ ready, info, actor, orbitMoved, m2Repair, m2Sequence, webgl, networkRequests: requests.filter((url) => /^https?:/.test(url)), urlParameters: parameterState, screenshots: [`${screenshotPrefix}-01-frozen.png`, `${screenshotPrefix}-02-frozen-1280.png`, `${screenshotPrefix}-03-frozen-1920.png`, `${screenshotPrefix}-04-ui-1280.png`, `${screenshotPrefix}-05-ui-1920.png`, ...(m2Repair ? ['m2-06-windmill-wave.png', 'm2-07-windmill-restored.png'] : []), ...(m2Sequence ? ['m2-08-finale.png'] : [])] }, null, 2));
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
