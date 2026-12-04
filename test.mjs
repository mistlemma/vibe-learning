#!/usr/bin/env node
// 测试：node test.mjs（npm test）。不花额度，不碰真的数据目录。
// 一、函数：解析回答、来源能不能读、claude 的参数、出错归类、首页的缓存。
// 二、服务：在临时目录起一个服务（端口 VL_TEST_PORT，默认 4188），claude 换成一个假的脚本（VIBE_LEARNING_CLAUDE），
//    照 stream-json 的样子吐回答。测 CSP、开新项目（长问题、pendingAsk、开题找的路径要批准）、来源、删除（软删）、资料、
//    回答托管（页面断开照样存、接着看、停止、重试、超时、出错、太多、查资料前的旁白）、命令行 new。
// 最后用无头 Chrome 打开学习页，看 CSP 下页面照样画得出来（找不到 Chrome 就跳过）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import './answer-parse.js';
import { safeDir, approvedSource, sourceDirs, agentArgs, modelFor, limits, extraEnv, errorCode, toolStatus, DENY } from './agent.mjs';
import { homeIndex, cacheStats, HERE } from './render.mjs';

const P = globalThis.VLParse;
const PORT = Number(process.env.VL_TEST_PORT) || 4188;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'vl-test-')));
const HOME = path.join(TMP, 'home');
const ROOT = path.join(TMP, 'data');
const MOCK_LOG = path.join(TMP, 'mock');
for (const d of [HOME, ROOT, MOCK_LOG, path.join(HOME, '.ssh'), path.join(HOME, 'code', 'app')]) fs.mkdirSync(d, { recursive: true });

let passed = 0;
const failed = [];
async function test(name, fn) {
  try { await fn(); passed++; console.log('  ✓ ' + name); } catch (e) { failed.push(name); console.log('  ✗ ' + name + '\n      ' + String(e?.stack || e).split('\n').slice(0, 4).join('\n      ')); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJson = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(v, null, 2)); };
async function until(fn, ms = 8000, what = '条件') {
  const end = Date.now() + ms;
  for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error('等不到：' + what); await sleep(60); }
}

