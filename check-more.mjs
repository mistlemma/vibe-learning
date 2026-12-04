// check.mjs 的第二部分：第二轮加的几样，在无头 Chrome 里试一遍。check.mjs 引进来用，自己不单独跑。
// 学习页：几种状态的图（切换、重画后还在、存成 SVG 只留当前状态）、先让我猜的开关（记在浏览器里、发出去带 <guide>）、
// 换个条件考我（按钮不在回答的文字里、标记位置不变、发出去带 <challenge> 不带 <guide>）、账本弹窗（改一条、删一条）、导出（没配库就下载 .md）。
// 首页：盲测复习（图蒙着、点了揭晓、出评分、评完说几天后再复习、到期数跟着减）。
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { embed, HERE } from './render.mjs';

// 一张有三种状态的图：data-state="0" 只在第一种，"1" 只在第二种，"1,2" 在后两种，不标的一直在
export const stateFixture = {
  id: 'zz-ss', at: '9999-01-01T00:00:01Z', q: '（检查用：几种状态的图）',
  marks: [{ start: 0, end: 4, text: '状态图说' }],
  blocks: [
    { t: 'text', md: '状态图说明：点上面的分段切换。' },
    { t: 'view', kind: 'draw', title: '水的三态', alt: '一个容器，三种状态', states: ['冰', '水', '水蒸气'],
      svg: '<svg viewBox="0 0 600 140"><rect x="20" y="20" width="200" height="100" rx="10" style="fill:var(--accent-soft)"/><text data-state="0" x="120" y="76" text-anchor="middle">甲态</text><text data-state="1" x="120" y="76" text-anchor="middle">乙态</text><g data-state="1,2"><rect x="300" y="40" width="120" height="60" rx="8" style="fill:var(--marker)"/></g></svg>' },
  ],
};

// 项目里还没有账本，就放两条进去，好试弹窗
export const ledgerPatch = (topic) => {
  const l = topic && topic.ledger;
  return l && ['mastered', 'misconceptions', 'metaphors'].some((k) => Array.isArray(l[k]) && l[k].length) ? {} : { ledger: { mastered: ['默认网关是出家门的第一站'], misconceptions: ['以为 IP 地址就是 MAC 地址'], metaphors: [] } };
};

// 顶替本机服务的另外几样：账本、导出（没配库）；每次回答给个不重复的 id，带上 mode、target、guide
export const stubMore = `<script>
Object.assign(window.__VL_CALLS, { ledger: [], exports: [] });
(() => {
  const s0 = window.__VL_STUB.sample;
  Object.assign(window.__VL_STUB, {
    vault: false,
    sample(req, h) {
      return s0.call(this, req, h).then((r) => {
        if (r && r.qa && r.qa.id === 'zz-new') Object.assign(r.qa, { id: 'zz-new-' + window.__VL_CALLS.asks.length, mode: req.meta.mode, target: req.meta.target, guide: req.meta.guide });
        return r;
      });
    },
    ledger(l) { window.__VL_CALLS.ledger.push(JSON.parse(JSON.stringify(l))); return Promise.resolve({ ok: true, ledger: l }); },
    exportMd(o) { window.__VL_CALLS.exports.push(['md', o]); return Promise.resolve('---\\ntitle: "x"\\n---\\n'); },
    exportVault(o) { window.__VL_CALLS.exports.push(['vault', o]); return Promise.reject(Object.assign(new Error('no_vault'), { status: 409 })); },
  });
})();
</script>`;

