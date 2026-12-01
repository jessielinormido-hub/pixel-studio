// Renders every creatives/**/manifest.json folder that is new or changed. Written by the Virtual AI Office.
import { chromium } from 'playwright';
import { execSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
const root = 'creatives', before = process.env.BEFORE || '', after = process.env.AFTER || 'HEAD';
let changed = [];
if (before && !/^0+$/.test(before)) {
  try { changed = execSync(`git diff --name-only ${before} ${after}`).toString().split('\n').filter(Boolean); } catch (e) { console.log('No diff available, rendering new folders only.'); }
}
const folders = [];
const walk = d => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory() && e.name !== 'renders') walk(p); else if (e.name === 'manifest.json') folders.push(d); } };
if (fs.existsSync(root)) walk(root);
const touched = d => changed.some(f => f.startsWith(d + '/') && !f.includes('/renders/') && !f.endsWith('/done.json'));
const todo = folders.filter(d => !fs.existsSync(path.join(d, 'done.json')) || touched(d));
if (!todo.length) { console.log('Nothing to render.'); process.exit(0); }
const browser = await chromium.launch();
for (const d of todo) {
  const m = JSON.parse(fs.readFileSync(path.join(d, 'manifest.json'), 'utf8'));
  const out = path.join(d, 'renders'); fs.mkdirSync(out, { recursive: true });
  const files = [], errors = [];
  for (const it of m.items || []) {
    const w = Math.max(100, Math.min(4000, Number(it.width) || 1080)), h = Math.max(100, Math.min(4000, Number(it.height) || 1080));
    const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    try {
      await page.goto('file://' + path.resolve(d, it.file), { waitUntil: 'networkidle', timeout: 45000 });
      await page.evaluate(() => document.fonts && document.fonts.ready);
      await page.waitForTimeout(400);
      const png = path.join(out, it.file.replace(/\.html?$/i, '') + '.png');
      await page.screenshot({ path: png, clip: { x: 0, y: 0, width: w, height: h } });
      files.push({ name: it.name, file: path.relative(d, png).split(path.sep).join('/'), width: w, height: h });
    } catch (e) { errors.push(it.file + ': ' + e.message); }
    await page.close();
  }
  fs.writeFileSync(path.join(d, 'done.json'), JSON.stringify({ files, errors, error: files.length ? '' : (errors.join('; ') || 'Nothing was rendered'), renderedAt: new Date().toISOString(), commit: after }, null, 2));
  console.log(`${d}: ${files.length} rendered, ${errors.length} errors`);
}
await browser.close();
