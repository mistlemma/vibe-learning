# Data formats

Data directory: `~/.vibe-learning/` (override with the `VIBE_LEARNING_HOME` environment variable).

| File | Written by | Contents |
|---|---|---|
| `profile.json` | Learner (optional) | `{"learner": "who the learner is and how they like to learn"}`. Copied into every new project; a default is used if it is missing |
| `settings.json` | Learner (optional) | See "settings.json" below: models, timeout, concurrency, extra readable folders, whole-disk reading, environment variables for claude, Obsidian vault |
| `server.log` | Service | Log |
| `<slug>/topic.json` | Service writes it when a project is created on the home page; background project prep fills in the rest | Title, learner, sources, brief, starter questions, ledger |
| `<slug>/data/qa/<id>.json` | Service (when an answer finishes); the page edits marks, colors, kept models and review state | One question and answer |
| `<slug>/files/` | The in-page AI, and the service for learner materials | Notes the learner asked the AI to save (Markdown), and files the learner attached when creating the project (see "Learner materials") |
| `<slug>/media/`, `<slug>/source/` | Course tooling | Course projects only: screenshots used in the notes; the teacher's transcript, one file per block |
| `_course/…` | Course tooling | Course projects only. Starts with an underscore, so it is not a project |
| `_deleted/<datetime>-<slug>/` | Service | Projects deleted on the home page are moved here whole and no longer listed. Move it back into the data directory and drop the datetime prefix to restore it. Starts with an underscore, so it is not a project |
| `_deleted/<slug>-备注/qa/<id>.json` | Service | Notes and Q&As deleted on the learning page (with any notes hanging under them); each Q&A file is moved here. The `备注` ("notes") suffix is the real directory name. Move a file back to `<slug>/data/qa/` to restore it |
| `_deleted/<slug>-重答/qa/<id>.json` | Service | The old copy of a Q&A after the learner clicked Retry; the new answer keeps the same id. The `重答` ("re-answered") suffix is the real directory name. If a file with that name already exists, a timestamp is appended |

## settings.json

```jsonc
{
  "model": "opus", "effort": "high",           // model and thinking effort for answers (effort: low, medium, high, xhigh, max)
  "cardModel": "sonnet", "cardEffort": "medium", // optional: separate setting for the short answers in sidebar note cards; defaults to model and effort
  "prepareModel": "sonnet", "prepareEffort": "medium", // optional: separate setting for project prep
  "timeoutMs": 300000,                          // max run time for one answer in ms; default 5 minutes
  "maxRuns": 4,                                 // max answers running at once
  "readDirs": ["~/code/my-app"],                // folders every project may read; /, the home directory itself and secret directories are rejected
  "readAnywhere": false,                        // true: the AI may read the whole disk (secret directories stay blocked)
  "env": { "HTTPS_PROXY": "http://127.0.0.1:7890" }, // environment variables for claude (names: uppercase letters, digits, underscore)
  "obsidianVaultDir": "~/Documents/MyVault"     // optional: Obsidian vault for "Export"; see below
}
```

Invalid entries are ignored and the default is used. Changes take effect from the next question.

`obsidianVaultDir` must be an absolute path (or start with `~/`) to an existing directory. It is resolved with realpath and rejected if it is `/`, the home directory itself, a parent of the home directory, a secret directory (`~/.ssh` and the others listed below), or a system directory (`/System`, `/usr`, `/bin`, `/sbin`, `/etc`, `/dev`, `/private/etc`, `/Library`, `/Applications`, `/opt`). If it is missing or invalid, Export downloads a `.md` file instead. Export writes the note to `<vault>/Vibe Learning/<title>.md` and the figures to `<vault>/Vibe Learning/assets/<slug>-<qa>-<i>[-sK].svg`, linked from the note as `![[Vibe Learning/assets/...]]`. An existing note is overwritten only if its frontmatter has the same `vl: "<slug>"`; otherwise the note is written as `<title> (2).md` (then `(3)`, and so on).

The learning page no longer generates an `index.html`. The service builds each page from `template.html` on every request. Old `index.html` and `meta.json` files are unused and harmless.