// 接在 check.mjs 的 steps 后面（那里的 out、sample、checkModal、checkStream 都能用）
export const stepsMore = `
    () => {
      // 几种状态：分段按钮里没有字；默认第一种；点第二种，只标着 1 的出来
      const q = document.querySelector('#main .qa[data-qa="zz-ss"]');
      const fig = q && q.querySelector('.v-draw');
      const bar = fig && fig.querySelector('.ss');
      if (!bar) { out.push({ where: '几种状态', kind: '图下面没有切换状态的分段', detail: '' }); return; }
      const bs = bar.querySelectorAll('[data-ss]');
      if (bs.length !== 3) out.push({ where: '几种状态', kind: '分段的个数不对', detail: String(bs.length) });
      if (/\\S/.test(bar.textContent)) out.push({ where: '几种状态', kind: '分段按钮里有字，会混进回答的文字', detail: bar.textContent });
      const off = (s) => fig.querySelector('.dw [data-state="' + s + '"]').classList.contains('ss-off');
      if (!bs[0].classList.contains('on') || off('0') || !off('1')) out.push({ where: '几种状态', kind: '一开始不是第一种状态', detail: '' });
      bs[1].click();
      if (!bs[1].classList.contains('on') || !off('0') || off('1') || off('1,2')) out.push({ where: '几种状态', kind: '点第二种，图没切过去', detail: '' });
      if (getComputedStyle(fig.querySelector('.dw [data-state="0"]')).visibility !== 'hidden') out.push({ where: '几种状态', kind: '别的状态的东西没藏起来', detail: '' });
      // 存成 SVG：只留现在这一种
      const c0 = URL.createObjectURL, k0 = HTMLAnchorElement.prototype.click;
      window.__VL_SVG = null;
      URL.createObjectURL = (b) => { b.text().then((t) => { window.__VL_SVG = t; }); return c0.call(URL, b); };
      HTMLAnchorElement.prototype.click = function () {};
      try { fig.querySelector('.svg-dl').click(); } finally { URL.createObjectURL = c0; HTMLAnchorElement.prototype.click = k0; }
    },
    () => {
      const t = window.__VL_SVG || '';
      if (!/乙态/.test(t) || /甲态/.test(t)) out.push({ where: '几种状态', kind: '存成的 SVG 没只留现在这一种状态', detail: t.slice(0, 80) });
      // 先让我猜：开关记在浏览器里，打开后在主输入框问，发出去带 <guide>predict_first</guide>
      const g = document.getElementById('btn-guess');
      if (!g || g.hidden || /\\S/.test(g.textContent) === false) { out.push({ where: '先让我猜', kind: '输入框旁边没有「先让我猜」', detail: '' }); return; }
      if (g.getAttribute('aria-pressed') !== 'false') out.push({ where: '先让我猜', kind: '一开始就是开着的', detail: '' });
      g.click();
      let saved = null;
      try { saved = localStorage.getItem('vl:guess'); } catch { saved = '1'; }
      if (g.getAttribute('aria-pressed') !== 'true' || saved !== '1') out.push({ where: '先让我猜', kind: '点了没开、或没记在浏览器里', detail: String(saved) });
      const n = window.__VL_CALLS.asks.length;
      document.getElementById('ask-input').value = '为什么天是蓝的？';
      document.getElementById('ask-form').requestSubmit();
      const req = window.__VL_CALLS.asks[n];
      if (!req) { out.push({ where: '先让我猜', kind: '问了没发出去', detail: '' }); return; }
      if (!req.meta || req.meta.guide !== 'predict' || !/<guide>\\s*predict_first\\s*<\\/guide>/.test(req.prompt)) out.push({ where: '先让我猜', kind: '发出去没带上「先让我猜」', detail: JSON.stringify(req.meta) });
      if (/先让我猜|predict_first/.test(req.meta.q)) out.push({ where: '先让我猜', kind: '提示混进了问题里', detail: req.meta.q });
    },
    () => {}, () => {}, () => {}, () => {},
    () => {
      if (document.querySelector('#main article.qa.pending')) out.push({ where: '先让我猜', kind: '回答没写完', detail: '' });
      // 换个条件考我：按钮在白框下面，不在回答的文字里；标记还在原处；点了发出去带 <challenge>，不带 <guide>（猜的开关还开着）
      const q = document.querySelector('#main .qa[data-qa="zz-ss"]');
      const b = q && q.querySelector('.qa-foot [data-transfer="zz-ss"]');
      const a = q && q.querySelector('.a');
      if (!b) { out.push({ where: '换个条件考我', kind: '问答底下没有「换个条件考我」', detail: '' }); return; }
      if (a.contains(b) || /换个条件考我/.test(a.textContent)) out.push({ where: '换个条件考我', kind: '按钮的字混进了回答的文字', detail: '' });
      const mk = a.querySelector('mark.hl');
      if (!mk || mk.textContent !== '状态图说') out.push({ where: '换个条件考我', kind: '回答里的标记位置变了', detail: mk ? mk.textContent : '' });
      const n = window.__VL_CALLS.asks.length;
      b.click();
      const req = window.__VL_CALLS.asks[n];
      if (!req) { out.push({ where: '换个条件考我', kind: '点了没发出去', detail: '' }); return; }
      if (req.meta.mode !== 'transfer' || req.meta.target !== 'zz-ss') out.push({ where: '换个条件考我', kind: '发出去没带上 mode 和 target', detail: JSON.stringify(req.meta) });
      if (!/<challenge>[\\s\\S]*<\\/challenge>/.test(req.prompt) || /<guide>/.test(req.prompt) || req.meta.guide) out.push({ where: '换个条件考我', kind: '发出去的材料不对（没有 <challenge>，或带了 <guide>）', detail: '' });
    },
    () => {}, () => {}, () => {}, () => {},
    () => {
      // 重画以后，图还停在刚才选的第二种状态
      const fig = document.querySelector('#main .qa[data-qa="zz-ss"] .v-draw');
      const b1 = fig && fig.querySelector('.ss [data-ss="1"]');
      if (!b1 || !b1.classList.contains('on') || !fig.querySelector('.dw [data-state="0"]').classList.contains('ss-off')) out.push({ where: '几种状态', kind: '重画以后没停在选过的状态', detail: '' });
      const last = document.querySelector('#main .qa[data-qa="zz-new-' + window.__VL_CALLS.asks.length + '"]');
      if (!last || last.querySelector('[data-transfer]')) out.push({ where: '换个条件考我', kind: '迁移挑战的回答没出来，或底下还有「换个条件考我」', detail: '' });
      const g = document.getElementById('btn-guess');
      g.click();
      if (g.getAttribute('aria-pressed') !== 'false') out.push({ where: '先让我猜', kind: '再点一下没关上', detail: '' });
      // 账本：顶栏有按钮，弹窗一条一行
      const lb = document.getElementById('btn-ledger');
      if (!lb || lb.hidden) { out.push({ where: '账本', kind: '顶栏没有「账本」', detail: '' }); return; }
      lb.click();
      const rows = document.querySelectorAll('#modal-body .lg-row');
      if (document.getElementById('modal').hidden || !rows.length) { out.push({ where: '账本', kind: '点「账本」没打开，或里面一条都没有', detail: '' }); return; }
      checkModal('账本');
      const inp = rows[0].querySelector('.lg-i');
      inp.value = '改过的一条';
      inp.dispatchEvent(new Event('change', { bubbles: true }));
    },
    () => {
      const [c] = window.__VL_CALLS.ledger;
      const k = document.querySelector('#modal-body .lg-i') && document.querySelector('#modal-body .lg-i').dataset.lg;
      if (!c || !k || c[k][0] !== '改过的一条') out.push({ where: '账本', kind: '改了一条没存', detail: JSON.stringify(c) });
      const n = c && k ? c[k].length : 0;
      const del = document.querySelector('#modal-body .lg-del[data-lgdel="' + k + '"][data-i="0"]');
      if (!del || /\\S/.test(del.getAttribute('aria-label') || '') === false) { out.push({ where: '账本', kind: '一条后面没有删除', detail: '' }); return; }
      del.click();
      window.__VL_LGN = n;
    },
    () => {
      const c = window.__VL_CALLS.ledger[1];
      const k = Object.keys(window.__VL_CALLS.ledger[0] || {}).find((x) => (window.__VL_CALLS.ledger[0][x] || [])[0] === '改过的一条');
      if (!c || !k || c[k].length !== window.__VL_LGN - 1 || c[k].includes('改过的一条')) out.push({ where: '账本', kind: '删了一条没存', detail: JSON.stringify(c) });
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      // 导出：没配 Obsidian 库，下载一个 .md
      const e = document.getElementById('btn-export');
      if (!e || e.hidden) { out.push({ where: '导出', kind: '顶栏没有「导出」', detail: '' }); return; }
      if (!/Markdown/.test(e.title)) out.push({ where: '导出', kind: '没配库，按钮的说明不对', detail: e.title });
      window.__VL_DL = null;
      window.__VL_K0 = HTMLAnchorElement.prototype.click;
      HTMLAnchorElement.prototype.click = function () { window.__VL_DL = { name: this.download, href: this.href }; };
      e.click();
    },
    () => {
      HTMLAnchorElement.prototype.click = window.__VL_K0;
      const d = window.__VL_DL;
      if (!d || !/\\.md$/.test(d.name || '') || !/^blob:/.test(d.href || '')) out.push({ where: '导出', kind: '点「导出」没下载成 .md', detail: JSON.stringify(d) });
      if (window.__VL_CALLS.exports.some((x) => x[0] === 'vault')) out.push({ where: '导出', kind: '没配库也去写库了', detail: '' });
      checkStream('第二轮的几样以后');
    },`;

