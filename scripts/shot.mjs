// Headless screenshot helper (same Chrome/CDP approach as smoke.mjs, without the acceptance checks).
// Usage: node scripts/shot.mjs <url> <output.png> [waitMs=4000] [jsExpression] [width=1366] [height=768]
// The optional expression runs in the page once window.__cg.ready is true; the shot is taken waitMs later.
// An expression starting with @ is read from that file (e.g. @checks/motion.js).
// CG_SHOT_CLICK=<css selector>: once ready, click that element with a real (trusted) mouse event first, e.g. the
// Begin button, so the page gets a user gesture (needed to start audio). Headless Chrome runs with --mute-audio.
// CG_SHOT_RESIZE=<W>x<H>: switch the viewport to that size after the expression (see below).
// Prints JSON: { info: __cg.info(), errors, eval } and exits 1 on any console/shader/WebGL error.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import os from 'node:os';
import path from 'node:path';

const [url, outFile, waitArg, expressionArg, widthArg, heightArg] = process.argv.slice(2);
const expression = expressionArg?.startsWith('@') ? await readFile(expressionArg.slice(1), 'utf8') : expressionArg;
if (!url || !outFile) { console.error('usage: node scripts/shot.mjs <url> <output.png> [waitMs] [js] [width] [height]'); process.exit(2); }
const waitMs = Number(waitArg ?? 4000);
const width = Number(widthArg ?? 1366), height = Number(heightArg ?? 768);
const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(path.join(os.tmpdir(), 'cg-shot-'));
const browser = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--use-angle=swiftshader',
  '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--mute-audio', '--disable-background-networking',
  '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore', windowsHide: true });

let socket;
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]); }
    catch { await delay(100); }
  }
  if (!port) throw new Error('Chrome did not open its DevTools port.');
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    target = (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())).find((item) => item.type === 'page');
    if (!target) await delay(100);
  }
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  let nextId = 0;
  const pending = new Map();
  const browserErrors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') browserErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Log.entryAdded' && (message.params.entry.level === 'error' || (message.params.entry.level === 'warning' && /WebGL|THREE/i.test(message.params.entry.text)))) browserErrors.push(message.params.entry.text.slice(0, 600));
    if (message.method === 'Runtime.consoleAPICalled' && ['error', 'warning'].includes(message.params.type)) browserErrors.push(`console.${message.params.type}: ` + message.params.args.map((arg) => arg.value ?? arg.description).join(' ').slice(0, 1500));
  });
  const cdp = (method, params = {}) => new Promise((resolve, reject) => {
    const id = ++nextId;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async (code) => {
    const result = await cdp('Runtime.evaluate', { expression: code, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  await Promise.all([cdp('Page.enable'), cdp('Runtime.enable'), cdp('Log.enable')]);
  await cdp('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  await cdp('Page.navigate', { url });
  let ready = false;
  for (let i = 0; i < 300 && !ready; i++) { await delay(100); ready = await evaluate('Boolean(window.__cg?.ready)').catch(() => false); }
  if (!ready) throw new Error(`window.__cg.ready never became true: ${JSON.stringify({ browserErrors, page: await evaluate("({ href: location.href, cg: typeof window.__cg, errors: window.__cg?.errors, vis: document.visibilityState })").catch(String) })}`);
  if (process.env.CG_SHOT_CLICK) {
    const box = await evaluate(`(() => { const r = document.querySelector(${JSON.stringify(process.env.CG_SHOT_CLICK)})?.getBoundingClientRect(); return r ? { x: r.x + r.width / 2, y: r.y + r.height / 2 } : null; })()`);
    if (!box) throw new Error(`CG_SHOT_CLICK: no element ${process.env.CG_SHOT_CLICK}`);
    await cdp("Input.dispatchMouseEvent", { type: "mouseMoved", x: box.x, y: box.y });
    await cdp("Input.dispatchMouseEvent", { type: "mousePressed", x: box.x, y: box.y, button: "left", buttons: 1, clickCount: 1 });
    await cdp("Input.dispatchMouseEvent", { type: "mouseReleased", x: box.x, y: box.y, button: "left", buttons: 0, clickCount: 1 });
    await delay(300);
  }
  const evalResult = expression ? await evaluate(expression) : null;
  // CG_SHOT_RESIZE=WxH: after the expression, switch the viewport to this size before waiting and capturing.
  // Lets a Story or fade-in run at a small, fast size and the still be captured at e.g. 2560x1440.
  if (process.env.CG_SHOT_RESIZE) {
    const [w, h] = process.env.CG_SHOT_RESIZE.split('x').map(Number);
    await cdp('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile: false });
  }
  await delay(waitMs);
  const shot = await cdp('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
  await mkdir(path.dirname(path.resolve(outFile)), { recursive: true });
  await writeFile(path.resolve(outFile), Buffer.from(shot.data, 'base64'));
  const info = await evaluate('window.__cg.info()');
  const errors = [...await evaluate('window.__cg.errors'), ...browserErrors];
  console.log(JSON.stringify({ file: outFile, info, errors, eval: evalResult }));
  if (errors.length) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
  await Promise.race([new Promise((resolve) => browser.once('exit', resolve)), delay(1500)]);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