// ---------- 一、函数 ----------
console.log('函数');
await test('parseObject：前后有话、字符串里有括号、跳过数组', () => {
  assert.deepEqual(P.parseObject('好的：\n{"a":"x}{","b":{"c":1}} 完'), { a: 'x}{', b: { c: 1 } });
  assert.equal(P.parseObject('没有 JSON'), null);
  assert.deepEqual(P.parseObject('{坏的} {"ok":true}'), { ok: true });
});
await test('scan：完整的对象和没写完的尾巴', () => {
  const r = P.scan('{"t":"text","md":"a{b"}\n{"t":"view","kind":"dr');
  assert.equal(r.objs.length, 1);
  assert.equal(r.objs[0].md, 'a{b');
  assert.ok(r.tail > 0);
});
await test('repair：补全写到一半的 JSON', () => {
  assert.deepEqual(P.repair('{"t":"text","md":"写到一'), { t: 'text', md: '写到一' });
  assert.equal(P.repair('{"t":"view","steps":[{"say":"a"},{"sa').steps[0].say, 'a');
});
await test('answerBlocks：原文当文字，不认得的 JSON 不存空回答，预测题只认 quiz', () => {
  assert.deepEqual(P.answerBlocks('就一句话'), [{ t: 'text', md: '就一句话' }]);
  assert.deepEqual(P.answerBlocks('{"t":"note","md":"x"}'), []);
  assert.deepEqual(P.answerBlocks('{"t":"view","kind":"nope"}'), []);
  const b = P.answerBlocks('{"t":"fold","kind":"raw","title":"如果……？","md":"会……"}\n{"t":"fold","title":""}');
  assert.deepEqual(b, [{ t: 'fold', kind: 'quiz', title: '如果……？', md: '会……' }]);
});
await test('keepBlocksText：只留写完的块', () => {
  assert.equal(P.keepBlocksText('我先查一下。{"t":"text","md":"a"}\n{"t":"text","md":"写到'), '{"t":"text","md":"a"}\n');
  assert.equal(P.keepBlocksText('只是旁白'), '');
});
await test('svgWords：取图上的字，去重、解码、截断', () => {
  const svg = "<svg><text x='1'>默认网关</text><text><tspan>A &amp; B</tspan></text><text>默认网关</text></svg>";
  assert.equal(P.svgWords(svg), '默认网关；A & B');
  assert.equal(P.svgWords(svg, 3), '默认网…');
});
await test('safeDir：不给根目录、家目录、家目录的上级、密钥目录', () => {
  assert.equal(safeDir('/', HOME), null);
  assert.equal(safeDir(HOME, HOME), null);
  assert.equal(safeDir(path.dirname(HOME), HOME), null);
  assert.equal(safeDir(path.join(HOME, '.ssh'), HOME), null);
  assert.equal(safeDir('relative/dir', HOME), null);
  assert.equal(safeDir(path.join(HOME, 'nope'), HOME), null);
  assert.equal(safeDir(path.join(HOME, 'code', 'app'), HOME), path.join(HOME, 'code', 'app'));
  assert.equal(safeDir('~/code', HOME), path.join(HOME, 'code'));
  fs.symlinkSync(path.join(HOME, '.ssh'), path.join(HOME, 'code', 'sneaky'));
  assert.equal(safeDir(path.join(HOME, 'code', 'sneaky'), HOME), null, '链接到密钥目录的也不给');
});
await test('approvedSource 和 sourceDirs：AI 找的要批准，拒绝的不读，readDirs 也查', () => {
  assert.equal(approvedSource({ path: '/x' }), true);
  assert.equal(approvedSource({ path: '/x', by: 'ai' }), false);
  assert.equal(approvedSource({ path: '/x', by: 'ai', approved: false }), false);
  assert.equal(approvedSource({ path: '/x', by: 'ai', approved: true }), true);
  assert.equal(approvedSource({ url: 'https://x' }), false);
  const proj = path.join(TMP, 'unit-proj');
  const a = path.join(HOME, 'code', 'a');
  const b = path.join(HOME, 'code', 'b');
  for (const d of [proj, a, b]) fs.mkdirSync(d, { recursive: true });
  writeJson(path.join(proj, 'topic.json'), { sources: [{ path: a, by: 'ai', approved: false }, { path: b, by: 'ai', approved: true }, { path: HOME }, { path: path.join(HOME, '.ssh') }] });
  const root = path.join(TMP, 'unit-root');
  writeJson(path.join(root, 'settings.json'), { readDirs: ['~/code/app', '/'] });
  assert.deepEqual(sourceDirs(proj, root, HOME), [b, path.join(HOME, 'code', 'app')]);
});
await test('agentArgs：系统提示里是规范，密钥目录挡着，模型照 settings.json', () => {
  const proj = path.join(TMP, 'unit-proj');
  const root = path.join(TMP, 'unit-root');
  const r = agentArgs({ cwd: proj, root, tools: 'learn', role: 'answer', spec: '# 回答格式', home: HOME });
  const at = (k) => r.args[r.args.indexOf(k) + 1];
  assert.ok(at('--system-prompt').endsWith('# 回答格式'));
  assert.ok(at('--disallowedTools').split(',').includes('Read(~/.ssh/**)'));
  assert.equal(at('--model'), 'opus');
  assert.equal(at('--effort'), 'high');
  assert.ok(r.args.includes('--safe-mode') && r.args.includes('--strict-mcp-config'));
  assert.deepEqual(r.dirs, [path.join(HOME, 'code', 'b'), path.join(HOME, 'code', 'app')]);
  writeJson(path.join(root, 'settings.json'), { readAnywhere: true, cardModel: 'sonnet', cardEffort: 'low', model: 'bad model!' });
  const c = agentArgs({ cwd: proj, root, tools: 'learn', role: 'card', home: HOME });
  assert.equal(c.args[c.args.indexOf('--model') + 1], 'sonnet');
  assert.ok(c.args[c.args.indexOf('--allowedTools') + 1].includes('Read,Grep,Glob'));
  assert.ok(c.args.includes('--disallowedTools'), 'readAnywhere 打开时照样挡着密钥目录');
  const n = agentArgs({ cwd: proj, root, tools: 'none', home: HOME });
  assert.ok(!n.args.includes('--allowedTools') && !n.args.includes('--add-dir'));
  assert.ok(DENY.includes('Edit(~/.aws/**)'));
});
await test('modelFor、limits、extraEnv：写错的项照默认', () => {
  assert.deepEqual(modelFor('prepare', { model: 'sonnet', prepareEffort: 'medium' }), { model: 'sonnet', effort: 'medium' });
  assert.deepEqual(modelFor('answer', { effort: 'turbo' }), { model: 'opus', effort: 'high' });
  assert.deepEqual(limits({ timeoutMs: 5, maxRuns: 99 }), { timeoutMs: 300000, maxRuns: 4 });
  assert.deepEqual(limits({ timeoutMs: 60000, maxRuns: 2 }), { timeoutMs: 60000, maxRuns: 2 });
  assert.deepEqual(extraEnv({ env: { HTTPS_PROXY: 'http://p', 'bad-key': 'x', N: 1 } }), { HTTPS_PROXY: 'http://p' });
});
await test('errorCode：只认明确的说法', () => {
  assert.equal(errorCode('Not logged in · Please run /login'), 'session_expired');
  assert.equal(errorCode('Invalid API key · Fix external API key'), 'session_expired');
  assert.equal(errorCode('API Error: 401 {"type":"error"}'), 'session_expired');
  assert.equal(errorCode('TypeError: fetch failed'), 'network');
  assert.equal(errorCode('connect ECONNREFUSED 1.2.3.4:443'), 'network');
  assert.equal(errorCode('API Error: 429 rate_limit_error'), 'rate_limited');
  assert.equal(errorCode('Claude AI usage limit reached|1700000000'), 'rate_limited');
  assert.equal(errorCode('Prompt is too long'), 'prompt_too_large');
  assert.equal(errorCode('the author wrote about network effects in a blog'), 'upstream_error');
  assert.equal(errorCode('token count 4010 exceeded'), 'upstream_error');
  assert.equal(toolStatus('WebFetch', { url: 'https://example.com/a' }), '在看网页 example.com');
});
await test('首页缓存：文件没变不再解析，变了才重新解析', () => {
  const root = path.join(TMP, 'cache-root');
  writeJson(path.join(root, 'p1', 'topic.json'), { schema: 2, slug: 'p1', title: '缓存', createdAt: '2026-01-01T00:00:00Z' });
  writeJson(path.join(root, 'p1', 'data', 'qa', 'a.json'), { id: 'a', at: '2026-01-02T00:00:00Z', q: '问', thread: 'rt', retell: { qa: 'x' }, blocks: [{ t: 'view', kind: 'draw', svg: '<svg/>', kept: '2026-01-03T00:00:00Z' }] });
  const first = homeIndex(root);
  assert.equal(first.topics.length, 1);
  assert.equal(first.models.length, 1);
  const n = cacheStats.parsed;
  homeIndex(root);
  assert.equal(cacheStats.parsed, n, '没变的文件又解析了一遍');
  writeJson(path.join(root, 'p1', 'data', 'qa', 'a.json'), { id: 'a', at: '2026-01-02T00:00:00Z', q: '问问', blocks: [] });
  const again = homeIndex(root);
  assert.ok(cacheStats.parsed > n);
  assert.equal(again.models.length, 0);
});

