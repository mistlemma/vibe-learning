# Vibe Learning: notes for the AI that maintains it

Read this page first in every new session. It covers what the product is, how it runs, and the rules for changing it. Claude Code reads it automatically when a session starts in this directory (`CLAUDE.md` points to it), and Codex reads it too. The human-facing guide is `README.md`; the reasons the pages and answers look the way they do are in `docs/design.md`.

**If there is a `local/` folder on this machine** (not tracked by git), it holds the maintainer's own notes. Read `local/NOTES.md` first; it adds to this page and takes precedence over it.

The learner (the user you work with) writes in Chinese. Reply in Chinese, in plain words, with few abbreviations or jargon.

Language of the repo: code comments and UI strings stay in Chinese. Docs (`README.md`, `AGENTS.md`, `schema.md`, `docs/`, `answer-spec.md`, `topic-spec.md`, `SKILL.md`) are in English.

## One-minute overview

A small learning app that runs on the learner's own computer. The learner types what they want to learn on the home page and the AI answers. Every answer comes with a figure the AI draws itself (SVG) to help them build a mental model. When the subject has an order, the figure is revealed page by page while it is explained: each page shows one change, and the sentence explaining it is drawn inside the figure next to it ("Step through (steps)" in `answer-spec.md`). If part of an answer is unclear, the learner selects it and asks about it; that Q&A goes into a note beside the answer, and notes can expand into full pages. The table of contents on the left and the map at the top record how the questions grew. To check understanding, the learner clicks the icon at the top right of an answer box to open a retelling page and explains it in their own words; the AI draws the model they described, compares it with the correct one and fixes it. Corrected figures can be kept as mental models on the home page, where they come back for blind spaced review.

```
Page in the browser  ⇄  serve.mjs (local service, 127.0.0.1:4178)  ⇄  claude -p (the learner's own Claude Code login and quota)
                                  │
                   ~/.vibe-learning/<project>/: topic.json, data/qa/<id>.json, files/
```

