// 导出成 Obsidian 风格的 Markdown：整个项目（问答、备注、复述），或者一张思维模型。
// 下载时图是内联的 SVG（一个文件就能带走）；写进 settings.json 里 obsidianVaultDir 指的库时，
// 图单独存成 <库>/Vibe Learning/assets/*.svg，笔记里用 ![[…]] 引用。
// 图都先清理一遍（去掉脚本、外部链接、事件属性），页面的颜色变量换成亮色的颜色，离开页面也是原样。
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { safeDir } from './agent.mjs';
import { cleanLedger } from './memory.mjs';

export const VAULT_SUB = 'Vibe Learning';
// 系统目录：就算配置里写了，也不往里写
const SYSTEM = ['/System', '/usr', '/bin', '/sbin', '/etc', '/dev', '/private/etc', '/Library', '/Applications', '/opt'];
const PALETTE = {
  '--paper': '#F2F4F7', '--sheet': '#FFFFFF', '--ink': '#16202B', '--ink-2': '#465363', '--ink-3': '#7A8491', '--rule': '#DCE1E7',
  '--accent': '#2E44C6', '--accent-ink': '#FFFFFF', '--accent-soft': '#E8EBFB', '--marker': '#FFE07A', '--marker-ink': '#352A00',
  '--ok': '#1C7A51', '--ok-soft': '#DDF1E6', '--code-bg': '#EDF0F4', '--r-contains': '#2E44C6', '--r-isa': '#6B4FBB', '--r-needs': '#0F7B8A',
  '--r-causes': '#B4590A', '--r-contrast': '#B3261E', '--r-extends': '#1C7A51', '--r-example': '#7A8491',
  '--f-body': "-apple-system, BlinkMacSystemFont, 'PingFang SC', 'Hiragino Sans GB', 'Microsoft YaHei', 'Noto Sans SC', sans-serif",
  '--f-mono': "'JetBrains Mono', ui-monospace, 'SF Mono', Menlo, Consolas, monospace",
};
const VARS = Object.entries(PALETTE).map(([k, v]) => k + ':' + v).join(';') + ';fill:var(--ink);font-family:var(--f-body);font-size:14px';

const arr = (v) => (Array.isArray(v) ? v : []);
const str = (v) => typeof v === 'string' && v.trim();
const oneLine = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();
const short = (s, n) => { const t = oneLine(s); return t.length > n ? t.slice(0, n) + '…' : t; };
const yaml = (v) => JSON.stringify(String(v ?? '')); // JSON 的字符串也是合法的 YAML 字符串
const day = (iso) => (str(iso) && !Number.isNaN(Date.parse(iso)) ? new Date(iso).toISOString().slice(0, 10) : new Date().toISOString().slice(0, 10));