// ---------- 二、服务 ----------
// 假的 claude：从标准输入读材料，照材料里的暗号决定怎么答；参数和材料记到 MOCK_LOG 里
const MOCK = path.join(TMP, 'claude-mock.mjs');
fs.writeFileSync(MOCK, `#!${process.execPath}
import fs from 'node:fs';
const args = process.argv.slice(2);
let prompt = '';
for await (const c of process.stdin) prompt += c;
const n = Date.now() + '-' + process.pid;
fs.writeFileSync(${JSON.stringify(MOCK_LOG)} + '/' + n + '.json', JSON.stringify({ args, prompt, env: { HTTPS_PROXY: process.env.HTTPS_PROXY || '' } }));
const sys = args[args.indexOf('--system-prompt') + 1] || '';
const out = (o) => process.stdout.write(JSON.stringify(o) + '\\n');
const delta = (t) => out({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: t } } });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ok = (result) => out({ type: 'result', subtype: 'success', is_error: false, result });
const block = (md) => JSON.stringify({ t: 'text', md }) + '\\n';
if (sys.includes('开一个学习项目')) {
  const t = JSON.stringify({ title: '测试项目', scope: '测一下', brief: '底稿', starters: ['一', '二', '三'], sources: [{ url: 'https://example.com', note: '网页' }, { path: ${JSON.stringify(path.join(HOME, 'code', 'app'))}, note: '他的代码' }, { path: ${JSON.stringify(HOME)}, note: '整个家目录' }] });
  await sleep(300); delta(t); ok(t);
} else if (prompt.includes('MOCK_SLOW')) {
  for (const s of ['第一块', '第二块', '第三块']) { await sleep(400); delta(block(s)); }
  ok('');
} else if (prompt.includes('MOCK_HANG')) {
  delta(block('写了一块就卡住'));
  await sleep(600000);
} else if (prompt.includes('MOCK_TOOL')) {
  delta('我先查一下资料。' + block('查之前写好的'));
  delta('还有半句没写');
  out({ type: 'assistant', message: { content: [{ type: 'tool_use', name: 'Read', input: { file_path: '/x/速查.md' } }] } });
  await sleep(200);
  delta(block('查完写的'));
  ok(block('查完写的'));
} else if (prompt.includes('MOCK_EMPTY')) {
  delta('{"t":"note","md":"x"}'); ok('{"t":"note","md":"x"}');
} else if (prompt.includes('MOCK_401')) {
  out({ type: 'result', subtype: 'success', is_error: true, result: 'Not logged in · Please run /login' });
} else {
  delta(block('回答')); delta(JSON.stringify({ t: 'view', kind: 'draw', title: '图', alt: '一个框', svg: "<svg viewBox='0 0 720 100'><text x='10' y='50'>框</text></svg>" }) + '\\n');
  ok('');
}
`);
fs.chmodSync(MOCK, 0o755);