Do not change or delete the learner's Q&As and files unless the learner asks. Before changing data, check who wrote each file; the learner may have just asked something on the page.

## topic.json

```jsonc
{
  "schema": 2,
  "slug": "mvs1j7ovsvz",             // lowercase letters, digits, hyphens; same as the directory name
  "title": "Using VS Code",          // short topic name
  "scope": "What the learner wants to understand, in one sentence",
  "learner": "Who the learner is, what they know, why they are learning this, how they like to learn",
  "sources": [                        // where the in-page AI reads or looks things up when it needs facts; use absolute paths
    { "path": "/Users/me/Projects/my-site", "note": "Their own code; which file holds the main logic" },
    { "url": "https://code.visualstudio.com/docs", "note": "Official docs" }
  ],
  "brief": "Prepared facts, numbers and the learner's own situation. The in-page AI reads this on every question",
  "starters": ["2 to 4 questions to start from"],
  "ledger": {                         // optional: what the learner has shown so far in this project; see "Ledger" below
    "mastered": ["TCP retransmits lost segments"],
    "misconceptions": ["Thought a router reads the payload; it only reads the header"],
    "metaphors": ["packet = an addressed envelope"]
  },
  "createdAt": "2026-10-27T00:00:00.000Z",
  "preparing": true,                  // only on a new project: background prep is still writing the title and brief; removed when done (and on service restart)
  "pendingAsk": "The sentence typed on the home page", // only on a new project: the first question, not yet answered. The learning page asks it on open; the service removes it when the answer starts
  "course": {                         // course projects only (written by the course tool, which is not in the public release): one episode of a video course
    "id": "python",                   // course id: all episodes of one course share it; the home page groups them into one card, and the course page is /_course/<id>/
    "name": "Some course", "no": 1, "total": 9, "teacher": "Who teaches it",
    "duration": "2:02:28",            // video length
    "video": "/Users/me/Movies/…/01.mp4"  // video file; the page plays it from <slug>/video with seeking
  }
}
```

Entries in `sources` can carry these extra fields:

- `"by": "ai"`: found by the project-prep AI. Local paths it adds start as `"approved": false`. They become `true` only after the learner clicks Allow under Sources on the learning page; only then can the in-page AI read them.
- `"approved": false, "denied": true`: the learner clicked Deny.
- `"by": "learner"`: brought by the learner when creating the project (see "Learner materials").
- Paths the learner wrote in by hand (no `by`, no `approved`) are readable as before.

Whatever the fields say, `/`, the home directory itself, parents of the home directory, and secret directories (`~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.claude`, etc.) are never readable. If `sources` points at sensitive files (keys, passwords), say in `note` that the AI should only look at the structure and never write the contents out.

### Learner materials

When creating a project, the home page accepts files by drag-and-drop or the paperclip button, and `POST /api/new` takes them as `{q, files: [{name, data}]}` with `data` in base64 (request body limit 20 MB).

- Up to 5 files, each up to 5 MB, 12 MB in total. Allowed: Markdown, plain text, common code and data formats, and PDF.
- Each name is reduced to its basename; control characters and `:*?"<>|` are stripped; a leading dot is removed; the extension must be on the allowed list. A PDF must start with `%PDF-`. A text file must not contain NUL bytes; text longer than 1,000,000 characters is truncated.
- Files are saved in `<slug>/files/`. A name that already exists gets `-2`, `-3`, and so on.
- Errors: 400 `files` (not an array, more than 5, or bad data) or `file_type`; 413 `file_size` or `files_size`. The response includes the offending `name`. If any file fails, no project is created.

Each saved file becomes a source:

```jsonc
{ "path": "/Users/me/.vibe-learning/<slug>/files/paper.pdf", "note": "…", "by": "learner", "approved": true }
```

URLs in the first question (up to 5, trailing punctuation removed) become `{ "url": "…", "note": "…", "by": "learner" }`. Learner sources come first. When project prep finishes, the sources it found are appended after them, skipping any URL or path already listed.

The file viewer on the learning page (`GET /<slug>/api/file`) returns 415 for PDFs; they are for the AI to read and are not shown as text.

### Ledger

