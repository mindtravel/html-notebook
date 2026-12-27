# Guide

[简体中文](guide.zh-CN.md)

It is installed in the language of your computer. To choose, install with `install en` or `install zh`; run it again to change.

In Codex, run `/hooks` once after installing and trust the two new hooks. Codex asks this of every hook.

## What the agent is told

- When a conversation begins: the names of your folders, two levels deep. Not the pages themselves.
- After it writes a page: what is wrong with it, as a compiler would say it.

```
Travel/Lisbon.html:12  <div> is never closed
Travel/Lisbon.html:20  map.png is not beside the page
Just fix this file.
```

When pages are moved or renamed, the links between them are corrected.

## Writing in pages that do something

While you write in a page, clicks, right clicks, the wheel and the keys are yours, and what the page does with them (turning a slide, say) rests. Press "Use page" in the bar to use it: turn to the next slide, say, then press "Write on".

Scripts of a page can tell that it is being written in by `data-editing` on `<html>`.

## Your files

Pages are ordinary `.html` files in ordinary folders. There is no database and no account. Move, rename and delete them as you like; without HTML Notebook they still open in any browser.

A git repository in the folder keeps a snapshot when a conversation begins, at most one every half hour, so an earlier version can be brought back.

## What works where

| | |
|---|---|
| Windows | Used daily |
| macOS, Linux | Passes the tests, little used so far. Copy saves the file instead of putting it on the clipboard, and nothing starts at login: the next conversation starts it |
| Claude Code, Codex, Antigravity | Skill and automatic checks |
| DSH 0.3 | Skill; automatic checks once `github:mindtravel/html-notebook` is added as a plugin in DSH. Pages open there to be read, without the bar |
| Other agents that can run commands | Give them [`skill/SKILL.md`](../skill/SKILL.md); they run the check themselves |

## Privacy and safety

- HTML Notebook sends nothing anywhere. **An agent that reads a page sends it to its own provider**, as with any file.
- A small program runs in the background and listens on `127.0.0.1` only. It edits and copies pages for whoever has the key in your notebook folder, and does not serve pages.
- Pages are web pages: scripts in them run, and could use that key to change other pages. Do not put pages you do not trust in the notebook.
- The installer adds a skill and hooks to the settings of the agents it finds, and keeps a copy of each settings file first (`*.before-html-notebook`).

## Update and remove

```sh
npx github:mindtravel/html-notebook install     # again, to update
npx github:mindtravel/html-notebook uninstall   # your pages stay
```