const ENV = { ...process.env, HOME, VIBE_LEARNING_HOME: ROOT, VIBE_LEARNING_PORT: String(PORT), VIBE_LEARNING_CLAUDE: MOCK, VIBE_LEARNING_NO_OPEN: '1' };
const ORIGIN = { Origin: BASE };
const post = (p, body, extra = {}) => fetch(BASE + p, { method: 'POST', headers: { 'Content-Type': 'application/json', ...ORIGIN, ...extra }, body: JSON.stringify(body) });
const getJson = async (p) => (await fetch(BASE + p)).json();
const mockCalls = () => fs.readdirSync(MOCK_LOG).sort().map((f) => readJson(path.join(MOCK_LOG, f)));
// 读一个 NDJSON 流：每行交给 onLine，返回最后一行（done 或 error）；onLine 返回 'stop' 就主动断开
async function stream(resp, onLine = () => {}) {
  const reader = resp.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  let last = null;
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return last;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + 1);
      if (!line.trim()) continue;
      last = JSON.parse(line);
      if (onLine(last) === 'stop') { await reader.cancel(); return last; }
    }
  }
}
const askOn = (slug, prompt, meta = {}, extra = {}) => post(`/${slug}/api/ask`, { prompt, meta: { q: meta.q || '问题', ...meta }, ...extra });

