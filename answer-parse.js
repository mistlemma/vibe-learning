// 解析 AI 的输出：一行一个 JSON。服务（serve.mjs、runs.mjs）和学习页（template.html，render.mjs 现场把这个文件嵌进去）
// 用的是同一份，回答写完由服务存盘，页面边收边画，两边对 JSON 的理解不会不一样。
// 写成普通脚本：在页面里是 window.VLParse，在 Node 里 import 这个文件后是 globalThis.VLParse。
(function (g) {
  'use strict';
  // 页面认得的图（answer-spec.md 和 schema.md 里写着）
  const KINDS = ['draw', 'steps', 'tree', 'web', 'flow', 'compare', 'cause', 'analogy', 'layers', 'instance', 'timeline', 'scale', 'formula'];
  const str = (v) => typeof v === 'string' && v.trim();

  // objs 是已经写完的对象；tail 是最后一个还没写完的对象从哪开始（没有就是 -1）
  function scan(text) {
    const objs = [];
    let depth = 0;
    let start = -1;
    let inStr = false;
    let escp = false;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (inStr) {
        if (escp) escp = false;
        else if (ch === '\\') escp = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') { if (depth > 0) inStr = true; continue; }
      if (ch === '{') { if (depth === 0) start = i; depth++; }
      else if (ch === '}' && depth > 0) {
        depth--;
        if (depth === 0) { try { objs.push(JSON.parse(text.slice(start, i + 1))); } catch (e) { /* 坏的一行跳过 */ } start = -1; }
      }
    }
    return { objs, tail: depth > 0 ? start : -1 };
  }

  // 流式显示：把还没写完的对象补上引号和括号，先画出已经到的部分。
  // 先试直接补全（正在写的字也能显示）；不行就退到上一个逗号或闭合括号再补
  function repair(s) {
    const stack = [];
    const cuts = [];
    let inStr = false;
    let escp = false;
    const closers = () => stack.slice().reverse().map((c) => (c === '{' ? '}' : ']')).join('');
    for (let i = 0; i < s.length; i++) {
      const ch = s[i];
      if (inStr) {
        if (escp) escp = false;
        else if (ch === '\\') escp = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{' || ch === '[') stack.push(ch);
      else if (ch === '}' || ch === ']') { stack.pop(); cuts.push([i + 1, closers()]); }
      else if (ch === ',') cuts.push([i, closers()]);
    }
    const tries = [inStr ? s.slice(0, escp ? -1 : undefined).replace(/\\u[0-9a-fA-F]{0,3}$/, '') + '"' + closers() : s + closers()];
    for (let k = cuts.length - 1; k >= 0 && tries.length < 6; k--) tries.push(s.slice(0, cuts[k][0]) + cuts[k][1]);
    for (const t of tries) { try { return JSON.parse(t); } catch (e) { /* 试下一个 */ } }
    return null;
  }

  // 认得的块留下；raw：一个 JSON 都没写出来时，把原文当一段文字
  function toBlocks(objs, raw) {
    const blocks = [];
    for (const o of objs) {
      if (!o || typeof o !== 'object') continue;
      if (o.t === 'text' && str(o.md)) blocks.push({ t: 'text', md: String(o.md) });
      else if (o.t === 'view' && KINDS.includes(o.kind)) blocks.push(o);
      else if (o.t === 'saved' && str(o.path)) blocks.push({ t: 'saved', path: String(o.path), note: String(o.note || '') });
      // 预测题：标题是题目，点开是答案（AI 只能写 quiz；raw 是课程笔记里老师原话用的）
      else if (o.t === 'fold' && str(o.title) && str(o.md)) blocks.push({ t: 'fold', kind: 'quiz', title: String(o.title), md: String(o.md) });
    }
    if (!blocks.length && str(raw)) blocks.push({ t: 'text', md: String(raw).trim() });
    return blocks;
  }

  // 一个回答写完了，要存下来的块。
  // 一个 JSON 都没有：原文当文字（AI 偶尔不照格式答）。有 JSON 但一个都不认得（比如只写了 {"t":"note"}）：
  // 不存一个空回答，返回空数组，调用的一方当作出错
  function answerBlocks(text) {
    const t = String(text == null ? '' : text);
    const objs = scan(t).objs;
    return toBlocks(objs, objs.length ? '' : t);
  }

  // 工具调用前说的话：已经写成完整块的留下（账本那一行也留下），没成块的旁白丢掉
  function keepBlocksText(text) {
    const t = String(text == null ? '' : text);
    const objs = scan(t).objs;
    const kept = toBlocks(objs, '').concat(objs.filter(isLedger));
    return kept.length ? kept.map((b) => JSON.stringify(b)).join('\n') + '\n' : '';
  }

  // 认知账本：回答末尾一行不显示的 {"t":"ledger","mastered":[…],"misconceptions":[…],"metaphors":[…]}，
  // 写这一轮新确认的条目。页面不画它（toBlocks 不认），服务存回答时取出来并进 topic.json 的 ledger。几行就合在一起
  const LEDGER_KEYS = ['mastered', 'misconceptions', 'metaphors'];
  const isLedger = (o) => !!o && typeof o === 'object' && o.t === 'ledger';
  function ledgerOf(text) {
    const out = { mastered: [], misconceptions: [], metaphors: [] };
    let any = false;
    for (const o of scan(String(text == null ? '' : text)).objs) {
      if (!isLedger(o)) continue;
      for (const k of LEDGER_KEYS) for (const x of Array.isArray(o[k]) ? o[k] : []) if (str(x)) { out[k].push(String(x).trim()); any = true; }
    }
    return any ? out : null;
  }

  // 从回答里取出第一个完整的 JSON 对象（前后多了几句话也不怕）。开题用
  function parseObject(text) {
    const t = String(text == null ? '' : text);
    for (let i = t.indexOf('{'); i >= 0; i = t.indexOf('{', i + 1)) {
      let depth = 0;
      let inStr = false;
      for (let j = i; j < t.length; j++) {
        const c = t[j];
        if (inStr) { if (c === '\\') j++; else if (c === '"') inStr = false; continue; }
        if (c === '"') inStr = true;
        else if (c === '{') depth++;
        else if (c === '}' && --depth === 0) {
          try { const o = JSON.parse(t.slice(i, j + 1)); if (o && typeof o === 'object' && !Array.isArray(o)) return o; } catch (e) { /* 往后再找 */ }
          break;
        }
      }
    }
    return null;
  }

  // 图里写的字（<text>、<tspan> 里的），去重、截断：给后面的追问当上下文，免得一张图讲过的概念下一轮就丢了
  function svgWords(svg, max) {
    const out = [];
    const seen = new Set();
    const dec = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&');
    for (const m of String(svg || '').matchAll(/<text\b[^>]*>([\s\S]*?)<\/text>/gi)) {
      const w = dec(m[1].replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
      if (w && !seen.has(w)) { seen.add(w); out.push(w); }
    }
    const all = out.join('；');
    const n = max || 300;
    return all.length > n ? all.slice(0, n) + '…' : all;
  }

  g.VLParse = { KINDS, scan, repair, toBlocks, answerBlocks, keepBlocksText, ledgerOf, parseObject, svgWords };
})(typeof globalThis !== 'undefined' ? globalThis : window);
