# HTML Notebook

[中文](README.zh-CN.md)

**A place to keep the HTML your AI writes: find it, edit it in place, and share it with every AI you use.**

![A page in HTML Notebook, with the contents open](docs/page.png)

Ask an AI for a report, a plan or a comparison and you get a good-looking HTML file. Then it sits in some folder, you cannot change a word without asking again, and the next conversation knows nothing about it.

HTML Notebook puts these files in one folder, `~/html-notebook`, and adds what was missing:

- **Contents.** A bar at the top of every page opens every folder.
- **Edit.** Press Edit and type on the page itself. Only the words you change are changed in the file.
- **Live.** When an AI rewrites a page that is open, it reloads. When the file is moved, the page goes along.
- **Copy.** One press gives you the page as a single HTML file, pictures included, to send to someone.

Since Claude Code, Codex and Antigravity all read and write the same folder, it is also **a memory they share**: what you worked out with one, the others can look up.

## Install

You need [Node.js](https://nodejs.org) 20 or newer and [git](https://git-scm.com).

```sh
npx github:mindtravel/html-notebook install
```

It prints the address of your first page. Open that in your browser, and start a new conversation with your AI.

In Codex, also run `/hooks` once and trust the two new hooks. Codex asks this of every hook.

## Bring in what you have

Send this to your AI:

> Use the html-notebook skill to bring in the web pages and project notes I already have. Show me a list first, copy only what I agree to, and leave the originals where they are.

After that, just talk: "note this down", "what did we decide about the kitchen?", "make a page that compares these three".

## What the AI is told

- When a conversation begins: the names of your folders, two levels deep. Not the pages themselves.
- After it writes a page: what is wrong with it, as a compiler would say it.

```
Travel/Lisbon.html:12  <div> is never closed
Travel/Lisbon.html:20  map.png is not beside the page
Just fix this file.
```

When pages are moved or renamed, the links between them are corrected.

## Your files

Pages are ordinary `.html` files in ordinary folders. There is no database and no account. Move, rename and delete them as you like; without HTML Notebook they still open in any browser.

A git repository in the folder keeps a snapshot when a conversation begins, at most one every half hour, so an earlier version can be brought back.

## What works where

| | |
|---|---|
| Windows | Used daily |
| macOS, Linux | Passes the tests, little used so far. Copy saves the file instead of putting it on the clipboard, and nothing starts at login: the next conversation starts it |
| Claude Code, Codex, Antigravity | Skill and automatic checks |
| Other AIs that can run commands | Give them [`skill/SKILL.md`](skill/SKILL.md); they run the check themselves |

## Privacy and safety

- HTML Notebook sends nothing anywhere. **An AI that reads a page sends it to its own provider**, as with any file.
- A small program runs in the background and listens on `127.0.0.1` only. It edits and copies pages for whoever has the key in your notebook folder, and does not serve pages.
- Pages are web pages: scripts in them run, and could use that key to change other pages. Do not put pages you do not trust in the notebook.
- The installer adds a skill and hooks to the settings of the AIs it finds, and keeps a copy of each settings file first (`*.before-html-notebook`).

## Update and remove

```sh
npx github:mindtravel/html-notebook install     # again, to update
npx github:mindtravel/html-notebook uninstall   # your pages stay
```

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Licensed under [MIT](LICENSE).
