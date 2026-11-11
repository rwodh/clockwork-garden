// Builds docs/report/The_Clockwork_Garden_Report.pdf from docs/report/report.html with headless Chrome
// (Page.printToPDF over the DevTools protocol; no dependencies, same Chrome launch as shot.mjs).
// 1. Converts every reports/screens/final/*.png into docs/report/img/<name>.jpg (1600 px wide, JPEG quality 0.85)
//    when the JPEG is missing or older than the PNG, so the PDF embeds compact JPEGs instead of large PNGs.
// 2. Prints the report: A4, 2 cm margins, backgrounds on, page numbers in the footer.
// 3. Prints the page count and file size.
// Usage: node scripts/report-pdf.mjs        env: CHROME_PATH (default: Windows Chrome path)
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import os from 'node:os';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const screens = path.join(root, 'reports/screens/final');
const reportDir = path.join(root, 'docs/report');
const imgDir = path.join(reportDir, 'img');
const outPdf = path.join(reportDir, 'The_Clockwork_Garden_Report.pdf');
const JPEG_WIDTH = 1600, JPEG_QUALITY = 0.85;
const CM = 1 / 2.54; // inches per centimetre

const chrome = process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const profile = await mkdtemp(path.join(os.tmpdir(), 'cg-report-'));
const browser = spawn(chrome, [
  '--headless=new', '--no-sandbox', '--disable-dev-shm-usage', '--mute-audio', '--disable-background-networking',
  '--allow-file-access-from-files', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: 'ignore', windowsHide: true });

let socket;
try {
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    try { port = Number((await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split(/\r?\n/)[0]); }
    catch { await delay(100); }
  }
  if (!port) throw new Error('Chrome did not open its DevTools port.');
  const version = await fetch(`http://127.0.0.1:${port}/json/version`).then((r) => r.json());
  let target;
  for (let i = 0; i < 100 && !target; i++) {
    target = (await fetch(`http://127.0.0.1:${port}/json/list`).then((r) => r.json())).find((item) => item.type === 'page');
    if (!target) await delay(100);
  }
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.addEventListener('open', resolve, { once: true }); socket.addEventListener('error', reject, { once: true }); });
  let nextId = 0;
  const pending = new Map();
  const pageErrors = [];
  socket.addEventListener('message', ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      const request = pending.get(message.id);
      pending.delete(message.id);
      if (message.error) request.reject(new Error(message.error.message)); else request.resolve(message.result);
    }
    if (message.method === 'Runtime.exceptionThrown') pageErrors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
    if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') pageErrors.push(message.params.entry.text + ' ' + (message.params.entry.url ?? ''));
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

  // 1. PNG -> JPEG (in the page: decode, scale on a canvas, encode).
  await mkdir(imgDir, { recursive: true });
  const pngs = (await readdir(screens).catch(() => [])).filter((name) => name.endsWith('.png')).sort();
  let converted = 0;
  for (const name of pngs) {
    const src = path.join(screens, name);
    const dst = path.join(imgDir, name.replace(/\.png$/, '.jpg'));
    const fresh = await stat(dst).then((d) => d.mtimeMs >= 0 && stat(src).then((s) => d.mtimeMs >= s.mtimeMs)).catch(() => false);
    if (fresh) continue;
    const b64 = (await readFile(src)).toString('base64');
    const jpeg = await evaluate(`(async () => {
      const img = new Image(); img.src = 'data:image/png;base64,${b64}'; await img.decode();
      const w = ${JPEG_WIDTH}, h = Math.round(img.naturalHeight * w / img.naturalWidth);
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/jpeg', ${JPEG_QUALITY}).split(',')[1];
    })()`);
    await writeFile(dst, Buffer.from(jpeg, 'base64'));
    converted++;
  }

  // 2. Print.
  await cdp('Page.navigate', { url: pathToFileURL(path.join(reportDir, 'report.html')).href });
  for (let i = 0; i < 200; i++) {
    await delay(100);
    if (await evaluate(`document.readyState === 'complete' && [...document.images].every((i) => i.complete)`).catch(() => false)) break;
  }
  await evaluate('document.fonts.ready.then(() => true)');
  const broken = await evaluate(`[...document.images].filter((i) => !i.naturalWidth).map((i) => i.getAttribute('src'))`);
  if (broken.length) throw new Error('Images failed to load: ' + broken.join(', '));
  const leftovers = await evaluate(`document.body.innerText.match(/TBD[-A-Z0-9]*/g) || []`);
  if (leftovers.length) console.warn('warning: placeholders left in the report:', [...new Set(leftovers)].join(', '));
  const footer = `<div style="width:100%;font:8.5pt Cambria,Georgia,serif;color:#5a6670;padding:0 2cm;display:flex;justify-content:space-between">
    <span>The Clockwork Garden — final report</span><span><span class="pageNumber"></span> / <span class="totalPages"></span></span></div>`;
  const options = {
    paperWidth: 21 * CM, paperHeight: 29.7 * CM,
    marginTop: 2 * CM, marginBottom: 2 * CM, marginLeft: 2 * CM, marginRight: 2 * CM,
    printBackground: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: footer,
    preferCSSPageSize: false, generateTaggedPDF: true, generateDocumentOutline: true,
  };
  const pdf = await cdp('Page.printToPDF', options).catch(() => {
    delete options.generateTaggedPDF; delete options.generateDocumentOutline;
    return cdp('Page.printToPDF', options);
  });
  const bytes = Buffer.from(pdf.data, 'base64');
  await writeFile(outPdf, bytes);
  const pages = (bytes.toString('latin1').match(/\/Type\s*\/Page(?![s\w])/g) ?? []).length;
  console.log(JSON.stringify({ pdf: path.relative(root, outPdf), pages, bytes: bytes.length, mb: +(bytes.length / 1048576).toFixed(2), jpegsConverted: converted, chrome: version.Browser, pageErrors }));
  if (pageErrors.length) process.exitCode = 1;
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  socket?.close();
  if (browser.exitCode === null) browser.kill();
  await Promise.race([new Promise((resolve) => browser.once('exit', resolve)), delay(1500)]);
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => {});
}