let server = null;
const inUse = await fetch(BASE + '/__vl', { signal: AbortSignal.timeout(800) }).then(() => true, () => false);
if (inUse) {
  console.log(`\n端口 ${PORT} 已经有服务了，换一个：VL_TEST_PORT=<端口> node test.mjs`);
  fs.rmSync(TMP, { recursive: true, force: true });
  process.exit(1);
}

console.log('服务');
// 上次服务关掉时还在开题的项目：起服务时把 preparing 去掉
writeJson(path.join(ROOT, 'stale', 'topic.json'), { schema: 2, slug: 'stale', title: '旧的', preparing: true, createdAt: '2026-01-01T00:00:00Z' });
server = spawn(process.execPath, [path.join(HERE, 'serve.mjs'), 'run'], { env: ENV, stdio: ['ignore', 'ignore', 'pipe'] });
let serverErr = '';
server.stderr.on('data', (b) => { serverErr = (serverErr + b).slice(-4000); });
try {
  await until(() => fetch(BASE + '/__vl').then((r) => r.ok, () => false), 10000, '服务起来');
  await runServerTests();
} catch (e) {
  failed.push('服务没跑完');
  console.log('  ✗ ' + (e?.stack || e) + (serverErr ? '\n' + serverErr : ''));
} finally {
  try { execFileSync(process.execPath, [path.join(HERE, 'serve.mjs'), 'stop'], { env: ENV, stdio: 'ignore', timeout: 10000 }); } catch { /* 下面再停一次 */ }
  if (server.exitCode == null) server.kill('SIGTERM');
  await sleep(300);
  fs.rmSync(TMP, { recursive: true, force: true });
}

