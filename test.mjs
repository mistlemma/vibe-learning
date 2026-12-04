#!/usr/bin/env node
// 测试：node test.mjs（npm test）。不花额度，不碰真的数据目录。
// 一、函数：解析回答、来源能不能读、claude 的参数、出错归类、首页的缓存。
// 二、服务：在临时目录起一个服务（端口 VL_TEST_PORT，默认 4188），claude 换成一个假的脚本（VIBE_LEARNING_CLAUDE），
//    照 stream-json 的样子吐回答。测 CSP、开新项目（长问题、pendingAsk、开题找的路径要批准）、来源、删除（软删）、资料、
//    回答托管（页面断开照样存、接着看、停止、重试、超时、出错、太多、查资料前的旁白）、命令行 new。
//    第二轮：思维模型的盲测复习（api/review）、换个条件考我和先让我猜存进问答、认知账本（回答里带来的自动并进、api/ledger 改删）、
//    开题时带上已有的思维模型、带着材料开项目（存进 files/、网址进来源、名字和类型的检查）、导出 Markdown 和写进 Obsidian 库（路径检查）。
// 最后用无头 Chrome 打开学习页，看 CSP 下页面照样画得出来（找不到 Chrome 就跳过）。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn, execFileSync } from 'node:child_process';
import assert from 'node:assert/strict';
import './answer-parse.js';
import { safeDir, approvedSource, sourceDirs, agentArgs, modelFor, limits, extraEnv, errorCode, toolStatus, DENY } from './agent.mjs';
import { homeIndex, cacheStats, checkTopic, HERE } from './render.mjs';
import { INTERVALS, reviewOf, nextReview, isDue, cleanLedger, mergeLedger, LEDGER_MAX } from './memory.mjs';
import { cleanSvg, svgForState, standaloneSvg, topicMarkdown, fileName, vaultDir, writeVault } from './export.mjs';
import { attachments, attachName, urlsIn } from './materials.mjs';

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
await test('间隔复习：记住了 1 → 4 → 14 → 30 → 60 停在 60，有点模糊回到 1；老数据收进来一天后到期', () => {
  assert.deepEqual(INTERVALS, [1, 4, 14, 30, 60]);
  const t0 = Date.parse('2026-03-01T00:00:00Z');
  const old = reviewOf({ kept: '2026-03-01T00:00:00Z' });
  assert.deepEqual([old.intervalDays, old.dueAt, old.count], [1, '2026-03-02T00:00:00.000Z', 0]);
  assert.equal(isDue(old, t0), false);
  assert.equal(isDue(old, t0 + 86400000), true);
  let r = old;
  const seq = [];
  for (let k = 0; k < 5; k++) { r = nextReview(r, 'good', t0); seq.push(r.intervalDays); }
  assert.deepEqual(seq, [4, 14, 30, 60, 60]);
  assert.equal(r.count, 5);
  assert.equal(r.dueAt, new Date(t0 + 60 * 86400000).toISOString());
  const f = nextReview(r, 'fuzzy', t0);
  assert.deepEqual([f.intervalDays, f.count, f.lastAt], [1, 6, new Date(t0).toISOString()]);
  assert.equal(nextReview({ intervalDays: 7 }, 'good', t0).intervalDays, 14, '不在序列里的间隔，推到下一档');
  assert.equal(reviewOf({ kept: 'x', review: { intervalDays: 4, dueAt: '2026-01-05T00:00:00Z', count: 2 } }).intervalDays, 4);
});
await test('认知账本：解析隐藏的 ledger 行、去重、每类最多 12 条、查资料前写的也留着', () => {
  const text = '{"t":"text","md":"答"}\n{"t":"ledger","mastered":["默认网关","  默认网关。 "],"misconceptions":["以为 IP 就是 MAC"]}\n{"t":"ledger","metaphors":["数据包 = 信封"]}';
  assert.deepEqual(P.answerBlocks(text), [{ t: 'text', md: '答' }], '账本不该画出来');
  const patch = P.ledgerOf(text);
  assert.deepEqual(patch.metaphors, ['数据包 = 信封']);
  assert.equal(P.ledgerOf('{"t":"text","md":"x"}'), null);
  assert.deepEqual(cleanLedger(patch).mastered, ['默认网关'], '同一条不记两次');
  const many = mergeLedger({ mastered: Array.from({ length: 12 }, (_, i) => '旧' + i) }, { mastered: ['新的', '旧3'] });
  assert.equal(many.mastered.length, LEDGER_MAX);
  assert.equal(many.mastered.at(-1), '新的');
  assert.ok(!many.mastered.includes('旧0'), '超过 12 条丢最早的');
  assert.deepEqual(cleanLedger({ mastered: 'x', other: ['y'] }), { mastered: [], misconceptions: [], metaphors: [] });
  assert.match(P.keepBlocksText('旁白{"t":"ledger","mastered":["a"]}'), /"t":"ledger"/);
});
await test('几种状态（states）：checkTopic 查 states 和 data-state 对不对得上', () => {
  const d = path.join(TMP, 'states-proj');
  writeJson(path.join(d, 'topic.json'), { slug: 'states-proj', title: 't', learner: 'l' });
  const draw = (extra) => ({ t: 'view', kind: 'draw', title: '图', svg: "<svg viewBox='0 0 10 10'><g data-state='0'/><g data-state='1,2'/></svg>", ...extra });
  writeJson(path.join(d, 'data', 'qa', 'a.json'), { id: 'a', q: 'q', at: '2026', blocks: [draw({ states: ['低', '中', '高'] }), draw({ states: ['低', '高'] }), draw({}), draw({ states: ['只有一种'] }), { t: 'view', kind: 'draw', states: ['甲', '乙'], svg: "<svg viewBox='0 0 1 1'/>" }, draw({ states: ['甲', '乙', '丙'], svg: "<svg viewBox='0 0 1 1'><g data-state='x'/></svg>" })] });
  const w = checkTopic(d).warnings.join('\n');
  assert.ok(!/第 1 块/.test(w), '写对了的不该提醒：' + w);
  assert.match(w, /第 2 块.*超出了 0 到 1/);
  assert.match(w, /第 3 块.*没写 states/);
  assert.match(w, /第 4 块.*2 到 4 个/);
  assert.match(w, /第 5 块.*没有标 data-state/);
  assert.match(w, /第 6 块.*只能写成/);
});
await test('导出：SVG 去掉脚本和外部链接，切出某一种状态，加上颜色；Markdown 带 frontmatter', () => {
  const dirty = "<svg viewBox='0 0 100 50'><script>alert(1)</script><a href='https://x'><text onclick='x()'>字</text></a><image href='https://e/x.png'/><use href='#m'/><rect style='fill:url(https://e/p)'/><g data-state='1'><text>乙</text></g></svg>";
  const c = cleanSvg(dirty);
  assert.ok(!/script|onclick|https:|<image|<a\b/.test(c), c);
  assert.match(c, /href='#m'/);
  assert.match(svgForState(c, 0), /<g display="none" data-state='1'>/);
  assert.doesNotMatch(svgForState(c, 1), /display="none"/);
  const st = standaloneSvg(dirty);
  assert.match(st, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg" viewBox="0 0 100 50" width="100" height="50" style="--paper:/);
  assert.ok(!st.includes('\n'));
  assert.equal(cleanSvg('<div>不是 svg</div>'), '');
  const topic = { slug: 'p', title: '电脑怎么上网', scope: '弄懂路由', createdAt: '2026-02-03T04:05:06Z', sources: [{ url: 'https://a' }], ledger: { mastered: ['默认网关'], misconceptions: ['以为……'] } };
  const qas = [
    { id: 'q1', at: '1', q: '数据包怎么走？', blocks: [{ t: 'text', md: '先交给网关。' }, { t: 'view', kind: 'draw', title: '路线', states: ['家里', '外面'], svg: "<svg viewBox='0 0 10 10'><g data-state='0'/><g data-state='1'/></svg>" }, { t: 'fold', title: '如果网关坏了？', md: '出不去。' }] },
    { id: 'n1', at: '2', q: '网关是什么', thread: 't1', anchor: { qa: 'q1', start: 0, end: 2, text: '网关' }, blocks: [{ t: 'view', kind: 'compare', items: [{ name: 'A' }, { name: 'B' }], rows: [{ aspect: '快', values: ['是', '否'] }] }] },
  ];
  const refs = [];
  const md = topicMarkdown(topic, qas, (svg, tag) => { refs.push(tag); return '[svg ' + tag + ']'; });
  assert.match(md, /^---\ntitle: "电脑怎么上网"\ncreated: "2026-02-03"\ntags: \[vibe-learning\]\nsources:\n  - "https:\/\/a"\nmastered:\n  - "默认网关"\nvl: "p"\n---\n/);
  assert.match(md, /## 问答\n\n### 数据包怎么走？/);
  assert.match(md, /状态「家里」\n\n\[svg q1-1-s0\]/);
  assert.match(md, /> \[!question\]- 如果网关坏了？\n> 出不去。/);
  assert.match(md, /## 备注「网关」/);
  assert.match(md, /\| 快 \| 是 \| 否 \|/);
  assert.match(md, /## 认知账本/);
  assert.deepEqual(refs, ['q1-1-s0', 'q1-1-s1']);
  assert.equal(fileName('../../etc/passwd'), 'etc passwd');
  assert.equal(fileName('...'), 'Vibe Learning');
  assert.ok(!/[\/]/.test(fileName('a/b\\c:d')));
});
await test('Obsidian 库：只认已有的绝对路径，不认 /、家目录、密钥目录；库里的子目录是链接就不写', () => {
  const vault = path.join(HOME, 'Notes');
  fs.mkdirSync(vault, { recursive: true });
  assert.equal(vaultDir('/', HOME), null);
  assert.equal(vaultDir(HOME, HOME), null);
  assert.equal(vaultDir(path.join(HOME, '.ssh'), HOME), null);
  assert.equal(vaultDir('Notes', HOME), null);
  assert.equal(vaultDir(path.join(HOME, 'nope'), HOME), null);
  assert.equal(vaultDir('/etc', HOME), null);
  assert.equal(vaultDir('~/Notes', HOME), vault);
  const rel = writeVault({ vault, name: '../../逃出去', slug: 'p1', build: (ref) => '---\nvl: "p1"\n---\n' + ref("<svg viewBox='0 0 1 1'/>", 'q-0') });
  assert.equal(rel, 'Vibe Learning/逃出去.md');
  assert.ok(fs.existsSync(path.join(vault, rel)));
  assert.match(fs.readFileSync(path.join(vault, rel), 'utf8'), /!\[\[Vibe Learning\/assets\/p1-q-0\.svg\]\]/);
  assert.ok(fs.existsSync(path.join(vault, 'Vibe Learning', 'assets', 'p1-q-0.svg')));
  // 同名的笔记不是这个项目导出的：另起一个名字，不覆盖
  fs.writeFileSync(path.join(vault, 'Vibe Learning', '别人的.md'), '我自己的笔记');
  const rel2 = writeVault({ vault, name: '别人的', slug: 'p1', build: () => '---\nvl: "p1"\n---\n' });
  assert.equal(rel2, 'Vibe Learning/别人的 (2).md');
  assert.equal(fs.readFileSync(path.join(vault, 'Vibe Learning', '别人的.md'), 'utf8'), '我自己的笔记');
  const v2 = path.join(HOME, 'Notes2');
  fs.mkdirSync(v2);
  fs.symlinkSync(path.join(HOME, 'code'), path.join(v2, 'Vibe Learning'));
  assert.throws(() => writeVault({ vault: v2, name: 'x', slug: 'p', build: () => '' }), /path/);
});
await test('带来的材料：只收文本、代码和 PDF，名字只留文件名，网址从首问里取', () => {
  assert.equal(attachName('../../etc/passwd.md'), 'passwd.md');
  assert.equal(attachName('C:\\a\\b.py'), 'b.py');
  assert.equal(attachName('run.exe'), '');
  assert.equal(attachName('.bashrc'), '');
  const b64 = (x) => Buffer.from(x).toString('base64');
  assert.equal(attachments([{ name: 'a.pdf', data: b64('不是 PDF') }]).error, 'file_type');
  assert.equal(attachments([{ name: 'a.txt', data: b64('a\u0000b') }]).error, 'file_type');
  assert.equal(attachments([{ name: 'a.txt', data: Buffer.alloc(5 * 1024 * 1024 + 1, 97).toString('base64') }]).error, 'file_size');
  assert.equal(attachments(Array.from({ length: 6 }, () => ({ name: 'a.md', data: '' }))).error, 'files');
  const ok = attachments([{ name: 'x.pdf', data: b64('%PDF-1.4 …') }, { name: 'n.md', data: b64('# 笔记') }]);
  assert.deepEqual(ok.list.map((f) => f.name), ['x.pdf', 'n.md']);
  assert.deepEqual(urlsIn('看 https://a.com/x?y=1，还有（https://b.org/p）。再看 https://a.com/x?y=1'), ['https://a.com/x?y=1', 'https://b.org/p']);
});
await test('首页的思维模型带复习进度、原问题和几种状态', () => {
  const root = path.join(TMP, 'review-root');
  writeJson(path.join(root, 'p2', 'topic.json'), { slug: 'p2', title: '复习', createdAt: '2026-01-01T00:00:00Z' });
  writeJson(path.join(root, 'p2', 'data', 'qa', 'src.json'), { id: 'src', at: '2026-01-01T00:00:00Z', q: '原来的问题', blocks: [{ t: 'text', md: 'x' }] });
  writeJson(path.join(root, 'p2', 'data', 'qa', 'r.json'), { id: 'r', at: '2026-01-02T00:00:00Z', q: '我讲讲', thread: 'rt', retell: { qa: 'src' }, blocks: [{ t: 'view', kind: 'draw', svg: '<svg/>', kept: '2026-01-02T00:00:00Z', states: ['甲', '乙'] }, { t: 'view', kind: 'draw', svg: '<svg/>', kept: '2026-01-02T00:00:00Z', review: { intervalDays: 60, dueAt: '2999-01-01T00:00:00Z', count: 5 } }] });
  const ms = homeIndex(root).models;
  const [a, b] = [ms.find((m) => m.i === 0), ms.find((m) => m.i === 1)];
  assert.equal(a.ask, '原来的问题');
  assert.deepEqual(a.states, ['甲', '乙']);
  assert.equal(a.due, true);
  assert.equal(b.due, false);
  assert.equal(b.review.intervalDays, 60);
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
if (sys.includes('# Start a learning project')) {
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
} else if (prompt.includes('MOCK_LEDGER')) {
  const t = block('答') + JSON.stringify({ t: 'ledger', mastered: ['默认网关'], misconceptions: ['以为 IP 就是 MAC 地址'], metaphors: ['数据包 = 信封'] }) + '\\n';
  delta(t); ok('');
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
    const prep = mockCalls().find((c) => c.args.join(' ').includes('# Start a learning project'));
    assert.ok(prep.prompt.includes('<first_question>') && !prep.prompt.includes('## Output'), '开题的规范应该在系统提示里');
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
    assert.ok(sys.includes('# Answer format') && !call.prompt.includes('# Answer format'), '回答格式应该在系统提示里');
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
  await test('换个条件考我、先让我猜：存进问答，接着看时也带着', async () => {
    const r = await askOn(slug, 'MOCK_SLOW', { q: '换个条件考我', mode: 'transfer', target: 'abc', guide: 'nope' });
    let runInfo = null;
    const end = await stream(r, (o) => { if (o.run) runInfo = o.run; });
    assert.deepEqual([runInfo.mode, runInfo.target, runInfo.guide], ['transfer', 'abc', null]);
    const saved = readJson(path.join(ROOT, slug, 'data', 'qa', end.qa.id + '.json'));
    assert.deepEqual([saved.mode, saved.target, saved.guide], ['transfer', 'abc', undefined]);
    const g = await stream(await askOn(slug, 'plain', { q: '为什么？', guide: 'predict', mode: 'other', target: 'abc' }));
    const s2 = readJson(path.join(ROOT, slug, 'data', 'qa', g.qa.id + '.json'));
    assert.deepEqual([s2.guide, s2.mode, s2.target], ['predict', undefined, undefined]);
  });
  await test('认知账本：回答里的 ledger 行并进 topic.json；api/ledger 能改、能删', async () => {
    const end = await stream(await askOn(slug, 'MOCK_LEDGER', { q: '账本' }));
    assert.deepEqual(end.qa.blocks, [{ t: 'text', md: '答' }]);
    const l = readJson(path.join(ROOT, slug, 'topic.json')).ledger;
    assert.deepEqual(l, { mastered: ['默认网关'], misconceptions: ['以为 IP 就是 MAC 地址'], metaphors: ['数据包 = 信封'] });
    await stream(await askOn(slug, 'MOCK_LEDGER', { q: '再来一次' }));
    assert.equal(readJson(path.join(ROOT, slug, 'topic.json')).ledger.mastered.length, 1, '同一条不记两次');
    const put = async (body) => fetch(`${BASE}/${slug}/api/ledger`, { method: 'PUT', headers: { 'Content-Type': 'application/json', ...ORIGIN }, body: JSON.stringify(body) });
    let r = await put({ ledger: { mastered: ['默认网关（改过）'], misconceptions: [], metaphors: ['数据包 = 信封', '数据包 = 信封'] } });
    assert.equal(r.status, 200);
    assert.deepEqual((await r.json()).ledger, { mastered: ['默认网关（改过）'], misconceptions: [], metaphors: ['数据包 = 信封'] });
    assert.deepEqual(readJson(path.join(ROOT, slug, 'topic.json')).ledger.misconceptions, []);
    assert.equal((await put({ nope: 1 })).status, 400);
    r = await fetch(`${BASE}/${slug}/api/ledger`, { method: 'PUT', headers: { 'Content-Type': 'application/json', Origin: 'http://evil.example' }, body: '{"ledger":{}}' });
    assert.equal(r.status, 403);
  });
  let modelSlug = '';
  await test('盲测复习：api/review 记住了往后推、有点模糊回到 1 天，首页跟着变', async () => {
    modelSlug = 'models-src';
    writeJson(path.join(ROOT, modelSlug, 'topic.json'), { schema: 2, slug: modelSlug, title: '模型来源项目', learner: 'l', createdAt: '2026-01-01T00:00:00Z' });
    writeJson(path.join(ROOT, modelSlug, 'data', 'qa', 'src.json'), { id: 'src', at: '2026-01-01T00:00:00Z', q: '反馈回路是什么？', blocks: [{ t: 'text', md: 'x' }] });
    writeJson(path.join(ROOT, modelSlug, 'data', 'qa', 'rt1.json'), { id: 'rt1', at: '2026-01-02T00:00:00Z', q: '我来讲', thread: 'rt', retell: { qa: 'src' },
      blocks: [{ t: 'text', md: '讲对了' }, { t: 'view', kind: 'draw', title: '反馈回路', alt: '一个圈', svg: "<svg viewBox='0 0 100 50'><text x='5' y='20'>圈</text><g data-state='1'><text>乙</text></g></svg>", states: ['甲', '乙'], kept: '2026-01-02T00:00:00Z' }] });
    const home0 = await getJson('/api/home');
    const m0 = home0.models.find((m) => m.slug === modelSlug);
    assert.equal(m0.due, true);
    assert.equal(m0.ask, '反馈回路是什么？');
    assert.equal(home0.vault, false);
    const rv = (body) => post(`/${modelSlug}/api/review`, body);
    let j = await (await rv({ qa: 'rt1', i: 1, grade: 'good' })).json();
    assert.deepEqual([j.review.intervalDays, j.review.count, j.due], [4, 1, false]);
    j = await (await rv({ qa: 'rt1', i: 1, grade: 'good' })).json();
    assert.equal(j.review.intervalDays, 14);
    assert.equal((await getJson('/api/home')).models.find((m) => m.slug === modelSlug).review.intervalDays, 14, '首页的缓存没跟着变');
    j = await (await rv({ qa: 'rt1', i: 1, grade: 'fuzzy' })).json();
    assert.deepEqual([j.review.intervalDays, j.review.count], [1, 3]);
    assert.equal(readJson(path.join(ROOT, modelSlug, 'data', 'qa', 'rt1.json')).blocks[1].review.intervalDays, 1);
    assert.equal((await rv({ qa: 'rt1', i: 1, grade: 'great' })).status, 400);
    assert.equal((await rv({ qa: 'rt1', i: 0, grade: 'good' })).status, 404, '不是收进来的图');
    assert.equal((await rv({ qa: '../topic', i: 1, grade: 'good' })).status, 400);
  });
  let matSlug = '';
  await test('带着材料开项目：文件存进 files/、网址和文件进来源；开题带上材料和已有的思维模型', async () => {
    const b64 = (x) => Buffer.from(x).toString('base64');
    const q = '帮我读这篇 https://example.com 和 https://arxiv.org/abs/1706.03762';
    const r = await post('/api/new', { q, files: [{ name: '../../论文.pdf', data: b64('%PDF-1.4\n…') }, { name: 'notes.md', data: b64('# 我的笔记') }, { name: 'notes.md', data: b64('# 同名的第二份') }] });
    assert.equal(r.status, 200);
    matSlug = (await r.json()).slug;
    const dir = path.join(ROOT, matSlug);
    assert.deepEqual(fs.readdirSync(path.join(dir, 'files')).sort(), ['notes-2.md', 'notes.md', '论文.pdf']);
    assert.ok(!fs.existsSync(path.join(ROOT, '论文.pdf')));
    const t = await until(() => { const v = readJson(path.join(dir, 'topic.json')); return !v.preparing && v; }, 8000, '开题写完');
    const urls = t.sources.filter((x) => x.url).map((x) => x.url);
    assert.deepEqual(urls, ['https://example.com', 'https://arxiv.org/abs/1706.03762'], '学习者的网址在前，开题找到的同一个网址不重复');
    const mine = t.sources.filter((x) => x.path && x.by === 'learner');
    assert.equal(mine.length, 3);
    assert.ok(mine.every((x) => x.approved === true && x.path.startsWith(path.join(dir, 'files') + path.sep)));
    assert.ok(t.sources.some((x) => x.by === 'ai' && x.approved === false), '开题找的路径照旧等批准');
    const prep = mockCalls().filter((c) => c.prompt.includes('<first_question>\n' + q)).at(-1);
    const mat = prep.prompt.match(/<materials>([\s\S]*?)<\/materials>/)?.[1] || '';
    for (const x of ['- https://example.com', '- files/论文.pdf', '- files/notes-2.md']) assert.ok(mat.includes(x), '材料里少了 ' + x + '：' + mat);
    assert.match(prep.prompt, /<known_models>[\s\S]*- 反馈回路（模型来源项目）[\s\S]*<\/known_models>/);
    assert.equal((await fetch(`${BASE}/${matSlug}/api/file?name=${encodeURIComponent('论文.pdf')}`)).status, 415);
    assert.equal((await post('/api/new', { q: 'x', files: [{ name: 'a.exe', data: '' }] })).status, 400);
    const big = await post('/api/new', { q: 'x', files: [{ name: 'a.txt', data: Buffer.alloc(6 << 20, 97).toString('base64') }] });
    assert.deepEqual([big.status, (await big.json()).error], [413, 'file_size']);
  });
  await test('导出：下载 Markdown（整个项目、一张图）；配了 Obsidian 库就写进库，路径不对的不认', async () => {
    let r = await fetch(`${BASE}/${modelSlug}/api/export`);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('content-type'), /text\/markdown/);
    assert.match(r.headers.get('content-disposition'), /filename\*=UTF-8''/);
    const md = await r.text();
    assert.match(md, /^---\ntitle: "模型来源项目"/);
    assert.match(md, /## 复述「反馈回路是什么？」/);
    assert.match(md, /<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    r = await fetch(`${BASE}/${modelSlug}/api/export?qa=rt1&i=1`);
    const one = await r.text();
    assert.match(one, /tags: \[vibe-learning, 思维模型\]/);
    assert.match(one, /> 复述自「反馈回路是什么？」/);
    assert.match(one, /状态「乙」/);
    assert.equal((await fetch(`${BASE}/${modelSlug}/api/export?qa=rt1&i=0`)).status, 404);
    const ev = (body) => post(`/${modelSlug}/api/export-obsidian`, body);
    assert.equal((await ev({})).status, 409, '没配库');
    for (const bad of ['/', HOME, path.join(HOME, '.ssh'), 'relative/dir', '/etc']) {
      writeJson(path.join(ROOT, 'settings.json'), { obsidianVaultDir: bad });
      assert.equal((await ev({})).status, 409, '不该认：' + bad);
    }
    const vault = path.join(HOME, 'Vault');
    fs.mkdirSync(vault, { recursive: true });
    writeJson(path.join(ROOT, 'settings.json'), { obsidianVaultDir: vault });
    assert.equal((await getJson(`/${modelSlug}/api/rev`)).vault, true);
    r = await ev({});
    const j = await r.json();
    assert.deepEqual([r.status, j.path], [200, 'Vibe Learning/模型来源项目.md']);
    const note = fs.readFileSync(path.join(vault, j.path), 'utf8');
    assert.match(note, /!\[\[Vibe Learning\/assets\/models-src-rt1-1-s0\.svg\]\]/);
    assert.ok(fs.existsSync(path.join(vault, 'Vibe Learning', 'assets', 'models-src-rt1-1-s1.svg')));
    assert.equal((await (await ev({})).json()).path, j.path, '再导一次覆盖自己导出的那份');
    const m = await (await ev({ qa: 'rt1', i: 1 })).json();
    assert.equal(m.path, 'Vibe Learning/反馈回路.md');
    fs.rmSync(path.join(vault, 'Vibe Learning'), { recursive: true });
    fs.mkdirSync(path.join(HOME, 'elsewhere'));
    fs.symlinkSync(path.join(HOME, 'elsewhere'), path.join(vault, 'Vibe Learning'));
    assert.equal((await ev({})).status, 400, '库里的子目录链到库外，不写');
    assert.deepEqual(fs.readdirSync(path.join(HOME, 'elsewhere')), []);
    fs.rmSync(path.join(ROOT, 'settings.json'));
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
