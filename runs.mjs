// 正在回答的问题，由服务托管：页面关了、刷新了、切走了，回答照样写完，写完由服务存成 data/qa/<id>.json。
// 只有学习者点「停止」（POST api/cancel）才停。页面打开时从 api/rev 看到还在写的回答，用 api/run-stream 接着看。
import fs from 'node:fs';
import path from 'node:path';
import './answer-parse.js';

const { answerBlocks, ledgerOf } = globalThis.VLParse;
const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
const KEEP_DONE_MS = 60_000; // 写完的回答再留一分钟：页面刚好在这时候来接，也能拿到结果

const ALL = new Map(); // run id → run

// meta：q、thread、anchor、retell、near、card、replace（重试：替换哪个问答）、mode（transfer：换个条件考我）、target（考的是哪个回答）、guide（predict：先让我猜）
// agent：(handlers) => { done, kill }，见 agent.mjs 的 startAgent
// save(qa, replaceId)：存盘，返回存下的问答
// ledger(patch)：回答里带着认知账本的新条目（{"t":"ledger",…}），存好回答以后交给它并进 topic.json
export function startRun({ dir, meta, agent, save, ledger = () => {}, log = () => {} }) {
  const run = {
    id: newId(),
    dir,
    qaId: meta.replace || newId(),
    meta,
    text: '',
    status: '',
    state: 'running',
    started: Date.now(),
    subs: new Set(),
    end: null,
    handle: null,
  };
  ALL.set(run.id, run);
  const send = (o) => { for (const res of run.subs) write(res, o); };
  run.handle = agent({
    onDelta: (d) => { run.text += d; run.status = ''; send({ delta: d }); },
    // 它去查资料了：之前没写成块的话作废，写好的块留着
    onStatus: (st, kept) => { run.text = kept; run.status = st; send({ status: st, text: kept }); },
  });
  run.handle.done.then((r) => {
    let end;
    try { end = finish(run, r, save, ledger, log); } catch (e) {
      log('存回答出错', path.basename(dir), e);
      end = { error: 'save_failed', message: String(e?.message || e).slice(0, 200), text: run.text };
    }
    run.end = end;
    run.state = end.error ? (end.error === 'cancelled' ? 'cancelled' : 'error') : 'done';
    for (const res of run.subs) { write(res, end); try { res.end(); } catch { /* 已经断了 */ } }
    run.subs.clear();
    setTimeout(() => ALL.delete(run.id), KEEP_DONE_MS).unref?.();
  });
  return run;
}

// 答完了：解析成块，存盘。中途断了（超时、出错）但已经写出几块的，照样存下，标上 interrupted；点了停止的不存
function finish(run, r, save, ledger, log) {
  const text = r.text || run.text;
  const blocks = answerBlocks(text);
  const m = run.meta;
  const base = { id: run.qaId, q: m.q, thread: m.thread, near: m.near, anchor: m.anchor, retell: m.retell, mode: m.mode, target: m.target, guide: m.guide };
  // 存好了回答，再把账本的新条目交出去；账本没记上不影响回答
  const keep = (qa) => {
    const patch = ledgerOf(text);
    if (patch) { try { ledger(patch); } catch (e) { log('账本没记上', path.basename(run.dir), e); } }
    return qa;
  };
  if (!r.error) {
    if (!blocks.length) return { error: 'empty', message: 'AI 没给出能显示的回答', text };
    return { done: true, qa: keep(save({ ...base, blocks }, m.replace)) };
  }
  if (r.error !== 'cancelled' && blocks.length) return { error: r.error, message: r.message, text, qa: keep(save({ ...base, blocks, interrupted: true }, m.replace)) };
  return { error: r.error, message: r.message, text };
}

function write(res, o) {
  if (!res.destroyed && !res.writableEnded) { try { res.write(JSON.stringify(o) + '\n'); } catch { /* 已经断了 */ } }
}

// 页面订阅一个回答：先给已经写出的部分，再接着往下流。页面断开只是不再给它发，回答照样写
export function subscribe(run, res) {
  write(res, { run: summary(run) });
  if (run.end) { write(res, run.end); res.end(); return; }
  write(res, { snap: run.text, status: run.status });
  run.subs.add(res);
  res.on('close', () => run.subs.delete(res));
}

export const getRun = (id) => ALL.get(String(id ?? '')) || null;

export function cancelRun(id, dir) {
  const run = getRun(id);
  if (!run || (dir && run.dir !== dir)) return false;
  if (run.state === 'running') run.handle.kill('cancelled');
  return true;
}

// 这个项目里还在写的回答（给 api/rev）
export const runsOf = (dir) => [...ALL.values()].filter((r) => r.dir === dir && r.state === 'running').map(summary);
export const runningIn = (dir) => [...ALL.values()].filter((r) => r.dir === dir && r.state === 'running');

export function summary(run) {
  const m = run.meta;
  return { id: run.id, qa: run.qaId, q: m.q, thread: m.thread || '', anchor: m.anchor || null, retell: m.retell || null, near: m.near || null, card: !!m.card, replace: m.replace || null, mode: m.mode || null, target: m.target || null, guide: m.guide || null, started: run.started, status: run.status, state: run.state };
}

// 存一个问答。replace：重试，旧的那份先挪进 _deleted/，时间、标记、颜色留用旧的
export function saveQA({ slug, dir, qa, replace, softDelete }) {
  const f = path.join(dir, 'data', 'qa', qa.id + '.json');
  let doc = { ...qa, at: new Date().toISOString() };
  if (replace) {
    let old = null;
    try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* 原来那个被删了，当新的存 */ }
    if (old) {
      doc = { ...doc, at: old.at || doc.at, retried: doc.at };
      for (const k of ['marks', 'qmarks', 'color']) if (old[k] != null) doc[k] = old[k];
      softDelete(f, slug + '-重答');
    }
  }
  for (const k of Object.keys(doc)) if (doc[k] == null) delete doc[k];
  writeJsonAtomic(f, doc);
  return doc;
}

export function writeJsonAtomic(f, v) {
  fs.mkdirSync(path.dirname(f), { recursive: true });
  const tmp = `${f}.${process.pid}.${Math.random().toString(36).slice(2, 6)}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(v, null, 2) + '\n');
  fs.renameSync(tmp, f);
}
