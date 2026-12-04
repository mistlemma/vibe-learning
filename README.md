# Vibe Learning

Type what you want to learn. The AI answers and draws the idea as it goes: the parts, how they connect, and the rule underneath. Once the picture makes sense, you can work out the next step yourself.

It runs on your own Mac and uses your own Claude Code.

![Home page: type what you want to learn](docs/images/home.png)

![A step-by-step figure: each page adds one change, with the explanation drawn next to it](docs/images/step.png)

![The last page shows the whole picture](docs/images/answer.png)

## What it does

- **Every answer comes with a diagram the AI draws itself.** Labels use the real terms, each with a plain-language gloss. When the answer is a sequence, the figure pages through it one change at a time, like a teacher drawing on a whiteboard.
- **Select anything you don't get and ask about it.** The follow-up sits in a note beside the answer. Notes can open as full pages, and you can keep selecting and asking inside them.
- **Your path is kept.** A table of contents on the left, a map at the top, and colors for the pages that matter.
- **Retell.** Explain an answer in your own words. The AI draws your version, compares it with the real one and fixes what's off. Keep the corrected figure as a mental model on the home page.
- **Blind review.** Kept models come back on a spaced schedule (1, 4, 14, 30, 60 days). The figure is blurred; you recall it from the title and the original question, reveal it, and mark whether you remembered.
- **Test the model, not the memory.** "换个条件考我" (change a condition) gives you a new situation to reason through before any answer. "先让我猜" (predict first) asks for your guess before the explanation.
- **Figures with states.** One diagram can switch between 2–4 conditions (before/after, low/high) with a small toggle under it.
- **A ledger per project.** The tutor keeps short lists of what you've mastered, what you got wrong, and the metaphors you've built. You can edit or delete any item. New projects are told which models you already have, so the tutor can point out real parallels.
- **Bring your own material.** Drop Markdown, text, code or PDF files on the home page, or paste links in your first question. The first questions become a reading route through them.
- **Export to Obsidian.** Export a project or a single model as Markdown with frontmatter and the diagrams as SVG, either as a download or straight into your vault.
- **Everything stays local.** Learning records live on your machine, and questions go through your own Claude Code login and quota.

## Install

You need a Mac with [Claude Code](https://claude.com/claude-code) installed and signed in.

**Option 1 (recommended):** open Claude Code and send it:

```
Install Vibe Learning for me: https://github.com/mistlemma/vibe-learning
```

It takes a minute or two. When it's done, the home page opens in your browser, a "Vibe Learning" icon appears on the Desktop, and Claude tells you how to use it.

**Option 2:** open Terminal, paste this line and press Return:

```
curl -fsSL https://raw.githubusercontent.com/mistlemma/vibe-learning/main/install.sh | bash
```

### For Claude: how to install it for the user

1. Run `curl -fsSL https://raw.githubusercontent.com/mistlemma/vibe-learning/main/install.sh | bash` in a terminal. It checks that Claude Code is installed, puts the app in `~/.claude/skills/vibe-learning/` (which is also a skill, so the user can type `/vibe-learning` later), downloads a private Node.js into `~/.vibe-learning/_node/` if there's no Node 18+, adds an app to Applications and a Desktop shortcut, and opens the home page. No admin password needed.
2. If it fails, follow the error message. It's usually the network: if GitHub or nodejs.org needs a proxy, ask the user to turn it on and run it again.
3. When it finishes, pass the final "installed" message to the user as is.

## Using it

- **Open:** click "Vibe Learning" on the Desktop (it's also in Applications, and you can drag it to the Dock), or type `/vibe-learning` in Claude Code.
- **Learn:** type what you want to learn on the home page and press Enter. You can attach files with the paperclip or by dropping them on the box. Step-by-step figures have a pager; the ← → keys work too.
- **Ask about a passage:** select it and click "问 Claude".
- **Retell:** hover over an answer and click the retell icon at its top right.
- **Review:** on the home page, switch the mental models to "盲测复习" (blind review). Cards that are due come first, with a count on the toggle.
- **Ledger and export:** "账本" (ledger) and "导出" (export) are in the top bar of a project. Each model card on the home page also has an export icon.
- **Retry, delete, save:** hover below an answer to retry or delete it (deleted items move to `_deleted/`; nothing is erased). The download icon on a figure saves it as SVG.
- **Files and sources:** "资料" in the top bar lists notes the AI saved for you. "来源" lists the project's sources; local folders the AI suggests are read only after you allow them.
- **Closing the page is fine.** The local service runs the answer, so it finishes and saves even if you close or reload the page. Only the stop button stops it.

## Good to know

- **It uses your Claude Code quota.** Answers run on Opus with real thinking time and usually take a minute or two, which costs more than normal chat.
- **Learning records** are in `~/.vibe-learning/`, on your machine only.
- **What the AI can touch:** it can search the web. It can read only the project's own folder and folders you allowed under "来源", and write only to the project's `files/`. It can't run commands. Folders that hold secrets, such as `~/.ssh`, `~/.aws`, `~/.gnupg` and `~/.claude`, are never readable, whatever the settings. To let it explain code or apps on your machine, tell Claude Code "let Vibe Learning read files on my computer"; it will explain the risk first (what it reads could leave your machine over the network).
- **Settings:** `~/.vibe-learning/profile.json` says who you are (`{"learner": "..."}`) so answers pitch at the right depth. `~/.vibe-learning/settings.json` sets the model and effort (`model`, `effort`, plus `cardModel`, `prepareModel` and friends), the answer timeout (`timeoutMs`, 5 minutes by default), extra readable folders (`readDirs`), environment variables for `claude` (`env`), and your Obsidian vault (`obsidianVaultDir`). See `SKILL.md` for the full list.
- Mac only for now. The interface is in Chinese. Ask in English and the answers and diagram labels come back in English.

## Update and uninstall

- **Update:** tell Claude Code "update Vibe Learning", or run the install command again. Learning records are left alone.
- **Uninstall:** tell Claude Code "uninstall Vibe Learning". It stops the service and removes the icon, the app and the `~/.vibe-learning/_node/` it downloaded. It asks before deleting your learning records.

## Using Codex or another AI

Only Claude Code is supported today. The app calls Claude in one place: `startAgent()` in `agent.mjs`. To switch to Codex or another command-line AI, give this repo to your AI, have it read "Switching to another AI" in `AGENTS.md`, and change that one function.

## How it works

```
page in the browser  ⇄  serve.mjs (local service, 127.0.0.1:4178)  ⇄  claude -p (your Claude Code)
                              │
                   ~/.vibe-learning/<project>/: Q&A, files
```

The page sends the question and the context of the current page to the local service. The service runs your Claude Code and streams the answer back; the page draws it as it arrives, and the service saves it when it's done. The answer format and drawing rules are in `answer-spec.md`, the reasoning behind the design is in `docs/design.md`, and `AGENTS.md` is the place to start before changing anything.

## License

[MIT](LICENSE). The bundled libraries (marked, DOMPurify, KaTeX) and their licenses are listed in [`vendor/`](vendor/README.md).
