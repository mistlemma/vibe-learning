// check.mjs 用的样例问答：一条把 11 种图都用上的回答（回答和问题里各带一处标记）、几条备注、一页复述、删问答用的一对。
// 这些只放进无头 Chrome 打开的那份页面，不写进项目。
export const fixture = {
  id: 'zz-check', at: '9999-01-01T00:00:00Z', q: '（排版检查用的样例：11 种图）',
  marks: [{ start: 0, end: 5, text: '一句话回答' }],
  qmarks: [{ start: 1, end: 5, text: '排版检查' }],
  blocks: [
    { t: 'text', md: '一句话回答，带 **加粗** 和 `代码`。' },
    // 自己画的图：带箭头 marker（id 会被改名）、一段混进来的脚本和外部图片（要被去掉）
    { t: 'view', kind: 'draw', title: '自己画的图', alt: '两个框，一个箭头', svg: '<svg viewBox="0 0 720 200" width="720" height="200"><defs><marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto"><path d="M0 0L10 5L0 10z" style="fill:var(--accent)"/></marker></defs><rect x="20" y="60" width="200" height="80" rx="10" style="fill:var(--accent-soft);stroke:var(--accent)"/><text x="120" y="106" text-anchor="middle" font-size="16">你的电脑</text><line x1="220" y1="100" x2="480" y2="100" style="stroke:var(--accent);stroke-width:2" marker-end="url(#arrow)"/><rect x="480" y="60" width="220" height="80" rx="10" style="fill:var(--sheet);stroke:var(--ink-3)"/><text x="590" y="106" text-anchor="middle" font-size="16">claude.ai</text><script>window.__BAD = 1</script><image href="http://example.com/x.png" x="0" y="0" width="10" height="10"/><rect onclick="window.__BAD = 2" x="0" y="0" width="5" height="5"/></svg>' },
    { t: 'view', kind: 'tree', title: '组成', root: { name: '一个很长很长的根节点名字用来测试换行', note: '一句很长的说明文字，看看会不会把框撑破，再长一点再长一点', children: [{ name: '子一', note: '说明', mark: true }, { name: '子二', children: [{ name: '孙一' }, { name: '孙二' }] }] } },
    { t: 'view', kind: 'web', center: { name: '中心概念', note: '说明' }, links: ['contains', 'partOf', 'isa', 'needs', 'causes', 'contrast', 'extends', 'example'].map((rel, i) => ({ name: '相关概念 ' + (i + 1), rel, note: '一句说明' })) },
    { t: 'view', kind: 'flow', title: '时序图', actors: [{ id: 'a', name: '浏览器' }, { id: 'b', name: '家里的路由器' }, { id: 'c', name: '网站的服务器' }, { id: 'd', name: 'claude.ai' }], steps: [{ title: '交给路由器', body: '目的地不在家里的网络里，浏览器把请求交给路由器', from: 'a', to: 'b' }, { title: '查路由表', body: '按路由表决定下一站交给谁', at: 'b' }, { title: '加密发出', body: '一句比较长的说明文字，用来测试换行会不会把格子撑破，再长一点', from: 'b', to: 'c' }, { title: '再转一站', from: 'c', to: 'd' }, { title: '原路送回', body: '说明', from: 'd', to: 'a' }] },
    { t: 'view', kind: 'flow', steps: [{ title: '没有角色的第一步', body: '说明' }, { title: '第二步', body: '说明' }] },
    { t: 'view', kind: 'compare', items: [{ name: '方案一' }, { name: '方案二' }, { name: '方案三' }], rows: [{ aspect: '改了什么', values: ['一个网址', '两个端口', '路由表和一块虚拟网卡，很长的一句'] }, { aspect: '谁会听', values: ['浏览器', '大部分 App', '几乎所有程序'] }], bottom: '一句话结论' },
    { t: 'view', kind: 'cause', chain: [{ text: '原因' }, { text: '中间' }, { text: '结果' }], flip: '反过来想：如果没有……' },
    { t: 'view', kind: 'analogy', source: '寄国际件', pairs: [{ real: '路由表', like: '桌上的便签' }, { real: '默认网关', like: '楼下快递窗口' }], breaks: '哪里不像' },
    { t: 'view', kind: 'layers', label: '从外到内', layers: [{ name: '外层', note: '说明' }, { name: '中层' }, { name: '内层' }, { name: '最里层' }] },
    { t: 'view', kind: 'instance', title: '一段代码', lang: 'js', code: 'function price(total, member) {\n  if (member && total > 100) return Math.round(total * 0.9 * 100) / 100; // 这一行比较长，用来测试横向滚动是不是在代码框里面\n  return total;\n}', marks: [{ line: 2, note: '打折' }] },
    { t: 'view', kind: 'instance', title: '设置', rows: [{ label: '端口', value: '8080' }, { label: '一个很长的值', value: 'http://127.0.0.1:8080/index.html?some=very-long-query-string-to-test-wrapping' }] },
    { t: 'view', kind: 'timeline', events: [{ when: '2016-02', what: '事件', note: '说明' }, { when: '2020-11', what: '事件二' }] },
    { t: 'view', kind: 'scale', unit: '毫秒', log: true, items: [{ name: '本机', value: 0.1 }, { name: '同城', value: 5 }, { name: '另一个大洲的服务器', value: 180 }] },
    { t: 'view', kind: 'formula', tex: 'E = mc^2', parts: [{ sym: 'E', means: '能量' }, { sym: 'c', means: '光速' }], read: '能量等于质量乘以光速的平方。' },
    { t: 'saved', path: 'files/样例.md', note: '说明' },
    // 一步步的图、截图、折叠块（课程里用的）
    { t: 'view', kind: 'steps', title: '一步步', alt: '两步', steps: [{ svg: '<svg viewBox="0 0 720 120"><rect x="20" y="20" width="200" height="80" rx="10" style="fill:var(--accent-soft)"/><text x="120" y="66" text-anchor="middle">第一步</text></svg>', md: '第一步的说明' }, { svg: '<svg viewBox="0 0 720 120"><rect x="260" y="20" width="200" height="80" rx="10" style="fill:var(--marker)"/><text x="360" y="66" text-anchor="middle">第二步</text></svg>', md: '第二步的说明，长一点，看看会不会撑出框。' }] },
    // 一张图分几页亮出来（页面上 AI 的回答用的）：底子一直在，data-step="2" 第 2 页起出来，"2-2" 只在第 2 页，"3" 第 3 页起
    { t: 'view', kind: 'steps', title: '一张图分几页亮', alt: '三页', steps: [{ md: '第一页只有底子' }, { md: '第二页多出一个框，外面亮一圈' }, { md: '第三页再多一个框，亮的那圈没了' }], svg: '<svg viewBox="0 0 720 120"><rect x="20" y="20" width="200" height="80" rx="10" style="fill:var(--accent-soft)"/><g data-step="2"><rect x="260" y="20" width="200" height="80" rx="10" style="fill:var(--sheet);stroke:var(--ink-3)"/></g><rect data-step="2-2" x="255" y="15" width="210" height="90" rx="12" style="fill:none;stroke:var(--marker);stroke-width:4"/><g data-step="3"><rect x="500" y="20" width="200" height="80" rx="10" style="fill:var(--marker)"/></g></svg>' },
    // 边讲边画：每页的话画在图里（data-say），上面不放说明；翻过去以后变淡
    { t: 'view', kind: 'steps', title: '边讲边画', alt: '三页，话在图里', steps: [{ say: '第一页的话' }, { say: '第二页的话' }, { say: '第三页的话' }], svg: '<svg viewBox="0 0 600 120"><g data-say="1"><text x="20" y="30">第一页的话</text></g><g data-step="2"><rect x="300" y="40" width="120" height="30" rx="6" style="fill:var(--accent-soft)"/></g><g data-say="2"><text x="20" y="60">第二页的话</text></g><g data-say="3"><text x="20" y="90">第三页的话</text></g></svg>' },
    { t: 'img', items: [{ src: 'media/样例.jpg', caption: '一张截图的说明，长一点看看换行' }, { src: 'media/样例二.jpg', caption: '第二张' }] },
    { t: 'fold', kind: 'quiz', title: 'Q1　一道自测题，题目比较长，看看折起来的时候怎么换行', md: '答案。' },
  ],
};
// 两条备注：一条从样例回答的开头长出来、里面追问过一次；另一条是备注的备注
export const notes = [
  { id: 'zz-n1', at: '9999-01-02T00:00:00Z', q: '备注里的第一个问题，问得比较长一点看看卡片里怎么换行', thread: 'zz-t1', anchor: { qa: 'zz-check', start: 0, end: 5, text: '一句话回答' },
    blocks: [{ t: 'text', md: '备注卡片里的回答，一两句。' }, { t: 'view', kind: 'compare', items: [{ name: '方案一' }, { name: '方案二' }], rows: [{ aspect: '改了什么', values: ['一个网址', '两个端口'] }] }] },
  { id: 'zz-n2', at: '9999-01-03T00:00:00Z', q: '在备注里追问', thread: 'zz-t1', blocks: [{ t: 'text', md: '追问的回答。' }, { t: 'view', kind: 'flow', actors: [{ id: 'a', name: '浏览器' }, { id: 'b', name: '家里的路由器' }], steps: [{ title: '交给路由器', from: 'a', to: 'b' }, { title: '查路由表', at: 'b' }] },
    { t: 'view', kind: 'steps', title: '卡片里边讲边画', alt: '两页，话在图里', steps: [{ say: '卡片第一页' }, { say: '卡片第二页' }], svg: '<svg viewBox="0 0 300 80"><g data-say="1"><text x="10" y="30">卡片第一页</text></g><g data-say="2"><text x="10" y="60">卡片第二页</text></g></svg>' }] },
  { id: 'zz-n3', at: '9999-01-04T00:00:00Z', q: '备注的备注', thread: 'zz-t2', anchor: { qa: 'zz-n1', start: 0, end: 4, text: '备注卡片' }, blocks: [{ t: 'text', md: '更深一层。' }] },
];
// 一页复述：复述的是样例回答，第一个回答画了两张图（第二张收进了思维模型），后面追问过一次
const tinySvg = (label) => '<svg viewBox="0 0 720 160"><rect x="20" y="40" width="300" height="80" rx="10" style="fill:var(--accent-soft);stroke:var(--accent)"/><text x="170" y="86" text-anchor="middle" font-size="16">' + label + '</text></svg>';
export const retells = [
  { id: 'zz-r1', at: '9999-01-05T00:00:00Z', q: '我来讲讲：一句话回答就是先说结论，再配一张图。', thread: 'zz-rt', retell: { qa: 'zz-check' },
    blocks: [{ t: 'text', md: '讲对了一半。' }, { t: 'view', kind: 'draw', title: '你讲的模型', alt: '一个框', svg: tinySvg('你讲的') }, { t: 'view', kind: 'draw', title: '改过来的模型', alt: '一个框', svg: tinySvg('改过来的'), kept: '9999-01-05T00:00:01Z' }] },
  { id: 'zz-r2', at: '9999-01-06T00:00:00Z', q: '为什么要先说结论？', thread: 'zz-rt', blocks: [{ t: 'text', md: '复述页里的追问。' }] },
];
// 删问答用的：开头那一页最后一个问答，下面挂着一条备注（删它要说「连下面 1 条备注一起删」）
export const delFix = [
  { id: 'zz-d1', at: '9999-01-07T00:00:00Z', q: '删问答检查用的问题', blocks: [{ t: 'text', md: '删除检查用的回答，这里有一段话。' }] },
  { id: 'zz-d2', at: '9999-01-07T00:00:01Z', q: '这段是什么', thread: 'zz-t3', anchor: { qa: 'zz-d1', start: 0, end: 4, text: '删除检查' }, blocks: [{ t: 'text', md: '挂在要删的问答下面的备注。' }] },
];

