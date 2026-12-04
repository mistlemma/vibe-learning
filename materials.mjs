// 开新项目时学习者带来的材料：首页拖进来、点回形针选的文件，和首问里的网址。
// 文件存进项目的 files/（页面上的 AI 本来就读得到），列进 topic.json 的 sources。只收文本、代码和 PDF。
import fs from 'node:fs';
import path from 'node:path';

// 开新项目时带来的材料：最多 5 个，每个不超过 5MB，加起来不超过 12MB；文本太长的截到前 100 万字
const MAX_ATTACH = 5;
const MAX_ATTACH_SIZE = 5 << 20;
const MAX_ATTACH_TOTAL = 12 << 20;
const MAX_TEXT_CHARS = 1_000_000;
const TEXT_EXT = new Set(['md', 'markdown', 'txt', 'text', 'csv', 'tsv', 'json', 'jsonl', 'yaml', 'yml', 'toml', 'xml', 'html', 'htm', 'tex', 'bib', 'rst', 'org', 'ipynb', 'log',
  'py', 'js', 'mjs', 'cjs', 'ts', 'tsx', 'jsx', 'java', 'c', 'h', 'cpp', 'hpp', 'cc', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'scala', 'sh', 'zsh', 'sql', 'r', 'm', 'jl', 'lua', 'css', 'scss', 'vue', 'svelte', 'dart', 'hs', 'ex', 'clj']);

// 首问里的网址：最多 5 个，去掉句末的标点
export function urlsIn(q) {
  const out = [];
  for (const m of String(q).matchAll(/https?:\/\/[^\s<>"'`）)\]】，。、；]+/g)) {
    const u = m[0].replace(/[.,;:!?]+$/, '');
    try { new URL(u); } catch { continue; }
    if (!out.includes(u)) out.push(u);
  }
  return out.slice(0, 5);
}

// 首页带来的材料：[{ name, data（base64） }]。名字只留文件名本身，只收文本、代码和 PDF；文本里不能有 NUL，太长的截短
export function attachments(raw) {
  const list = [];
  if (raw == null) return { list };
  if (!Array.isArray(raw) || raw.length > MAX_ATTACH) return { error: 'files', status: 400 };
  let total = 0;
  for (const f of raw) {
    const name = attachName(f?.name);
    if (!name) return { error: 'file_type', status: 400, name: String(f?.name ?? '').slice(0, 80) };
    if (typeof f.data !== 'string') return { error: 'files', status: 400, name };
    let data = Buffer.from(f.data, 'base64');
    if (data.length > MAX_ATTACH_SIZE) return { error: 'file_size', status: 413, name };
    total += data.length;
    if (total > MAX_ATTACH_TOTAL) return { error: 'files_size', status: 413, name };
    if (/\.pdf$/i.test(name)) {
      if (data.subarray(0, 5).toString('latin1') !== '%PDF-') return { error: 'file_type', status: 400, name };
    } else {
      if (data.includes(0)) return { error: 'file_type', status: 400, name };
      const text = data.toString('utf8');
      if (text.length > MAX_TEXT_CHARS) data = Buffer.from(text.slice(0, MAX_TEXT_CHARS) + '\n\n（文件太长，后面截掉了）\n');
    }
    list.push({ name, data });
  }
  return { list };
}
export function attachName(n) {
  const base = String(n ?? '').split(/[\\/]/).pop().replace(/[\u0000-\u001f\u007f:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/^[.\s]+/, '').slice(-100);
  const ext = (base.match(/\.([A-Za-z0-9]+)$/) || [])[1]?.toLowerCase();
  return base && ext && (ext === 'pdf' || TEXT_EXT.has(ext)) ? base : '';
}
// 同名的已经有了：加「-2」「-3」
export function freeName(dir, name) {
  const ext = path.extname(name);
  const stem = name.slice(0, name.length - ext.length);
  for (let n = 1; ; n++) {
    const f = path.join(dir, n > 1 ? `${stem}-${n}${ext}` : name);
    if (!fs.existsSync(f)) return f;
  }
}