// ---------- SVG ----------
// 去掉会执行或会去外面取东西的部分。页面里有 DOMPurify，这里是写到页面以外的文件，再清一遍
export function cleanSvg(svg) {
  let s = String(svg ?? '').trim();
  if (!/^<svg[\s>]/i.test(s)) return '';
  s = s.replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|foreignObject|iframe|object|embed|image|img)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|foreignObject|iframe|object|embed|image|img|a)\b[^>]*>/gi, '')
    .replace(/\s(on[a-z]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s((?:xlink:)?href)\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+))/gi, (m, n, v, a, b, c) => (String(a ?? b ?? c ?? '').trim().startsWith('#') ? m : ''))
    .replace(/url\(\s*(?!['"]?#)[^)]*\)/gi, 'none')
    .replace(/@import[^;]*;?|image-set\([^)]*\)/gi, '');
  return s;
}

// 一张图的某一种状态：标着 data-state 而不含这一种的东西藏起来（display="none"）
export function svgForState(svg, k) {
  return String(svg ?? '').replace(/<[a-zA-Z][^>]*\sdata-state=(["'])([^"']*)\1[^>]*>/g, (m, q, v) =>
    (v.split(',').map((x) => x.trim()).includes(String(k)) ? m : m.replace(/^<([\w:-]+)/, '<$1 display="none"')));
}

// 包一层带颜色变量的外框：单独打开、放进笔记都是页面上的样子。一行写完（Markdown 里的 HTML 块中间不能有空行）
export function standaloneSvg(svg) {
  const inner = cleanSvg(svg);
  if (!inner) return '';
  const vb = (inner.match(/\bviewBox=(["'])([^"']+)\1/) || [])[2] || '0 0 720 400';
  const [, , w, h] = vb.split(/[\s,]+/).map(Number);
  const size = Number.isFinite(w) && Number.isFinite(h) ? ` width="${w}" height="${h}"` : '';
  return (`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}"${size} style="${VARS}">` + inner + '</svg>').replace(/\s*\n\s*/g, ' ');
}

// ---------- Markdown ----------
const callout = (b) => '> [!question]- ' + oneLine(b.title) + '\n' + String(b.md ?? '').trim().split('\n').map((l) => '> ' + l).join('\n');

function viewMd(b, svgRef, tag) {
  const head = str(b.title) ? '**' + oneLine(b.title) + '**' : '';
  const alt = str(b.alt) ? '*' + oneLine(b.alt) + '*' : '';
  let body = '';
  if (b.kind === 'draw') {
    const states = arr(b.states).filter(str);
    body = states.length >= 2 && /data-state=/.test(b.svg || '')
      ? states.map((name, k) => '状态「' + oneLine(name) + '」\n\n' + svgRef(svgForState(b.svg, k), tag + '-s' + k)).join('\n\n')
      : svgRef(b.svg, tag);
  } else if (b.kind === 'steps') {
    if (str(b.svg)) body = svgRef(b.svg, tag) + '\n\n' + arr(b.steps).map((x, k) => (k + 1) + '. ' + oneLine(x?.say || x?.md)).join('\n');
    else body = arr(b.steps).map((x, k) => [str(x?.md) ? String(x.md).trim() : '', svgRef(x?.svg, tag + '-p' + k)].filter(Boolean).join('\n\n')).join('\n\n');
  } else if (b.kind === 'compare') {
    const items = arr(b.items).map((it) => oneLine(it?.name).replace(/\|/g, '\\|'));
    const cell = (v) => oneLine(v).replace(/\|/g, '\\|');
    body = '| | ' + items.join(' | ') + ' |\n|' + ' --- |'.repeat(items.length + 1) + '\n' +
      arr(b.rows).map((r) => '| ' + cell(r?.aspect) + ' | ' + items.map((_, j) => cell(arr(r?.values)[j])).join(' | ') + ' |').join('\n') + (str(b.bottom) ? '\n\n' + oneLine(b.bottom) : '');
  } else if (b.kind === 'formula') {
    body = '$$\n' + String(b.tex ?? '').trim() + '\n$$' + (arr(b.parts).length ? '\n\n' + arr(b.parts).map((p) => '- $' + oneLine(p?.sym) + '$：' + oneLine(p?.means)).join('\n') : '') + (str(b.read) ? '\n\n' + oneLine(b.read) : '');
  } else if (b.kind === 'instance') {
    body = str(b.code) ? '```' + oneLine(b.lang) + '\n' + String(b.code).replace(/\n$/, '') + '\n```' : arr(b.rows).map((r) => '- ' + oneLine(r?.label) + '：' + oneLine(r?.value)).join('\n');
  } else if (b.kind === 'timeline') {
    body = arr(b.events).map((e) => '- **' + oneLine(e?.when) + '** ' + oneLine(e?.what) + (str(e?.note) ? '：' + oneLine(e.note) : '')).join('\n');
  } else if (b.kind === 'cause') {
    body = arr(b.chain).map((c) => oneLine(c?.text)).join(' → ') + (str(b.flip) ? '\n\n' + oneLine(b.flip) : '');
  } else body = '*（图：' + oneLine(b.title || b.kind) + '）*';
  return [head, body, alt].filter(Boolean).join('\n\n');
}

function blockMd(b, svgRef, tag) {
  if (!b || typeof b !== 'object') return '';
  if (b.t === 'text') return String(b.md ?? '').trim();
  if (b.t === 'fold') return callout(b);
  if (b.t === 'saved') return '*已存到资料：' + oneLine(b.path) + '*';
  if (b.t === 'img') return arr(b.items).map((it) => '*（截图：' + oneLine(it?.caption) + '）*').join('\n');
  if (b.t === 'view') return viewMd(b, svgRef, tag);
  return '';
}

function qaMd(qa, svgRef, level) {
  const q = oneLine(qa.q);
  const head = '#'.repeat(level) + ' ' + short(q, 80) + (q.length > 80 ? '\n\n> ' + q : '');
  const body = arr(qa.blocks).map((b, i) => blockMd(b, svgRef, qa.id + '-' + i)).filter(Boolean).join('\n\n');
  return head + '\n\n' + body + (qa.interrupted ? '\n\n*（回答中断了，上面是收到的部分。）*' : '');
}

function frontmatter(fields) {
  const lines = ['---'];
  for (const [k, v] of Object.entries(fields)) {
    if (Array.isArray(v)) { if (v.length) lines.push(k + ':', ...v.map((x) => '  - ' + yaml(x))); } else if (v != null && v !== '') lines.push(k + ': ' + (k === 'tags' ? v : yaml(v)));
  }
  return lines.concat('---', '').join('\n');
}
const sourcesOf = (topic) => arr(topic?.sources).map((s) => s?.url || s?.path).filter(str);

function ledgerMd(l) {
  const parts = [['mastered', '已经掌握'], ['misconceptions', '容易想错'], ['metaphors', '画面比喻']].filter(([k]) => l[k].length).map(([k, name]) => '**' + name + '**\n\n' + l[k].map((x) => '- ' + x).join('\n'));
  return parts.length ? '## 认知账本\n\n' + parts.join('\n\n') : '';
}

// 整个项目：开头那一页的问答，然后每条备注、每页复述各一节（按第一次问的先后）
export function topicMarkdown(topic, qas, svgRef) {
  const list = arr(qas).filter((q) => q && str(q.q)).slice().sort((a, b) => String(a.at ?? '').localeCompare(String(b.at ?? '')));
  const byId = new Map(list.map((q) => [q.id, q]));
  const pages = new Map();
  for (const q of list) { const t = q.thread || ''; if (!pages.has(t)) pages.set(t, []); pages.get(t).push(q); }
  const ledger = cleanLedger(topic?.ledger);
  const out = [frontmatter({ title: topic?.title || 'Vibe Learning', created: day(topic?.createdAt), tags: '[vibe-learning]', sources: sourcesOf(topic), mastered: ledger.mastered, vl: topic?.slug || '' }), '# ' + oneLine(topic?.title || 'Vibe Learning')];
  if (str(topic?.scope)) out.push('> ' + oneLine(topic.scope));
  for (const [t, qs] of [...pages.entries()].sort((a, b) => (a[0] ? 1 : 0) - (b[0] ? 1 : 0))) {
    const head = qs.find((q) => q.anchor || q.retell);
    const src = head && byId.get((head.anchor || head.retell).qa);
    const title = !t ? '问答' : head?.retell ? '复述「' + short(src?.q || '', 60) + '」' : head?.anchor ? '备注「' + short(head.anchor.text, 60) + '」' : '备注';
    out.push('## ' + title + (head?.anchor && src ? '\n\n*出自「' + short(src.q, 60) + '」的回答*' : ''));
    for (const q of qs) out.push(qaMd(q, svgRef, 3));
  }
  const lm = ledgerMd(ledger);
  if (lm) out.push(lm);
  return out.join('\n\n') + '\n';
}

// 一张思维模型
export function modelMarkdown(topic, qa, i, svgRef, origin) {
  const b = arr(qa?.blocks)[i];
  const title = str(b?.title) ? oneLine(b.title) : '思维模型';
  const out = [frontmatter({ title, created: day(b?.kept || qa?.at), tags: '[vibe-learning, 思维模型]', project: topic?.title || '', sources: sourcesOf(topic), mastered: cleanLedger(topic?.ledger).mastered, vl: topic?.slug || '' }), '# ' + title];
  if (str(origin)) out.push('> 复述自「' + oneLine(origin) + '」');
  out.push(viewMd({ ...b, title: '' }, svgRef, qa.id + '-' + i));
  return out.join('\n\n') + '\n';
}

// 下载用：图都内联
export const inlineSvg = (svg) => standaloneSvg(svg) || '';

// 文件名：去掉路径和 Obsidian 不认的字符，不以点开头
export function fileName(title, fallback = 'Vibe Learning') {
  const t = String(title ?? '').replace(/(^|[\\/])\.+(?=[\\/]|$)/g, '$1').replace(/[\\/:*?"<>|#^[\]\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 80).trim();
  return t || fallback;
}

// ---------- Obsidian 库 ----------
// settings.json 里的 obsidianVaultDir：绝对路径（~ 开头也行）、已经有的文件夹；不能是 /、家目录本身、家目录的上级、
// 密钥目录（同 agent.mjs 的 safeDir），也不能是系统目录
export function vaultDir(p, home = os.homedir()) {
  if (typeof p !== 'string' || !p.trim()) return null;
  const abs = p.trim().replace(/^~(?=\/|$)/, home);
  if (!path.isAbsolute(abs)) return null;
  let r;
  try { r = fs.realpathSync(abs); if (!fs.statSync(r).isDirectory()) return null; } catch { return null; }
  if (safeDir(r, home) !== r) return null;
  if (SYSTEM.some((s) => r === s || r.startsWith(s + '/'))) return null;
  return r;
}

const inside = (p, dir) => p.startsWith(dir.endsWith(path.sep) ? dir : dir + path.sep);
// 子目录：已经有的话不能是链接（链出库外就写到别处去了）
function subdir(parent, name) {
  const d = path.join(parent, name);
  let st = null;
  try { st = fs.lstatSync(d); } catch { /* 还没有 */ }
  if (st && (st.isSymbolicLink() || !st.isDirectory())) throw Object.assign(new Error('path'), { code: 'path' });
  fs.mkdirSync(d, { recursive: true });
  const r = fs.realpathSync(d);
  if (!inside(r, parent)) throw Object.assign(new Error('path'), { code: 'path' });
  return r;
}

// 写进库：<库>/Vibe Learning/<名字>.md，图在 <库>/Vibe Learning/assets/。
// build(svgRef) 生成 Markdown；同名的笔记是以前从同一个项目导出的就覆盖，不是就另起一个名字。返回在库里的相对路径
export function writeVault({ vault, name, slug, build }) {
  const base = subdir(vault, VAULT_SUB);
  const assets = [];
  const svgRef = (svg, tag) => {
    const content = standaloneSvg(svg);
    if (!content) return '';
    const file = (String(slug) + '-' + tag).replace(/[^A-Za-z0-9_-]+/g, '-') + '.svg';
    assets.push({ file, content: '<?xml version="1.0" encoding="UTF-8"?>\n' + content + '\n' });
    return '![[' + VAULT_SUB + '/assets/' + file + ']]';
  };
  const md = build(svgRef);
  if (assets.length) {
    const dir = subdir(base, 'assets');
    for (const a of assets) writeFileSafe(path.join(dir, a.file), a.content);
  }
  const mine = '\nvl: ' + yaml(slug) + '\n';
  let f = '';
  for (let n = 1; n < 50; n++) {
    const cand = path.join(base, fileName(name) + (n > 1 ? ` (${n})` : '') + '.md');
    let st = null;
    try { st = fs.lstatSync(cand); } catch { f = cand; break; }
    if (st.isFile() && fs.readFileSync(cand, 'utf8').includes(mine)) { f = cand; break; }
  }
  if (!f || !inside(f, base)) throw Object.assign(new Error('path'), { code: 'path' });
  writeFileSafe(f, md);
  return path.relative(vault, f).split(path.sep).join('/');
}

function writeFileSafe(f, content) {
  let st = null;
  try { st = fs.lstatSync(f); } catch { /* 新文件 */ }
  if (st && !st.isFile()) throw Object.assign(new Error('path'), { code: 'path' });
  const tmp = f + '.' + process.pid + '.tmp';
  fs.writeFileSync(tmp, content);
  fs.renameSync(tmp, f);
}
