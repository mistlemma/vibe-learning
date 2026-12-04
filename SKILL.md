---
name: vibe-learning
description: Open and manage Vibe Learning, a local web app where you ask a question and an AI tutor answers while drawing a diagram of the idea. Use only when the user names Vibe Learning explicitly, in English or Chinese, for example "/vibe-learning", "open Vibe Learning", "learn X with Vibe Learning", "how do I use Vibe Learning", "update / fix / uninstall Vibe Learning", "let Vibe Learning read my files", 「打开 Vibe Learning」「用 Vibe Learning 学 X」「Vibe Learning 打不开」「卸载 Vibe Learning」.
---

# Vibe Learning

The folder this skill lives in (the Base directory above, usually `~/.claude/skills/vibe-learning`) is the whole app. Learning happens in a browser page; Claude Code only opens, updates and repairs it. Below, `$VL` means that folder.

Speak the user's language: reply in Chinese if they wrote in Chinese, in English if they wrote in English. Keep it plain and short, and skip technical details unless they ask.

## Open

```
open -a "Vibe Learning"
```

This starts the local service in the background (`http://127.0.0.1:4178`) and opens the home page in the browser. If the app is missing, run `node "$VL/setup.mjs"` to rebuild the icon and open the home page. If there is no `node` on PATH, use `~/.vibe-learning/_node/bin/node`.

Then tell the user in a sentence or two that the home page is open. If it is their first time, or they ask how it works, explain it with "How to use it" below.

## Learn something ("learn X with Vibe Learning")

Start a project with the user's exact words as the first question. Pass the text through stdin so quotes and newlines survive:

```
node "$VL/serve.mjs" new --stdin <<'EOF'
<the user's words, verbatim>
EOF
```

The command starts the service if needed, creates the project, prints its URL and opens it. The page answers the first question by itself. Tell the user the answer is coming in the browser.

Links in the first question are added to the project's sources. To study the user's own files (Markdown, text, code or PDF, up to 5 files of 5 MB each), have them drop the files on the home page or use the paperclip there; the files are copied into the project's `files/` folder and the first questions become a reading route through them.

## How to use it (tell the user)

- Type what you want to learn on the home page and press Enter. The AI explains while it draws; step-by-step pictures have a pager, and the ← → keys also flip pages.
- Select any passage you don't understand and click "问 Claude". The Q&A opens beside it; you can keep asking there or expand it into a full page.
- Hover over an answer to retry it or delete it. Use the download icon on a picture to save it as an SVG file.
- To check your understanding, click the retell icon at the top right of an answer and explain it in your own words. The AI draws your version and corrects it. You can keep the corrected picture in "思维模型" (mental models) on the home page.
- Kept models come back for review on a spaced schedule (1, 4, 14, 30, 60 days). On the home page, switch to "盲测复习" (blind review): the picture is blurred, you recall it from the title and the original question, click to reveal, then mark "记住了" (got it) or "有点模糊" (fuzzy).
- "换个条件考我" under an answer changes one condition and asks you to reason out what happens before the AI explains. The "先让我猜" toggle next to the input asks for your guess first on every new question.
- Some pictures have a row of states under them (e.g. before / after). Click to switch.
- "账本" (ledger) in the top bar shows what the AI has noted you mastered, got wrong, and the metaphors you use. Edit or delete any item there.
- "导出" (export) in the top bar saves the project as Markdown; each model card on the home page has an export icon too. With an Obsidian vault configured (see Settings) it writes into the vault instead.
- "资料" in the top bar lists the notes the AI saved for this project. "来源" lists the project's sources; local folders the AI suggested are only read after you allow them there.
- Answers use the user's own Claude Code quota (Opus by default), which costs more than ordinary chat. Learning records stay on this machine in `~/.vibe-learning/`.

## Settings

Everything lives in `~/.vibe-learning/`. Edit the JSON by hand. When a file already has other keys, add or change only the key in question.

