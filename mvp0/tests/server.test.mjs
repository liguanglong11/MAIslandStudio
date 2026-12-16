import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { openDatabase } from '../src/db.mjs';
import { seedIfEmpty } from '../src/seed.mjs';
import { createRequestHandler } from '../src/app.mjs';

let db, server, base;
before(async () => {
  db = openDatabase(':memory:'); seedIfEmpty(db);
  server = createServer(createRequestHandler({ db }));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(async () => { await new Promise((resolve) => server.close(resolve)); db.close(); });

const get = async (path) => { const r = await fetch(base + path); return { status: r.status, text: await r.text(), headers: r.headers }; };
const countFrom = (text) => { const m = text.match(/显示 <strong>(\d+)<\/strong>/); return m ? Number(m[1]) : null; };

test('health endpoint and root redirect work over real HTTP', async () => {
  let r = await get('/health');
  assert.equal(r.status, 200); assert.deepEqual(JSON.parse(r.text).counts, { tools: 14, opportunities: 5, relations: 5 });
  const raw = await fetch(base + '/', { redirect: 'manual' }); assert.equal(raw.status, 302); assert.equal(raw.headers.get('location'), '/tools');
});

test('tool list actually renders all items and search by name/keyword narrows live data', async () => {
  let r = await get('/tools'); assert.equal(r.status, 200); assert.equal(countFrom(r.text), 14);
  assert.match(r.text, /Visual Studio Code/); assert.match(r.text, /Obsidian/); assert.match(r.text, /Excalidraw/);
  r = await get('/tools?q=Obsidian'); assert.equal(countFrom(r.text), 1); assert.match(r.text, /Obsidian/); assert.doesNotMatch(r.text, /Visual Studio Code/);
  r = await get('/tools?q=Notebook'); assert.ok(countFrom(r.text) >= 1); assert.match(r.text, /JupyterLab/);
  r = await get('/tools?q=' + encodeURIComponent('压缩')); assert.match(r.text, /7-Zip/);
});

test('category and tag filters act on data (including combined filter)', async () => {
  let r = await get('/tools?category=' + encodeURIComponent('媒体工具'));
  assert.equal(countFrom(r.text), 3); assert.match(r.text, /OBS Studio/); assert.match(r.text, /Audacity/); assert.match(r.text, /VLC media player/); assert.doesNotMatch(r.text, /PostgreSQL/);
  r = await get('/tools?tag=' + encodeURIComponent('开源')); assert.equal(countFrom(r.text), 11);
  r = await get('/tools?category=' + encodeURIComponent('开发工具') + '&tag=' + encodeURIComponent('开源')); assert.equal(countFrom(r.text), 2); assert.match(r.text, /Git/); assert.match(r.text, /Python/); assert.doesNotMatch(r.text, /Visual Studio Code/);
});

test('tool detail page renders source fields, link status, and linked Opportunity', async () => {
  const r = await get('/tools/excalidraw'); assert.equal(r.status, 200);
  assert.match(r.text, /Excalidraw/); assert.match(r.text, /https:\/\/excalidraw\.com\//); assert.match(r.text, /官方来源|来源链接/); assert.match(r.text, /官方网站/); assert.match(r.text, /Excalidraw Whiteboard/); assert.match(r.text, /已访问核验/); assert.match(r.text, /关联需求机会/); assert.match(r.text, /Self hosting Excalidraw|在内网或自有环境部署 Excalidraw/);
  const r2 = await get('/opportunities/opp-excalidraw-selfhost'); assert.equal(r2.status, 200); assert.match(r2.text, /github\.com\/excalidraw\/excalidraw\/issues\/1772/); assert.match(r2.text, /Excalidraw/);
});

test('opportunity pages and search are live; 404 path is handled', async () => {
  let r = await get('/opportunities'); assert.equal(r.status, 200); assert.match(r.text, /Variable inspector|变量/); assert.match(r.text, /预览卡顿|Preview Stutter/);
  r = await get('/opportunities?q=' + encodeURIComponent('变量')); assert.match(r.text, /JupyterLab/); assert.match(r.text, /显示 <strong>1<\/strong>/);
  r = await get('/import'); assert.equal(r.status, 200); assert.match(r.text, /node mvp0\/import\.mjs/);
  r = await get('/tools/does-not-exist'); assert.equal(r.status, 404); assert.match(r.text, /没有找到这个页面/);
});

test('HTML escaping blocks markup from search input from becoming live markup', async () => {
  const r = await get('/tools?q=' + encodeURIComponent('<script>alert(1)</script>'));
  assert.equal(r.status, 200); assert.ok(!r.text.includes('<script>alert(1)</script>')); assert.ok(r.text.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});