// ---------- 首页：盲测复习 ----------
const past = '2000-01-01T00:00:00Z';
const svgOf = (t) => '<svg viewBox="0 0 300 120"><rect x="10" y="10" width="280" height="100" rx="10" style="fill:var(--accent-soft)"/><text x="150" y="66" text-anchor="middle">' + t + '</text><text data-state="1" x="150" y="96" text-anchor="middle">第二种</text></svg>';
const model = (k, due, dueAt) => ({ slug: 'p' + k, project: '项目 ' + k, qa: 'q' + k, i: 1, thread: 't' + k, title: '模型 ' + k, alt: '说明 ' + k, at: '2026-01-0' + (k + 1) + 'T00:00:00Z', svg: svgOf('模型 ' + k), ask: '原来的问题 ' + k + '：为什么会这样？', review: { intervalDays: 1, dueAt, count: 0, lastAt: '' }, due });
const homeModels = [model(0, false, '2999-01-01T00:00:00Z'), model(1, true, past), model(2, true, '2000-01-02T00:00:00Z')];

const homeStub = `<script>
window.__VL_ERRORS = [];
window.addEventListener('error', (e) => window.__VL_ERRORS.push(String(e.message || e)));
window.__VL_HOME = [];
const f0 = window.fetch;
window.fetch = (url, o) => {
  window.__VL_HOME.push([String(url), o && o.body ? JSON.parse(o.body) : null]);
  const ok = (j) => Promise.resolve(new Response(JSON.stringify(j), { status: 200, headers: { 'Content-Type': 'application/json' } }));
  if (/\\/api\\/review$/.test(url)) return ok({ ok: true, review: { intervalDays: 4, dueAt: new Date(Date.now() + 4 * 86400000).toISOString(), count: 1, lastAt: new Date().toISOString() }, due: false });
  if (/\\/api\\/home$/.test(url)) return ok(JSON.parse(document.getElementById('home-data').textContent));
  return f0(url, o);
};
</script>`;