- **Install**: `install.sh` puts this folder at `~/.claude/skills/vibe-learning/` (it is itself a Claude Code skill, with `SKILL.md` at the root), downloads Node into `~/.vibe-learning/_node/` if no suitable one is found, then runs `setup.mjs`: builds the Mac app icon, puts a shortcut on the desktop, opens the home page. Running `install.sh` again updates it.
- **Open**: click the "Vibe Learning" icon, or run `node serve.mjs`; both do the same thing. If the service isn't running, it starts in the background, then the home page `http://127.0.0.1:4178/` opens in the browser. The service runs until shutdown. Typing `/vibe-learning` in Claude Code also works (it follows `SKILL.md` to open the app).
- **New project**: the learner types a sentence on the home page → `POST /api/new` creates `<project>/topic.json` (with `preparing`, and the first question stored in `pendingAsk`, any length) → the page goes to `/<project>/`, sees `pendingAsk` and starts answering it (the service removes it when the answer starts, so a refresh doesn't ask again; the old `?ask=` still works). Files attached on the home page and URLs in the question become learner sources (see `schema.md`, "Learner materials"). On the command line, `node serve.mjs new --stdin` (or `new "<question>"`) does the same; `SKILL.md` uses it. Meanwhile the service (`prepareTopic`) has an AI follow `topic-spec.md` to pick a title, write a brief, find sources and suggest follow-up questions, and writes them back to `topic.json`. Its prompt carries `<learner>`, `<first_question>`, `<materials>` (learner files and URLs, when any) and `<known_models>` (up to 20 of the most recent kept models from other projects). The page notices the change and swaps in the new title without a refresh.
- **Asking**: the full `answer-spec.md` goes in the system prompt (`--system-prompt`, identical every time, so it can be cached). `buildPrompt()` in `template.html` assembles only the material that changes this time, each piece in its own tag: `<learner>`, `<topic>`, `<sources>`, `<brief>`, `<course>`, `<retell>`, `<chain>` (how this page grew), `<retell_notes>` (misunderstandings from recent retellings), `<ledger>` (what the learner has mastered, their misconceptions, metaphors in use), `<recent_qa>` (the last 5 Q&As, with the text in their figures), `<challenge>` (a transfer challenge: the gist of the answer being tested), `<guide>` (`predict_first` when Predict first is on), `<last_turn>` (whether the previous turn was a transfer challenge or a predict turn, so this message is read as the learner's reasoning or guess; omitted on transfer turns), `<card>`, `<question>`. Empty tags are left out. The prompt goes to `api/ask`; the service (`runs.mjs`) starts `claude -p` via `startAgent()` in `agent.mjs` (Opus at high effort by default, configurable in `settings.json`).
- **The service owns each answer**: the answer is one JSON object per line (text blocks, figure blocks, prediction questions, and an optional hidden ledger line). The service forwards it to the page as it arrives. Disconnecting, refreshing or closing the page has no effect; when the answer is done, the service parses it (`answer-parse.js`, shared by page and service), writes `data/qa/<id>.json` atomically, then merges any ledger line into `topic.json`. `api/rev` includes answers still being written (`runs`), and a reopened page resumes with `api/run-stream?id=`. Only `POST api/cancel` (the Stop button) stops an answer. On timeout (5 minutes by default) it sends SIGTERM, then SIGKILL; whatever blocks were written are saved and marked `interrupted`. At most `maxRuns` answers run at once.
- **What the AI can touch**: it can search the web. By default it can read only this project's folder, paths the learner allowed under Sources (local paths found by the prep AI are written as `approved: false` and need the learner's Allow), and `readDirs` from `settings.json`. `/`, the home directory itself and secret directories are always refused. With `readAnywhere: true` the whole disk is readable, but `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.claude` and the like stay blocked through `--disallowedTools`. It can write only into the project's `files/` and cannot run commands. See `CLAUDE_TOOLS`, `SENSITIVE` and `DENY` in `agent.mjs`.
- **Page security**: the learning page and home page send a CSP (scripts only with the per-response nonce or from `/_vendor/`; images, fonts and requests only from the local service). SVG and Markdown from the AI are cleaned with DOMPurify, external images are removed, and CSS `url(` and `image-set(` are stripped too (escapes, comments and whitespace can't sneak them through). Non-GET requests must come from a local Origin, and every request must have a local Host.
- **Pages update themselves**: an open page polls `api/rev` every two seconds. It reloads when `template.html`, `home.html`, `answer-spec.md` or `answer-parse.js` changes, and refetches the project when `topic.json` changes.

## Switching to another AI

Only `startAgent()` in `agent.mjs` calls `claude -p`. Its input is one block of text (the prompt). Its output must stream text as it is written (`onDelta`), report status while looking things up (`onStatus`), and finally return the full text. To switch to Codex or another command-line AI, change this one function and give the new AI the same permissions that `CLAUDE_TOOLS` describes (web access, read-only access to the project folder, writes only to `files/`, no commands). Check figure quality by actually asking a few questions; the answer format is in `answer-spec.md`.

## Files

| File | Purpose |
|---|---|
| `SKILL.md` | The Claude Code skill (written in English; it talks to the learner in their language): open the app, learn X with Vibe Learning, settings, update, whole-disk reading, troubleshooting, uninstall. Triggers only when Vibe Learning is named explicitly |
| `install.sh` | Install and update (Mac): download to `~/.claude/skills/vibe-learning/`, find or download Node, run `setup.mjs` |
| `setup.mjs` | Post-install: check Claude Code, build the icon, desktop shortcut, open the home page, print a few usage lines for the user |
| `serve.mjs` | The local service and the CLI: `node serve.mjs` opens the home page, `node serve.mjs <project>` opens a project, `new` creates a project, `stop` stops the service, `run` runs it in the foreground. Routes, project prep, sources, review grading, ledger updates, export routes and (soft) deletes live here |
| `agent.mjs` | Starts `claude -p`: arguments (model, permissions, system prompt), timeout, concurrency limit, error classification (`errorCode`), `settings.json` |
| `runs.mjs` | Service-owned answers: subscribe, cancel, save when done (on retry the old copy goes to `_deleted/`), then merge the answer's ledger line |
| `answer-parse.js` | Parses the one-JSON-per-line answers; shared by the service and the learning page (`render.mjs` embeds it in the page). `ledgerOf` reads the hidden ledger line; `keepBlocksText` keeps it |
| `render.mjs` | Fills `topic.json` and the parser into `template.html` per request; the home page's project list and mental models (cached by file mtime; models carry `review`, `due`, `ask`, `states`); `checkTopic` validates a project's data format, including `states` |
| `memory.mjs` | Pure functions for memory: review intervals (`INTERVALS`, `reviewOf`, `isDue`, `nextReview`) and ledger cleaning and merging (`cleanLedger`, `mergeLedger`) |
| `materials.mjs` | Learner materials for new projects: attachment validation (`attachments`), safe file names (`attachName`, `freeName`), URL extraction from the first question (`urlsIn`) |
| `export.mjs` | Export: Obsidian-style Markdown for a project or one model, SVG cleaning and per-state SVGs, vault path checks (`vaultDir`), vault writes (`writeVault`) |
| `template.html` | The learning page, shared by all projects; never edit it for one project. SVG from the AI is cleaned here (scripts and external resources removed, ids prefixed) before it goes into the page |
| `home.html` | Home page: new project (with attachments), past projects, kept mental models with blind review |
| `answer-spec.md` | `# Answer format`: the in-page AI follows it on every answer |
| `topic-spec.md` | `# Start a learning project`: after a project is created, the background AI follows it to pick a title, write the brief and suggest follow-up questions |
| `schema.md` | Data directory, `topic.json`, `data/qa/` formats |
| `check.mjs` | `node check.mjs <project dir>`: validates the data format, then opens the learning page in headless Chrome at wide, medium, large and phone sizes and clicks through every interaction (`window.__VL_STUB` stands in for the local service) |
| `check-more.mjs` | Used by `check.mjs`, not run on its own: headless-Chrome checks for the round-2 features (states, Predict first, transfer challenge, ledger dialog, export on the learning page; blind review on the home page) and their sample data |
| `check-fixtures.mjs` | Sample Q&As for `check.mjs` (one answer using all 11 figure kinds, notes, a retelling, a delete pair). Loaded only into the page headless Chrome opens, never written to a project |
| `test.mjs` | `npm test`: unit tests for parsing, sources, error classification and caching, then a service in a temp directory with a fake claude (`VIBE_LEARNING_CLAUDE`) to test CSP, new projects, sources, deletes, files, service-owned answers, retry, timeout, plus review grading, transfer and predict meta, the ledger, materials and export. Costs no quota |
| `e2e.mjs` | `node e2e.mjs <service URL> <sentence> <screenshot dir>`: drives "type a sentence on the home page → land in the new project → wait for the answer" in real time over the Chrome DevTools Protocol. Spends one real answer's quota |
| `mac/make-app.mjs` | `node mac/make-app.mjs [folder]`: builds "Vibe Learning.app", which runs `node serve.mjs` when clicked. The app stores the node path, this folder's location and the PATH at build time; on each launch it takes proxy settings from a login shell and passes them to claude. Don't rename it: that would break the user's desktop shortcut |
| `mac/icon.svg`, `mac/icon.icns` | The app icon. After changing `icon.svg`, screenshot it with headless Chrome as a 1024 px transparent PNG, scale it to each size with `sips`, and build `icon.icns` with `iconutil`. Don't draw a shadow; macOS adds one |
| `vendor/` | Open-source libraries the page uses (marked, DOMPurify, KaTeX), served from `/_vendor/` by the service, never from a CDN |
| `docs/design.md` | Design notes |
| `docs/learning-science.md` | Research evidence behind the design |
| `docs/images/` | Screenshots used in `README.md` |

The service listens on `127.0.0.1:4178` (change with `VIBE_LEARNING_PORT`); the data directory is `~/.vibe-learning/` (change with `VIBE_LEARNING_HOME`); see `schema.md`. After changing `serve.mjs`, `render.mjs`, `agent.mjs`, `runs.mjs`, `answer-parse.js`, `memory.mjs`, `export.mjs` or `materials.mjs`, run `node serve.mjs` again and it restarts the service automatically. Changes to `template.html`, `home.html` and `answer-spec.md` need no restart; open pages reload within two seconds.

## Routes

All on `127.0.0.1:4178`. Requests with a non-local Host get 403. Non-GET requests need a local `Origin`, and all but DELETE need `Content-Type: application/json`. Request bodies are limited to 1 MB, except `POST /api/new` (20 MB).

- `GET /__vl`: app id, pid and code fingerprint (used to detect a stale service).
- `GET /_vendor/...`: bundled libraries.
- `GET /`: home page. `GET /_course/<id>/`: a course page.
- `GET /api/home`: projects and kept models (with `review`, `due`, `ask`, `states`), and `vault` (whether an Obsidian vault is configured).
- `POST /api/new`: body `{q, files?: [{name, data}]}` with `data` in base64. Creates the project, saves attachments to `files/`, adds learner sources, starts project prep. Errors: 400 `q`, `files`, `file_type`; 413 `file_size`, `files_size`.
- `DELETE /api/project?slug=`: soft-deletes a project.
- `GET /<slug>/`: the learning page. `GET /<slug>/media/<name>`, `GET /<slug>/video`: course media.
- Under `/<slug>/api/`:
  - `GET rev`: change markers, running answers and `vault`.
  - `GET topic`.
  - `GET|PUT|DELETE doc?path=` (DELETE is a soft delete), `GET col?col=`, `POST add?col=`.
  - `POST ask`, `GET run-stream?id=`, `POST cancel`: service-owned answers. `ask` meta may carry `mode: 'transfer'`, `target`, `guide: 'predict'`; these are stored in the Q&A.
  - `POST sources`: allow or deny a source path.
  - `GET files`, `GET file?name=` (415 for PDFs).
  - `POST review`: body `{qa, i, grade: 'good'|'fuzzy'}`; updates the kept model's `review`.
  - `PUT ledger`: body `{ledger}`; replaces the ledger (cleaned).
  - `GET export` (optional `?qa=&i=` for one model): Markdown download.
  - `POST export-obsidian` (optional body `{qa, i}`): writes into the vault. 409 `no_vault` when not configured or invalid; 400 `path` when `Vibe Learning/` is a symlink or resolves outside the vault.

## Making changes

- Page feedback goes into `template.html`; answer-format changes go into `answer-spec.md`; data-structure changes also go into `schema.md`. After a change, run `check.mjs` on every project. For a new interaction, add a check to `check.mjs` (or `check-more.mjs`) and confirm the version before your change fails it.
- Aim for less. Ask the learner before adding a feature. No instruction text on the page. `docs/design.md` records what was tried and removed.
- The answer format and the material sent to the AI never say whether to read files or search the web. The AI decides.
- If you changed a server module (`serve.mjs`, `render.mjs`, `agent.mjs`, `runs.mjs`, `answer-parse.js`, `memory.mjs`, `export.mjs`, `materials.mjs`) while the service is running (`curl --noproxy '*' 127.0.0.1:4178/__vl` responds and its `code` doesn't match the current files), restart it once: open the "Vibe Learning" app (`open -a "Vibe Learning"`), which notices the code change and restarts the service. Pages reload themselves; the service does not.
- Commit to git locally only, and ask the learner before pushing. Commit messages, code comments and docs are public: never include the learner's personal details or their own words.
- Record settled design decisions in `docs/design.md`, with the reason.

## Data

- Don't change or delete the learner's Q&As and files unless they ask. Before changing data, look at which files exist in `data/qa/` and when each was written; the learner may have just asked something on the page.
- If the learner dislikes an answer (hard to follow, too brief, too casual), find the rule in `answer-spec.md` that produced it and change that rule. To redraw existing answers, first copy the project's `data/` and `topic.json` to `_backup/<datetime>-<project>/` in the data directory, then rewrite `blocks` in the new format, leaving the question and times untouched.
- Redrawing an answer that notes refer to: other Q&As' `anchor.text` is text selected in this answer, and the page uses it to find the position. After redrawing, pick the matching span in the new answer, update the `anchor`'s `text`, `start` and `end`, and confirm with `check.mjs` that the notes still line up.

## Testing

- Screenshots only show a static frame; scrolling, overflow and whether figures actually rendered are covered by `check.mjs`. For a look, screenshot with headless Chrome: `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --screenshot=<file> --window-size=1500,1000 --virtual-time-budget=6000 <url>`.
- `node test.mjs` costs no quota: it points `VIBE_LEARNING_CLAUDE` at a fake claude script that emits answers in stream-json form. Run it first after changing the service, the parser or the ask flow.
- To test real questions and project prep, start a separate service with a temporary data directory and port (`VIBE_LEARNING_HOME=<temp dir> VIBE_LEARNING_PORT=4188 node serve.mjs run`), delete it afterwards, and leave the learner's real data alone (don't touch `~/.vibe-learning` in tests). Stop that test service with `VIBE_LEARNING_PORT=4188 node serve.mjs stop`, not `pkill -f "serve.mjs run"`: the learner's own service runs the same command and would be killed too.
- Testing install: `VIBE_LEARNING_SOURCE=<local folder> VIBE_LEARNING_DIR=<temp dir>/skill VIBE_LEARNING_HOME=<temp dir>/data VIBE_LEARNING_APP_DIR=<temp dir>/apps VIBE_LEARNING_DESKTOP=<temp dir>/desktop VIBE_LEARNING_NO_OPEN=1 bash install.sh`. It doesn't touch the real Applications folder, desktop or skill.
- When testing the service from Claude Code's Bash, add `--noproxy '*'` to `curl`, or local requests may be sent to the proxy.