`ledger` holds three lists of short strings: `mastered`, `misconceptions`, `metaphors`. On every write the lists are cleaned: whitespace collapsed, each item cut to 120 characters, empty items dropped, duplicates dropped (ignoring case and trailing punctuation), and only the newest 12 items kept per list.

The tutor adds to it by writing one extra NDJSON line at the end of an answer, with only the new items:

```json
{"t":"ledger","mastered":["…"],"misconceptions":["…"],"metaphors":["…"]}
```

This line is never rendered. `ledgerOf` in `answer-parse.js` reads it, and `keepBlocksText` keeps it when unfinished narration is dropped before a tool call. After the answer is saved, the service merges the new items into `topic.json`. If that fails, the answer is still saved.

`PUT /<slug>/api/ledger` with body `{ledger}` replaces the whole ledger (cleaned the same way). The Ledger dialog on the learning page uses it to edit or delete items.

## data/qa/<id>.json: one Q&A

```jsonc
{
  "id": "q1a17c555744",               // same as the file name
  "at": "2026-10-27T00:00:00.000Z",
  "q": "The learner's question",
  "thread": "mvqp1x2abc",              // optional: which note page it is on; absent means the main page
  "anchor": { "qa": "<qa id>", "start": 30, "end": 38, "text": "the selected text" },  // only on the first Q&A of a note: which answer and which span it grew from
  "retell": { "qa": "<qa id>" },      // only on the first Q&A of a retelling page: which answer is being retold. Retelling pages also use thread, but do not hang under the original answer
  "mode": "transfer",                  // optional: this question came from the "test me with a new condition" button
  "target": "<qa id>",                 // with mode "transfer": the answer whose model is being tested
  "guide": "predict",                  // optional: "Predict first" was on when this was asked
  "lesson": { "part": "learn", "no": 2, "from": 1260, "to": 3900, "raw": "/…/source/part-2.md" },
                                       // course notes only (written by the course tool): part is pre (preview), learn, or review;
                                       // learn blocks also carry the block number, the start and end second in the video, and the transcript file. Notes do not count as learner questions
  "near": "<note qa id>",              // only on questions asked on the main page of a course project: which note block the learner was looking at; the answer is placed after that block
  "color": "red",                      // optional, only on the Q&A that carries anchor or retell: the color the learner gave this page (note). One of red, pink, coral, orange, brown, sand, lime, green, mint, teal, cyan, sky, indigo, violet, purple, magenta, gray, slate
  "blocks": [                          // the answer: text, view, saved, fold (a prediction question, kind quiz); format in answer-spec.md. Course notes also have img, raw folds and one-figure-per-page steps, see below
    { "t": "text", "md": "……" },
    { "t": "view", "kind": "flow", "…": "…" }
  ],
  "interrupted": true,                 // optional: the answer was cut off (timeout, error); what was received is saved
  "retried": "2026-10-28T00:00:00.000Z", // optional: the learner clicked Retry; this is when it was re-answered. at stays the time of the first ask
  "marks": [                           // optional: spans the learner highlighted in this answer
    { "start": 12, "end": 40, "text": "the highlighted text" }  // offsets in the answer text (textContent); if they no longer match, the text is searched for
  ],
  "qmarks": [                          // optional: spans the learner highlighted in their own question; offsets are into q
    { "start": 0, "end": 4, "text": "the highlighted text" }
  ]
}
```

`mode`, `target` and `guide` come from the page's request meta. The next turn reads them through `<last_turn>`: after a transfer question, the learner's reply is treated as their reasoning to check; after a predict-first question, as their guess. A retry keeps the original `mode`, `target` and `guide`.

### Kept mental models and review

A figure the AI draws on a retelling page (`kind: "draw"`) can be kept with the bookmark icon (「收进思维模型」, "Keep as mental model"). Keeping it adds `"kept": "<time kept>"`; the Mental models section on the home page lists these figures. Clicking again removes the field.

A kept figure may also carry its blind-review state:

```jsonc
{ "t": "view", "kind": "draw", "title": "…", "svg": "<svg…>", "kept": "2026-11-01T00:00:00.000Z",
  "review": { "intervalDays": 4, "dueAt": "2026-11-06T00:00:00.000Z", "count": 2, "lastAt": "2026-11-02T00:00:00.000Z" } }
```