**`profile.json`** describes the learner to the tutor, e.g. `{"learner": "Knows Python, new to networking. Prefers concrete examples."}`.

**`settings.json`** controls models, limits and file access. All keys are optional:

| Key | Meaning | Default |
|-----|---------|---------|
| `model`, `effort` | Model and effort for answers | `opus`, `high` |
| `cardModel`, `cardEffort` | For the short answers in side cards | same as `model`/`effort` |
| `prepareModel`, `prepareEffort` | For setting up a new project | same as `model`/`effort` |
| `timeoutMs` | Stop an answer that runs longer than this | `300000` (5 min) |
| `maxRuns` | Answers that may run at the same time | `4` |
| `readDirs` | Extra folders every project may read, e.g. `["~/code/my-app"]` | none |
| `readAnywhere` | Let the tutor read any file on the machine | `false` |
| `env` | Extra environment variables for `claude`, e.g. a proxy or API base URL | none |
| `obsidianVaultDir` | Obsidian vault to export into, e.g. `"~/Documents/Notes"` | none (export downloads a `.md`) |

`effort` is one of `low`, `medium`, `high`, `xhigh`, `max`. Changes apply from the next question.

### Exporting to Obsidian

Set `obsidianVaultDir` to the vault's folder. It must be an absolute path (or start with `~/`) to a folder that exists. The service refuses `/`, the home folder itself and secret folders. Exports go to `<vault>/Vibe Learning/<title>.md`, with figures as SVG files in `<vault>/Vibe Learning/assets/`, embedded with `![[...]]`. Exporting the same project again overwrites its own note only; a different note with the same name is left alone and the export gets a new name. Without a vault, the export downloads a `.md` file with the figures inline.

### Letting it read files on this computer

By default the tutor reads only the project's own folder, plus local sources the learner allowed under "来源". Two wider options exist:

- **`readDirs`** adds specific folders. The service refuses `/`, the home folder itself and secret folders such as `~/.ssh`, `~/.aws`, `~/.gnupg` and `~/.claude`.
- **`readAnywhere: true`** lets it read every file except those secret folders. Before turning it on, tell the user plainly: the tutor can then read any file on this computer, and it also browses the web. A web page could hide instructions that trick it into reading private files, and **anything it reads could be sent out over the network**. Only set it after they agree. To turn it off, remove the key.

## Update

```
bash "$VL/install.sh"
```

This downloads the latest version, rebuilds the icon and restarts the service; learning records are untouched. Pass on the "installed" message it prints at the end.

## Troubleshooting

- **Clicking the icon does nothing, or the home page won't load:** run `node "$VL/serve.mjs"` and read what it says. The log is `~/.vibe-learning/server.log`. If the port is taken, tell the user which program holds it.
- **The page says it can't find the `claude` command:** Claude Code moved or was reinstalled. Run `node "$VL/setup.mjs"` to rebuild the icon.
- **The page says "not logged in":** have the user run `claude` in a terminal and log in.
- **The page says it can't reach Claude:** first check that Claude Code works in the terminal. If they need a proxy, have them turn it on. A proxy set in `~/.zshrc` is picked up each time the icon is clicked, so after changing it run `node "$VL/serve.mjs" stop` and click the icon again. A proxy can also go in `settings.json` under `env`.
- **Usage limit reached:** wait until the quota resets.
- **An answer timed out:** it was saved as far as it got. Retry it, or raise `timeoutMs`.

## Uninstall

Run `node "$VL/serve.mjs" stop`, then remove `Vibe Learning.app` from Applications, the "Vibe Learning" shortcut on the Desktop, the `$VL` folder, and `~/.vibe-learning/_node/` (the bundled Node.js, if the installer downloaded one). Learning records are in `~/.vibe-learning/`; ask the user whether to delete them.

## Changing it

To change the pages, the answer style, or the AI behind it, open a Claude Code session in `$VL` and read `AGENTS.md` first.