// 放在页面最前面：样例数据、记下脚本报错，再用 window.__VL_STUB 顶替本机服务（提问、来源、资料），记下页面发过来的东西
export const probeFor = (DATA, course, parts) => `<script>
window.__VL_DATA = ${JSON.stringify(DATA).replace(/</g, '\\u003c')};
window.__VL_ERRORS = [];
window.__VL_COURSE = ${JSON.stringify(!!course)};
window.__VL_PARTS = ${JSON.stringify(parts)};
window.addEventListener('error', (e) => window.__VL_ERRORS.push(String(e.message || e)));
// 顶替本机服务：提问（重试用）、来源、资料。记下页面发过来的东西，检查时看
window.__VL_CALLS = { asks: [], sources: [] };
window.__VL_STUB = {
  fileCount: 1,
  sample(req, h) {
    window.__VL_CALLS.asks.push(req);
    h.onRun({ id: 'run-check', started: Date.now() });
    // 无头 Chrome 的虚拟时间里 requestAnimationFrame 不触发，边写边画（onText）看不到；查资料时的那次重画（onStatus）是同步的
    setTimeout(() => { h.onText('{"t":"text","md":"重答写到一半"}\\n'); h.onStatus('在读 速查.md', '{"t":"text","md":"重答写到一半"}\\n'); }, 100);
    const old = (window.__VL_DATA.qa || []).find((q) => q.id === req.meta.replace) || {};
    return new Promise((ok) => setTimeout(() => ok({ done: true, qa: Object.assign({}, old, { id: req.meta.replace || 'zz-new', q: req.meta.q, retried: '9999-02-01T00:00:00Z', blocks: [{ t: 'text', md: '重答好了。' }] }) }), 1400));
  },
  attach() { return Promise.reject(Object.assign(new Error('gone'), { code: 'gone' })); },
  cancel() { return Promise.resolve(); },
  sources(p, approve) {
    window.__VL_CALLS.sources.push([p, approve]);
    const ss = JSON.parse(document.getElementById('topic-data').textContent).sources || [];
    return Promise.resolve({ ok: true, sources: ss.map((x) => (x.path === p ? Object.assign({}, x, approve ? { approved: true, denied: undefined } : { approved: false, denied: true }) : x)) });
  },
  files: {
    list: () => Promise.resolve([{ name: '速查.md', size: 120, mtime: Date.now() - 3600e3 }]),
    read: (name) => Promise.resolve({ text: '# ' + name + '\\n\\n存下的笔记。' }),
  },
};
</script>`;