- No `review` means it is due one day after `kept`.
- `POST /<slug>/api/review` with body `{qa, i, grade}` (`i` is the block index, `grade` is `"good"` or `"fuzzy"`) updates it. `good` moves the interval up one step through 1, 4, 14, 30, 60 days and stays at 60; `fuzzy` resets it to 1 day. `count` goes up by 1, `lastAt` is now, `dueAt` is now plus the interval. The file is written atomically and the home-page cache entry is dropped. The block must be a kept `draw` view, or the response is 404.
- `GET /api/home` returns each model with `review` (filled with the default when missing), `due` (whether it is due now), `ask` (the original question of the answer being retold) and `states` when the figure has them.

### States

A `draw` view may have `states`: 2 to 4 short non-empty names, each at most 12 characters, numbered from 0.

```json
{"t":"view","kind":"draw","title":"…","alt":"…","states":["low temp","high temp"],"svg":"<svg viewBox='0 0 720 300'>…<g data-state='0'>only in low temp</g><g data-state='1'>only in high temp</g></svg>"}
```

Elements in the SVG carry `data-state="0"` or `data-state="0,2"`; unmarked elements show in every state. The page draws a segmented bar under the figure to switch states. SVG download keeps only the current state; the home page shows state 0; Obsidian export writes one SVG per state.

`checkTopic` in `render.mjs` warns when: the SVG has `data-state` but there is no `states`; `states` is not 2 to 4 non-empty names; a name is longer than 12 characters; `states` is set but no element has `data-state`; a `data-state` value is not numeric or is out of range.

### Steps figures

A step-through figure (`kind: "steps"`, paged with the 「上一步」/「下一步」 (Previous/Next) buttons) has two forms. Each page's words go in one of two places: `say` is the plain text of the sentence already drawn in the figure, not shown again on the page but used by the table of contents, search and later answers (narrating while drawing); `md` is the old form, shown above the figure.

- Used by in-page AI answers: one complete figure, `{"t":"view","kind":"steps","title":"……","alt":"……","steps":[{"say":"the sentence in the figure on page 1"},{"say":"……"}],"svg":"<svg…>"}`. Elements are marked `data-step="2"` (appears from page 2) or `data-step="2-3"` (only on pages 2 to 3); the figure lights up to the current page; unmarked elements are always shown. Sentences in the figure are wrapped in `data-say="3"`: it appears on page 3 and fades on later pages.
- Used by course notes (written by the course tool): one figure per page, each step with its own `svg`: `{"t":"view","kind":"steps","title":"……","alt":"……","steps":[{"svg":"<svg…>","say":"the sentence in this page's figure"}]}`. Earlier pages' sentences are drawn faded when the figure is made.

### Course-only blocks

Two more block types appear only in course notes (written by the course tool, never by the in-page AI):

- `{"t":"img","items":[{"src":"media/name.jpg","caption":"caption"}]}`: a row of screenshots; click one to enlarge.
- `{"t":"fold","kind":"raw"|"quiz","title":"……","md":"……"}`: a collapsed section. `raw` is the teacher's own words; `quiz` is a self-test (the title is the question, the body is the answer). The in-page AI also writes `quiz` folds (prediction questions); `raw` from the AI is ignored.

In course projects, times in the text (`0:41`, `0:41:12`, as h:mm or h:mm:ss; `0:21–1:05` counts as one) become links that seek the video.

### Pages

A retelling page is a run of Q&As with the same `thread`, the first one carrying `retell`. It lives under the retelling collection, not in the sidebar of the original page.

A note is a run of Q&As with the same `thread`; it hangs on the answer of the `anchor.qa` Q&A and appears in the sidebar of whatever page that Q&A is on. Notes can grow notes of their own, any number of levels deep.

Fields left by older versions (`root` and `base` in `topic.json`; `tier`, `focus`, `angles`, `ctx`, `pano`, `extra` in Q&As; `data/meta/map.json`) are no longer used and are harmless. A Q&A's `extra` is still shown after the original answer.
