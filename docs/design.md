# Design notes

Why the pages and answers in Vibe Learning look the way they do. Most of these decisions were made after watching how they worked in real use. Read this before changing the pages, so things that were tried and removed don't come back.

## What it is

Question and answer. The learner asks, the AI answers. The goal is to help the learner build a mental model: what the parts are, how they connect, and which rule sits behind them, well enough to reason and predict on their own. Visuals are the means: every answer draws that model. The AI designs each figure itself as SVG, in any form, with no fixed templates. There are no clickable or draggable interactive figures (too slow).

**Less is better.** Basic figures, concept maps, a panorama view, related topics, "another angle", review, exercises, learning paths and tabs were all tried, found too complex, and removed. Before adding a feature, ask whether it can be left out. What stayed: notes, highlights, the table of contents, the map, page colors, the home page, retelling.

**No instructions on the page.** Hints like "Enter to send…" or "click one to jump…" were all removed. Only status remains (connecting, can't connect, answering, answer interrupted). New users learn how to use it from the Claude that installed it and from `README.md`. When the home page has no projects yet, three clickable questions sit under the input box. They are content, not instructions, and disappear once a project exists.

## Home page and new projects

Opening the app shows the home page: "Vibe Learning" at the top, a large input box (「想学什么？」, "What do you want to learn?"), then the projects (name, last question, number of questions, how long ago), most recently used first. Mental models are at the bottom (see "Retelling").

**Mental models.** Each card shows when it was kept. With two or more models, a small toggle at the top right switches between 「最近收藏」 (Recent) and 「盲测复习」 (Blind review); see "Blind recall and spaced review". The choice is remembered in the browser. Hovering a card shows 「再复述」 (Retell again: opens that retelling page with the cursor in the input box), an export icon (Markdown or Obsidian) and a download icon (SVG). Listing projects and models means reading every Q&A of every project, so the service caches parsed files by modification time and size; it stays fast with many projects.

**New project.** Typing a sentence creates a project. The service creates it immediately and stores the sentence in `pendingAsk` in `topic.json`; the page jumps in and starts answering it. (It used to travel in the URL as `?ask=`, where long questions were cut off and a refresh asked again; changed in 2026-12.) Meanwhile, in the background, an AI follows `topic-spec.md` to pick a title, write the brief, find a few sources and suggest three follow-up questions. When it finishes, the title on the page updates without a refresh. The small house icon at the top left of a project page goes back home.

**Deleting a project.** Hovering a card shows a gray "Delete" at the bottom right. One click turns it into a red "Confirm delete"; a second click deletes. Clicking elsewhere or waiting 5 seconds cancels. Deleted projects are moved into `_deleted/` in the data directory, not erased, and any AI currently preparing or answering for that project is stopped.

**How it opens.** It is a web page in the browser, not an app with its own window (a web page is lighter). On a Mac there is a "Vibe Learning" icon (built by `mac/make-app.mjs`); clicking it runs `node serve.mjs`, so no terminal is needed. The app name will not change: renaming it would break the shortcuts on the user's desktop and Dock.

## Learning page

Laid out like a document editor: Q&As in the middle, notes on the right, table of contents on the left. Before the first question it shows a few starter questions.

Selecting text in an answer brings up a small toolbar:

- **Ask Claude**: the span gets underlined and a note card opens in the sidebar. You ask in the card and the answer appears there, shorter. The card lines up with the span it quotes. Clicking the underlined text opens the card for follow-ups; clicking the card expands it into a full page.
- **Highlight**: a highlighter-style yellow mark, saved. Works on answers and on your own questions. Clicking a highlight lets you remove it or turn it into a note.

**Under each Q&A**, hovering shows gray footer links. "Retry" re-answers the original question in place and swaps the new answer in when done (the old one goes to `_deleted/<project>-重答/`; time, highlights and color carry over from the old one). "Delete" takes two clicks, like deleting a project; when notes hang under it, it reads "delete along with N notes below". These links sit in `.qa-foot`, outside the answer box, so they are not part of the answer text and do not shift highlight offsets.

**At the top right of a figure**, hovering shows small icons: download (saves an SVG with its text and colors), and on retelling pages a bookmark to keep the figure as a mental model. Step-through figures can also be paged with the ← → keys.

**Files and Sources.** Two small top-bar buttons appear only when there is something to show. Files lists the notes the AI saved in `files/` and opens them. Sources lists the project's sources: web pages as links, local paths with Allow and Deny. Local paths found by the project-prep AI are read only after the learner allows them (see "The AI in the page"); a small dot on the button means paths are waiting for a decision.

Every note is also a page that looks like the main page: you can keep asking at the bottom, and select text inside it to add further notes. Notes can be deleted with the same two-click confirmation, and "delete along with N notes below" when notes hang under them. Deleted notes go to `_deleted/<project>-备注/`.

**Top bar.** Only the house (home), Back, the project name (click to go to the main page), Map, and, when there is something to show, Files, Sources, 「账本」 (Ledger) and 「导出」 (Export). Back: every step deeper (opening a note, opening a retelling, jumping from the map) records one step; Back returns to the previous page and scroll position. At the end of the history it goes to the page you came from. Going up (table of contents, title) does not record steps, to avoid loops.

**Table of contents on the left.** Pages only, one per line. Note pages sit under the page they came from, indented one step. The current page has a light blue background and blue text; colored pages show a small color dot at the end of the line. One font, one size; hierarchy comes only from indentation.

**Window size.** When the window is wider than 1440 px, the Q&A column, table of contents, note cards and input box scale up together, up to 1.3x.

**Map.** One block per page, growing left to right; inside a block, one question per line in order. Click a line to jump to it.

**Page colors.** Important note pages can be given one of 18 light colors (yellow is reserved for highlights).

**Input box.** One rounded box with a round button (an up arrow) at the bottom right. The button is gray while the box is empty and turns into Stop while an answer is running.

## Retelling

To check whether you really understand something, explain it in your own words.

- **It does one thing**: draw the model in the learner's head, compare it with the correct one, and fix what is wrong. No scores, no suggested exercises, no reminders, and no limits on what comes after.
- **It starts from the answer box.** Each answer box has an icon at its top right (a speech bubble with a looping arrow), shown on hover. Once an answer has been retold, the icon stays visible and turns blue. Clicking it opens the existing retelling page, or a new one if there isn't one yet.
- **A retelling is its own page**, and the original answer is not visible there (retelling only helps when done from memory). A "See original answer" link at the top goes back to that answer box and flashes it. Otherwise a retelling page works like a note page: you can keep asking, ask Claude, highlight, and color it.
- **No scope to pick.** The page sends the AI this answer, the path that led to it, and the earlier Q&As on the same page. However much the learner retells, the AI compares that much.
- **Retelling collection.** A "Retell" button next to Map in the top bar (shown once a retelling exists) lists one card per retelling.
- **Keeping a mental model.** Every figure the AI draws on a retelling page has a bookmark icon at its top right. Clicking it adds the figure to Mental models on the home page; clicking again removes it.
- **How the AI answers** (the "Retelling" section of `answer-spec.md`): first it draws "the model you described", following the learner's wording and structure, with mistakes in red next to the correct statement and missing parts as dashed empty boxes. Then it corrects that same figure into the right model, with the changes picked out in yellow. If everything was right, it draws only the learner's version.

## Blind recall and spaced review

The home page used to offer a "not reviewed for a while" sort, which listed the models whose retelling page had been quiet the longest. It reminded the learner but did not test anything. It was replaced by blind review, based on two well-supported effects: retrieving from memory strengthens it more than rereading, and spacing the retrievals out works better than massing them.

- In Blind review mode each figure is blurred under a frosted veil. Only the title, the project and the original question show, so the learner first recalls the model. Clicking the card or 「揭晓」 (Reveal) clears the veil.
- After revealing, three choices: 「记住了」 (Got it), 「有点模糊」 (Fuzzy), and a Retell again link. Got it moves the next review out through 1, 4, 14, 30, 60 days; Fuzzy resets it to 1 day. The card then says when to review again (for example, in 4 days).
- Due cards come first, ordered by due date. The order is frozen for the session, so cards don't jump around as they are graded. The Blind review button shows a badge with the number of due cards.
- Models never reviewed are due one day after they were kept. Data format in `schema.md`; the pure functions (`INTERVALS`, `reviewOf`, `isDue`, `nextReview`) are in `memory.mjs`.

## Answers

There is one answer format: `answer-spec.md`. The AI first works out what model to build, what the learner is missing and how it connects to earlier figures. Then it states the rule in a sentence or two, with one figure it draws itself (two only if one really can't carry it), and at most four sentences of text. The learner is here to learn concepts: real technical terms always appear, each followed by a plain-language gloss. Text in figures is written as full sentences, not compressed into code like "other → router", and metaphors never replace the terms.

The answer format and the material sent to the AI never say whether to read files or search the web. The AI decides.

**Sequences are paged.** A figure with several steps laid out at once leaves the reader unsure where to start. So when the subject has an order (a process, the things that happen behind one line of code, the path something travels), or when a figure has more than three or four parts, it is shown page by page, ending with the complete figure. To keep it fast, the AI draws one complete figure and marks each element with `data-step` (the page it appears on); the page reveals elements up to the current page. Drawing a separate figure per page added half a minute to a minute per page, so it was not chosen. Newly appearing elements get a yellow outline shown only on that page.

**Narrate while drawing.** When words and figure sit in two places and say the same thing, the reader has to understand it twice; when one page reveals too much at once, the reader can't keep up. So:

- One page is one change: a "what happened" that fits in one sentence, with the few elements that serve it appearing together (not split per box or arrow, which is too choppy). New things go slowly, familiar things quickly.
- The sentence that explains it is drawn inside the figure, next to the change, and appears with it; there is no caption above the figure. Sentences in the figure are wrapped in `data-say` and fade once you page past them. On the last page, reading the figure's sentences top to bottom gives the full explanation.
- Each thing is said once: arrows and boxes carry only an action or a name; the sentence next to them says what and why.
- Go from the familiar to the new, and say what it is and when it happens; don't stop at what it isn't.

For subjects and principles, teach the general idea. Don't steer the topic toward the learner's own computer settings, apps or other projects unless they ask about their own machine.

## Transfer challenge

Each answer's footer has a 「换个条件考我」 ("Test me with a new condition") button. Retelling checks whether the learner can reproduce a model; this checks whether the model generalizes to a case they have not seen.

- The button sends `mode: 'transfer'` and `target: <qa id>`, and the prompt gets a `<challenge>` tag with the gist of the target answer.
- Round one: the tutor changes one condition (a key premise, a boundary, a parameter pushed to an extreme, or a new setting) and asks the learner to predict what happens. It does not give the answer.
- Round two: the learner's next message is read as their reasoning (the page says so through `<last_turn>`). The tutor compares it with the real mechanism, side by side.
- `mode` and `target` are stored in the Q&A. An answer that is itself a transfer challenge has no transfer button.
- The button lives in `.qa-foot`, outside `.a`, so highlight and anchor offsets, which are computed from the `.a` text, are not affected.

## Predict first

A 「先让我猜」 ("Let me guess first") pill in the input box. It uses the prediction (generation) effect: committing to a guess before seeing the answer makes the explanation stick better.

- It is a toggle, stored in the browser under `vl:guess`. It adds no instruction text to the question, which keeps with "no instructions on the page".
- When it is on, and the question is asked from the main input box, not on a retelling page, not in a note card, not as a transfer challenge, and the previous turn on this page was not already a predict turn, the prompt carries `<guide>predict_first</guide>` and the request meta carries `guide: 'predict'`, which is stored in the Q&A.
- The tutor shows only the setup and asks for a prediction. On the next turn (via `<last_turn>`) it explains the full mechanism and adds a side-by-side figure: your intuition vs the real mechanism.

## States: one figure, several conditions

Comparing the same thing under different conditions (small vs large parameter, on vs off, normal vs failing) would otherwise need one figure per condition, which the eye has to match up. Instead a `draw` figure can declare 2 to 4 `states`. Elements that belong to some states carry `data-state`; the shared base stays still, so switching shows exactly what changed.

- A segmented capsule bar under the figure switches states. Its labels are rendered with CSS `attr()`, so no text enters `.a` and highlight offsets stay put.
- The chosen state survives re-renders (`S.stateAt`). SVG download keeps only the current state; the home page shows state 0.
- `checkTopic` in `render.mjs` warns about malformed states. Format in `schema.md`.

## Ledger and cross-topic links

The tutor has no memory between questions except what the page sends. The ledger gives it a short, durable record per project: what the learner has mastered, misconceptions they have shown, and metaphors already in use.

- The tutor appends a hidden NDJSON line with only new items; the service merges it into `topic.json` after saving the answer. Every later question carries the ledger in `<ledger>`, so the tutor builds on mastered ideas instead of re-explaining them, steers around known misconceptions, and reuses established metaphors.
- Ledger in the top bar opens a dialog where the learner can edit an item inline (saved on change or Enter) or delete it with ×. The learner can see and correct what the tutor believes about them.
- Across projects: project prep gets `<known_models>`, up to 20 of the most recent kept models from other projects. `topic-spec.md` asks the brief to add a section on existing models to compare with, but only when there is a real structural match (same rule, same kind of process or feedback), not just a related topic.

## Materials and export

Learners often start from something they already have: a paper, notes, a codebase. And what they learn should end up in the tools they already use, not stay locked in this app.

- **Materials in.** The home page accepts files by drag-and-drop or the paperclip button (text, code and PDF; limits in `schema.md`). They are saved in the project's `files/`, which the in-page AI can already read, so no new permissions are needed. URLs in the first question become sources too. Project prep gets them in `<materials>`, and with materials the starters become 3 to 5 close-reading steps through the material in order.
- **Export out.** Export on the learning page exports the whole project; an icon on each home-page model card exports one model. The output is Obsidian-flavored Markdown with YAML frontmatter, sections for Q&As, notes, retellings and the ledger, folds as `> [!question]-` callouts, compare views as tables, formulas as `$$`, and figures as SVG (cleaned of scripts and external references, with the light palette applied so they look right outside the app).
- With `obsidianVaultDir` set in `settings.json`, export writes straight into the vault under `Vibe Learning/`, with figures as separate SVG files. Without it, the browser downloads the `.md` with figures inline. The vault path is checked strictly, and an existing note is overwritten only when it came from the same project. Details in `schema.md`.

## The AI in the page

The page sends the question to the service, which runs the local `claude -p` with the learner's own Claude Code login and quota. It does not load CLAUDE.md, skills or MCP (`--safe-mode --strict-mcp-config`), and it runs inside the project directory.

- **It can**: search the web; read this project's folder, the `sources` paths the learner approved, and the `readDirs` in `settings.json`; write to this project's `files/`.
- **It cannot**: run commands; write anywhere outside `files/`; read other files on the computer by default; read `~/.ssh`, `~/.aws`, `~/.gnupg`, `~/.claude` or other secret locations under any setting (`--disallowedTools`).
- **Why only the project folder by default**: the AI reads web pages, and a page can hide instructions aimed at the AI. If it can only read the project folder, a successful injection still can't reach other files. To have it explain code or software on their own machine, the learner can put `{"readAnywhere": true}` in `settings.json` in the data directory, which makes the whole disk readable. Before `SKILL.md` turns this on, it must explain that what the AI reads could be sent out over the network.
- **Paths found during project prep need approval.** The prep AI used to be able to add any path to `sources`, and the in-page AI could then read it, which let one AI that had read web pages grant permissions to another. Now those paths are written with `approved: false` and the learner has to click Allow under Sources. `/`, the home directory itself, its parents and secret directories are rejected outright, even if allowed.
- **The page defends itself too.** The learning page and home page send a CSP: scripts only with the per-response nonce; images, fonts and requests only from the local service; no embedding by other sites. External images in the AI's Markdown are replaced by their alt text (loading an image sends its URL, which could be used to leak what the AI read). In SVG, CSS `url(` and `image-set(` are removed, after undoing CSS escapes, comments and whitespace so they can't be smuggled past the check.

Answers stream: text appears as it is written, and figures build up as their content arrives (`repair` in `answer-parse.js` closes unfinished JSON so it can be drawn early). While the AI looks things up, the page shows "reading xxx" or "searching the web for xxx". The answer format asks it to finish research and saving files before writing JSON in one go. If it still goes off to look something up mid-answer, unfinished narration before that point is dropped and completed blocks are kept.

**The service owns each answer.** Answers used to follow the page's request: a refresh or a closed tab cut the answer off and wasted quota. Now the service holds the running `claude`, and the page only subscribes; the service parses and saves the result. When the page reopens, `api/rev` shows any answer still being written, and the page resumes watching. Only Stop ends an answer. On timeout (5 minutes by default) the service stops it gently, then forcefully after 3 seconds; any finished blocks are saved and marked as interrupted. When the service exits, it stops running `claude` processes and clears prep markers.

**Clear errors.** Not logged in, can't connect, usage limit reached, question too long, timeout, too many questions at once: each has its own message. Unrecognized errors get one line with paths and long strings removed; details go to `server.log`. The rules that classify errors are narrow, so an ordinary error that happens to mention "401" or "network" is not mistaken for a login or network problem.

The AI has no memory. On every question, the answer format goes in the system prompt (identical each time, so it can be cached, saving time and quota). The material that changes goes in the user message, each piece in its own tag: who the learner is, the project, where sources are, the brief, how this page grew, misunderstandings from recent retellings (to correct in passing when relevant), the ledger, the last 5 Q&As on this page (with the text in their figures, so a concept shown in a figure isn't lost on the next turn), the transfer challenge or predict-first guide when they apply, what kind of turn the last one was, whether the question was asked in a note card, and the question itself. Everything in the tags is material, not instructions.

**Language follows the question.** The page UI is in Chinese; if the learner asks in English, the answer and the text in figures are in English. The teaching rules stay the same: real terms with plain glosses, full sentences in figures.

**Prediction questions.** "So if…, then…" is best thought through by the learner first: an answer may end with one collapsed question whose answer opens on click. At most one per answer, none in note cards.

**Single quotes in SVG attributes.** The SVG sits inside a JSON string, where every double quote must be escaped; miss one and the whole line breaks. Single quotes need no escaping.

Default: Opus at high effort. `settings.json` can change the model and effort, with separate settings for note cards and project prep (for example, a faster model for cards). Measured: xhigh takes three to four minutes per question; high usually answers in 25 to 40 seconds, a minute or more when it searches the web; medium is only a few seconds faster but often breaks the JSON (first paragraph as plain text, unescaped quotes in SVG), so the page loses text and figures; low breaks it too.

**Look and feel.** Answer boxes, figure frames and cards use very light layered shadows and thin borders, lifting slightly on hover. Figures sit on a light panel with padding. There is a light and a dark palette sharing one set of variables. Animations are short (100 to 200 ms), with no showy transitions.

The open-source libraries the page uses (marked, DOMPurify, KaTeX) live in `vendor/` and are served by the local service, not a CDN, so the page works when a CDN is unreachable.

## Courses (tooling not in the public release)

The page also supports course projects: one project per video lesson, with the lesson notes on the main page, clickable timestamps in the notes, and the video floating at the bottom right. The tool that builds course projects is not in the public release; the `course` and `lesson` fields in `schema.md` exist for it.