async function runServerTests() {
  let slug = '';
  await test('起服务时去掉上次没开完的 preparing', () => {
    assert.equal(readJson(path.join(ROOT, 'stale', 'topic.json')).preparing, undefined);
  });
  await test('首页和学习页带 CSP，每个 <script> 都有这次的 nonce', async () => {
    const r = await fetch(BASE + '/');
    const csp = r.headers.get('content-security-policy');
    assert.match(csp, /script-src 'self' 'nonce-[A-Za-z0-9+/=]+'/);
    assert.match(csp, /frame-ancestors 'none'/);
    assert.match(csp, /img-src 'self' data: blob:/);
    assert.ok(!/https?:/.test(csp), 'CSP 里不该有外部地址');
    const nonce = csp.match(/nonce-([^']+)/)[1];
    const body = await r.text();
    const tags = body.match(/<script\b[^>]*>/g);
    assert.ok(tags.length >= 2);
    for (const t of tags) assert.ok(t.includes(`nonce="${nonce}"`), t);
    assert.equal(r.headers.get('x-frame-options'), 'DENY');
  });
  await test('不是本机页面发来的请求不认', async () => {
    assert.equal((await post('/api/new', { q: 'x' }, { Origin: 'http://evil.example' })).status, 403);
    const code = await new Promise((ok) => http.get({ host: '127.0.0.1', port: PORT, path: '/', headers: { Host: 'evil.example' } }, (r) => { r.resume(); ok(r.statusCode); }));
    assert.equal(code, 403);
  });
  await test('开新项目：很长的问题存进 pendingAsk；开题找的本机路径等批准', async () => {
    const q = '为什么天空是蓝的？' + '很长的问题。'.repeat(2500);
    const r = await post('/api/new', { q });
    assert.equal(r.status, 200);
    slug = (await r.json()).slug;
    const f = path.join(ROOT, slug, 'topic.json');
    assert.equal(readJson(f).pendingAsk, q);
    const t = await until(() => { const v = readJson(f); return !v.preparing && v; }, 8000, '开题写完');
    assert.equal(t.title, '测试项目');
    const app = t.sources.find((x) => x.path === path.join(HOME, 'code', 'app'));
    assert.deepEqual([app.by, app.approved], ['ai', false]);
    assert.ok(t.sources.some((x) => x.url === 'https://example.com'));
    const prep = mockCalls().find((c) => c.args.join(' ').includes('开一个学习项目'));
    assert.ok(prep.prompt.includes('<first_question>') && !prep.prompt.includes('## 输出'), '开题的规范应该在系统提示里');
    assert.ok(!prep.args.includes('--add-dir'), '没批准的路径不该给读');
  });
  await test('来源：允许、拒绝；家目录、密钥目录点允许也不行', async () => {
    const app = path.join(HOME, 'code', 'app');
    let r = await post(`/${slug}/api/sources`, { path: HOME, approve: true });
    assert.equal(r.status, 400);
    assert.equal((await r.json()).error, 'forbidden');
    r = await post(`/${slug}/api/sources`, { path: app, approve: true });
    assert.equal(r.status, 200);
    assert.equal((await r.json()).sources.find((x) => x.path === app).approved, true);
    r = await post(`/${slug}/api/sources`, { path: HOME, approve: false });
    const home = (await r.json()).sources.find((x) => x.path === HOME);
    assert.deepEqual([home.approved, home.denied], [false, true]);
    assert.equal((await post(`/${slug}/api/sources`, { path: '/not/listed', approve: true })).status, 404);
  });
  let firstQa = '';
  await test('回答托管：页面断开照样写完、存好；接着看；pendingAsk 只问一次', async () => {
    const r = await askOn(slug, '<question>MOCK_SLOW</question>', { q: '第一个问题' }, { consumePending: true });
    assert.equal(r.status, 200);
    const head = await stream(r, () => 'stop'); // 拿到 run 就断开
    const id = head.run.id;
    firstQa = head.run.qa;
    assert.equal(readJson(path.join(ROOT, slug, 'topic.json')).pendingAsk, undefined);
    const rv = await getJson(`/${slug}/api/rev`);
    assert.equal(rv.runs.length, 1);
    assert.equal(rv.runs[0].id, id);
    const end = await stream(await fetch(`${BASE}/${slug}/api/run-stream?id=${id}`));
    assert.equal(end.done, true);
    const saved = readJson(path.join(ROOT, slug, 'data', 'qa', firstQa + '.json'));
    assert.deepEqual(saved.blocks.map((b) => b.md), ['第一块', '第二块', '第三块']);
    assert.equal(saved.q, '第一个问题');
    assert.equal((await askOn(slug, 'x', {}, { consumePending: true })).status, 409);
    const call = mockCalls().find((c) => c.prompt.includes('MOCK_SLOW'));
    const sys = call.args[call.args.indexOf('--system-prompt') + 1];
    assert.ok(sys.includes('# 回答格式') && !call.prompt.includes('# 回答格式'), '回答格式应该在系统提示里');
    assert.ok(call.args[call.args.indexOf('--disallowedTools') + 1].includes('Read(~/.ssh/**)'));
    assert.equal(call.args[call.args.indexOf('--add-dir') + 1], path.join(HOME, 'code', 'app'), '批准过的路径要给读');
  });
  await test('停止：只有 cancel 会停，停了不存', async () => {
    const before = fs.readdirSync(path.join(ROOT, slug, 'data', 'qa')).length;
    const r = await askOn(slug, 'MOCK_HANG');
    let runId = '';
    const end = await stream(r, (o) => { if (o.run) { runId = o.run.id; post(`/${slug}/api/cancel`, { id: runId }); } });
    assert.equal(end.error, 'cancelled');
    assert.equal(fs.readdirSync(path.join(ROOT, slug, 'data', 'qa')).length, before);
    assert.equal((await post(`/${slug}/api/cancel`, { id: 'nope' })).status, 404);
  });
  await test('重试：同一个 id 换上新回答，旧的挪进 _deleted/<项目>-重答/', async () => {
    const f = path.join(ROOT, slug, 'data', 'qa', firstQa + '.json');
    const old = readJson(f);
    writeJson(f, { ...old, marks: [{ start: 0, end: 2, text: '第一' }] });
    const end = await stream(await askOn(slug, 'again', { q: old.q, replace: firstQa }));
    assert.equal(end.done, true);
    const now = readJson(f);
    assert.equal(now.id, firstQa);
    assert.equal(now.at, old.at);
    assert.ok(now.retried);
    assert.deepEqual(now.marks, [{ start: 0, end: 2, text: '第一' }]);
    assert.equal(now.blocks[1].kind, 'draw');
    assert.ok(fs.existsSync(path.join(ROOT, '_deleted', slug + '-重答', 'qa', firstQa + '.json')));
    assert.equal((await askOn(slug, 'x', { replace: 'missing-id' })).status, 404);
  });
  await test('查资料前的旁白作废，写好的块留着', async () => {
    const statuses = [];
    const end = await stream(await askOn(slug, 'MOCK_TOOL'), (o) => { if (o.status) statuses.push(o); });
    assert.equal(statuses[0].status, '在读 速查.md');
    assert.equal(statuses[0].text, '{"t":"text","md":"查之前写好的"}\n');
    assert.deepEqual(end.qa.blocks.map((b) => b.md), ['查之前写好的', '查完写的']);
  });
  await test('不认得的输出不存空回答；没登录归成 session_expired 并写进日志', async () => {
    const before = fs.readdirSync(path.join(ROOT, slug, 'data', 'qa')).length;
    assert.equal((await stream(await askOn(slug, 'MOCK_EMPTY'))).error, 'empty');
    const e = await stream(await askOn(slug, 'MOCK_401'));
    assert.equal(e.error, 'session_expired');
    assert.equal(fs.readdirSync(path.join(ROOT, slug, 'data', 'qa')).length, before);
    assert.match(fs.readFileSync(path.join(ROOT, 'server.log'), 'utf8'), /Not logged in/);
  });
  await test('超时：停掉，写出的几块存下、标 interrupted；settings.json 的 env 交给 claude', async () => {
    writeJson(path.join(ROOT, 'settings.json'), { timeoutMs: 1500, env: { HTTPS_PROXY: 'http://proxy.test:1' } });
    const end = await stream(await askOn(slug, 'MOCK_HANG', { q: '会超时的问题' }));
    assert.equal(end.error, 'timeout');
    assert.equal(end.qa.interrupted, true);
    assert.equal(readJson(path.join(ROOT, slug, 'data', 'qa', end.qa.id + '.json')).blocks[0].md, '写了一块就卡住');
    assert.equal(mockCalls().filter((c) => c.prompt.includes('MOCK_HANG')).pop().env.HTTPS_PROXY, 'http://proxy.test:1');
  });
  await test('同时在跑的太多：429 busy', async () => {
    writeJson(path.join(ROOT, 'settings.json'), { maxRuns: 1 });
    const r = await askOn(slug, 'MOCK_HANG');
    let runId = '';
    const pending = stream(r, (o) => { if (o.run) runId = o.run.id; });
    await until(() => runId, 3000, 'run id');
    assert.equal((await askOn(slug, 'x')).status, 429);
    await post(`/${slug}/api/cancel`, { id: runId });
    assert.equal((await pending).error, 'cancelled');
    fs.rmSync(path.join(ROOT, 'settings.json'));
  });
  await test('删除问答：挪进 _deleted/<项目>-备注/，不真删', async () => {
    const r = await fetch(`${BASE}/${slug}/api/doc?path=qa/${firstQa}`, { method: 'DELETE', headers: ORIGIN });
    assert.equal(r.status, 200);
    assert.ok(!fs.existsSync(path.join(ROOT, slug, 'data', 'qa', firstQa + '.json')));
    assert.ok(fs.existsSync(path.join(ROOT, '_deleted', slug + '-备注', 'qa', firstQa + '.json')));
  });
  await test('资料：列出、读取，读不到 files/ 外面', async () => {
    fs.writeFileSync(path.join(ROOT, slug, 'files', '速查.md'), '# 速查\n');
    const list = (await getJson(`/${slug}/api/files`)).files;
    assert.deepEqual(list.map((x) => x.name), ['速查.md']);
    const f = await getJson(`/${slug}/api/file?name=${encodeURIComponent('速查.md')}`);
    assert.equal(f.text, '# 速查\n');
    assert.equal((await fetch(`${BASE}/${slug}/api/file?name=../topic.json`)).status, 404);
    assert.match((await getJson(`/${slug}/api/rev`)).files, /^1:/);
  });
  await test('命令行 new：从标准输入读问题，打印项目地址', () => {
    const out = execFileSync(process.execPath, [path.join(HERE, 'serve.mjs'), 'new', '--stdin'], { env: ENV, input: '命令行里问的 "带引号" 的问题\n第二行', encoding: 'utf8', timeout: 15000 });
    const m = out.trim().match(/\/([a-z0-9-]+)\/$/);
    assert.ok(m, out);
    assert.equal(readJson(path.join(ROOT, m[1], 'topic.json')).pendingAsk, '命令行里问的 "带引号" 的问题\n第二行');
  });
  await test('无头 Chrome：CSP 下学习页照样画得出来', async () => {
    const chrome = process.env.CHROME || ['/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium'].find((p) => fs.existsSync(p));
    if (!chrome) { console.log('    （找不到 Chrome，跳过）'); return; }
    const end = await stream(await askOn(slug, 'plain', { q: '画个框' }));
    const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(TMP, 'chrome')}`, '--window-size=1400,900', '--virtual-time-budget=8000', '--dump-dom', `${BASE}/${slug}/`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000, maxBuffer: 64 << 20 });
    assert.ok(dom.includes(`data-qa="${end.qa.id}"`), '问答没画出来（脚本可能被 CSP 挡了）');
    assert.match(dom, /<svg[^>]*viewBox="0 0 720 100"/);
    const home = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(TMP, 'chrome')}`, '--window-size=1400,900', '--virtual-time-budget=5000', '--dump-dom', `${BASE}/`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000, maxBuffer: 64 << 20 });
    assert.ok(home.includes(`href="/${slug}/"`), '首页的项目没列出来（脚本可能被 CSP 挡了）');
    // 首页开的新项目：页面一打开就问 pendingAsk 里的那句话，答完服务存好
    const fresh = (await (await post('/api/new', { q: '页面自己问的第一句' })).json()).slug;
    await until(() => !readJson(path.join(ROOT, fresh, 'topic.json')).preparing, 8000, '开题写完');
    execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', `--user-data-dir=${path.join(TMP, 'chrome')}`, '--window-size=1400,900', '--virtual-time-budget=8000', '--dump-dom', `${BASE}/${fresh}/`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], timeout: 60000, maxBuffer: 64 << 20 });
    const qa = await until(() => { try { return fs.readdirSync(path.join(ROOT, fresh, 'data', 'qa')).map((n) => readJson(path.join(ROOT, fresh, 'data', 'qa', n)))[0]; } catch { return null; } }, 8000, '第一句的回答存好');
    assert.equal(qa.q, '页面自己问的第一句');
    assert.equal(readJson(path.join(ROOT, fresh, 'topic.json')).pendingAsk, undefined);
  });
}

console.log(`\n${passed} 项通过` + (failed.length ? `，${failed.length} 项没过：${failed.join('、')}` : ''));
process.exit(failed.length ? 1 : 0);