const homeRunner = `<script>
(() => {
  const out = [];
  const cards = () => [...document.querySelectorAll('#mlist .mw')];
  const badge = () => { const b = document.querySelector('#msort [data-msort="review"] .badge'); return b ? b.textContent : ''; };
  const steps = [
    () => {
      const seg = document.querySelector('#msort [data-msort="review"]');
      if (!seg || document.getElementById('msort').hidden) { out.push({ where: '首页', kind: '没有「盲测复习」', detail: '' }); return; }
      if (badge() !== '2') out.push({ where: '首页', kind: '到期的个数不对', detail: badge() });
      seg.click();
      const cs = cards();
      if (cs.length !== 3 || !cs.every((w) => w.classList.contains('blind') && !w.classList.contains('shown'))) { out.push({ where: '盲测', kind: '卡片没都蒙上', detail: String(cs.length) }); return; }
      if (!/模型 1/.test(cs[0].textContent) || !/模型 0/.test(cs[2].textContent)) out.push({ where: '盲测', kind: '到期的没排在前面', detail: cs.map((w) => w.querySelector('b').textContent).join('、') });
      const svg = cs[0].querySelector('.dw svg');
      if (!/blur/.test(getComputedStyle(svg).filter)) out.push({ where: '盲测', kind: '图没模糊', detail: getComputedStyle(svg).filter });
      if (!cs[0].querySelector('.veil .reveal') || !cs[0].querySelector('.m-ask')) out.push({ where: '盲测', kind: '没有「揭晓」或原来的问题', detail: '' });
      if (cs[0].querySelector('.m-grade')) out.push({ where: '盲测', kind: '没揭晓就能评分', detail: '' });
      if (svg.querySelector('[data-state="1"]').getAttribute('display') !== 'none') out.push({ where: '首页', kind: '几种状态的图没只露第一种', detail: '' });
      // 蒙着的卡片不能存成 SVG
      const k0 = HTMLAnchorElement.prototype.click;
      let got = null;
      HTMLAnchorElement.prototype.click = function () { got = this.download; };
      try { cs[0].querySelector('[data-mdl]').click(); } finally { HTMLAnchorElement.prototype.click = k0; }
      if (got) out.push({ where: '盲测', kind: '蒙着的图能存成 SVG（等于偷看）', detail: got });
      cs[0].querySelector('.model').click();
    },
    () => {
      const [w, w2] = cards();
      if (!w.classList.contains('shown') || w2.classList.contains('shown')) { out.push({ where: '盲测', kind: '点了没揭晓，或别的卡片也揭晓了', detail: '' }); return; }
      if (/blur/.test(getComputedStyle(w.querySelector('.dw svg')).filter) && getComputedStyle(w.querySelector('.dw svg')).transitionDuration === '0s') out.push({ where: '盲测', kind: '揭晓了图还是模糊的', detail: '' });
      const g = w.querySelectorAll('.m-grade [data-grade]');
      if (g.length !== 2 || !w.querySelector('.m-grade a')) { out.push({ where: '盲测', kind: '揭晓后没有「记住了」「有点模糊」「再复述」', detail: String(g.length) }); return; }
      g[0].click();
    },
    () => {},
    () => {
      const w = cards()[0];
      const call = window.__VL_HOME.find((c) => /\\/api\\/review$/.test(c[0]));
      if (!call || call[0] !== '/p1/api/review' || !call[1] || call[1].grade !== 'good' || call[1].qa !== 'q1' || call[1].i !== 1) out.push({ where: '盲测', kind: '评分没发对', detail: JSON.stringify(call) });
      const fb = w.querySelector('.m-fb');
      if (!fb || fb.textContent !== '4 天后再复习') out.push({ where: '盲测', kind: '评完没说几天后再复习', detail: fb ? fb.textContent : '' });
      if (badge() !== '1') out.push({ where: '盲测', kind: '评完到期数没减', detail: badge() });
      if (!/模型 1/.test(cards()[0].textContent)) out.push({ where: '盲测', kind: '评完卡片挪了位置', detail: '' });
      const se = document.scrollingElement;
      if (se.scrollWidth > innerWidth + 1) out.push({ where: '首页', kind: '横向溢出', detail: se.scrollWidth + ' > ' + innerWidth });
      for (const el of document.querySelectorAll('#mlist .mw *')) {
        if (el instanceof SVGElement || getComputedStyle(el).overflowX !== 'visible') continue;
        if (el.scrollWidth > el.clientWidth + 2 && el.clientWidth > 0 && /\\S/.test(el.textContent || '')) { out.push({ where: '盲测', kind: '文字撑出了框', detail: el.className + '「' + el.textContent.slice(0, 30) + '」' }); break; }
      }
    },
  ];
  let i = 0;
  function next() {
    if (i === steps.length) {
      for (const e of window.__VL_ERRORS) out.push({ where: '-', kind: '脚本报错', detail: e });
      const pre = document.createElement('pre');
      pre.id = 'vl-check';
      pre.textContent = JSON.stringify(out);
      document.body.appendChild(pre);
      return;
    }
    try { steps[i++](); } catch (e) { out.push({ where: '-', kind: '检查脚本出错', detail: String(e) }); }
    setTimeout(next, 400);
  }
  setTimeout(next, 1500);
})();
</script>`;

// 首页单独开一次（用的是样例数据，不读真的项目），返回发现的问题
export function checkHome(chrome, tmp, size, readOut) {
  const html = fs.readFileSync(path.join(HERE, 'home.html'), 'utf8')
    .replace('__HOME_JSON__', () => embed({ topics: [], models: homeModels, vault: false, page: 0 }))
    .replaceAll('"/_vendor/', '"' + pathToFileURL(path.join(HERE, 'vendor')).href + '/')
    .replace('<script type="application/json" id="home-data">', homeStub + '\n<script type="application/json" id="home-data">')
    .replace(/<\/html>\s*$|$/, homeRunner + '\n</html>\n');
  const file = path.join(tmp, 'home.html');
  fs.writeFileSync(file, html);
  const dom = execFileSync(chrome, ['--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', `--window-size=${size}`, '--virtual-time-budget=10000', '--dump-dom', 'file://' + file],
    { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'], timeout: 120000 });
  return readOut(dom);
}
