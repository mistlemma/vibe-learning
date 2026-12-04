// 学习记忆：思维模型的间隔复习，和项目的认知账本（ledger）。都是纯函数，服务、首页的数据、测试共用。
// 复习：收进来的思维模型隔几天盲测一次。「记住了」按 1 → 4 → 14 → 30 → 60 天往后推，「有点模糊」退回 1 天。
// 账本：这个项目里学习者已经掌握的、犯过的误解、建立起来的画面比喻。页面上的 AI 每次都读到，写完回答顺手补几条。

export const INTERVALS = [1, 4, 14, 30, 60];
const DAY = 86400000;
const iso = (t) => new Date(t).toISOString();

// 一张图现在的复习状态。没复习过的老数据：收进来一天后到期
export function reviewOf(block) {
  const r = block?.review;
  if (r && Number.isFinite(r.intervalDays) && Number.isFinite(Date.parse(r.dueAt))) {
    return { intervalDays: r.intervalDays, dueAt: r.dueAt, count: Number.isInteger(r.count) ? r.count : 0, lastAt: typeof r.lastAt === 'string' ? r.lastAt : '' };
  }
  const kept = Date.parse(block?.kept);
  return { intervalDays: 1, dueAt: iso((Number.isFinite(kept) ? kept : Date.now()) + DAY), count: 0, lastAt: '' };
}

export const isDue = (review, now = Date.now()) => Date.parse(review.dueAt) <= now;

// 评一次分：good 往后推一档（已经 60 天就留在 60），fuzzy 回到 1 天
export function nextReview(review, grade, now = Date.now()) {
  const cur = Number.isFinite(review?.intervalDays) ? review.intervalDays : 1;
  const days = grade === 'good' ? INTERVALS.find((d) => d > cur) ?? INTERVALS[INTERVALS.length - 1] : 1;
  return { intervalDays: days, dueAt: iso(now + days * DAY), count: (Number.isInteger(review?.count) ? review.count : 0) + 1, lastAt: iso(now) };
}

// ---------- 认知账本 ----------
export const LEDGER_KEYS = ['mastered', 'misconceptions', 'metaphors'];
export const LEDGER_MAX = 12;
const ITEM_MAX = 120;
const tidy = (s) => (typeof s === 'string' ? s.replace(/\s+/g, ' ').trim().slice(0, ITEM_MAX) : '');
const sameKey = (s) => s.toLowerCase().replace(/[\s。．.！!，,；;：:]+$/g, '');

// 每类一列短句：去空、去重（不分大小写、不管句末标点），超过 12 条留最新的
function list(items) {
  const out = [];
  const seen = new Set();
  for (const x of Array.isArray(items) ? items : []) {
    const t = tidy(x);
    const k = t && sameKey(t);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(t);
  }
  return out.slice(-LEDGER_MAX);
}

export function cleanLedger(v) {
  const src = v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  return Object.fromEntries(LEDGER_KEYS.map((k) => [k, list(src[k])]));
}

// 回答里带来的新条目接在后面；已经有的不重复记
export function mergeLedger(old, patch) {
  const a = cleanLedger(old);
  const b = cleanLedger(patch);
  return Object.fromEntries(LEDGER_KEYS.map((k) => [k, list(a[k].concat(b[k]))]));
}

export const ledgerEmpty = (l) => !l || LEDGER_KEYS.every((k) => !Array.isArray(l[k]) || !l[k].length);
