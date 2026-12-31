# Guide

[简体中文](guide.zh-CN.md)

It is installed in the language of your computer. To choose, install with `install en` or `install zh`; run it again to change.

The pages lie in `~/packup`. To have them elsewhere, install with `install ~/Documents/Pages`.

In Codex, run `/hooks` once after installing and trust the two new hooks. Codex asks this of every hook.

## What the agent is told

- When a conversation begins: the names of your folders, two levels deep. Not the pages themselves.
- After it writes a page: what is wrong with it, as a compiler would say it.
- After you or another agent has changed a page, the next time it uses the folder: who changed which page, and which sentence became which. Only once.

```
Travel/Lisbon.html:12  <div> is never closed
Travel/Lisbon.html:20  map.png is not beside the page
Just fix this file.
```

If it writes a page from what it read before you changed something there, it is told which of your changes are gone, so that it puts them back.

When a page, a file or a folder is moved or renamed, the links to it follow, and so do the links on a page that is moved itself. On Windows that goes for files outside of `~/packup`, too.

## What you can change in a page yourself

Press Edit and click a line to write in it. Enter gives one more line like it, with the same dot and the same size; Backspace in an empty line takes it out. In a card or a cell of a table the new line is in the same box. Pick some words, and **B** and **I** appear above them, to make them bold or italic, and plain again when pressed once more; Ctrl+B and Ctrl+I do the same. Where an editor keeps Ctrl+B for its side bar, press the button, or give the side bar another key there. What is pale, such as a picture or words that a script has drawn, cannot be written in. That, and colours, new cards and tables, is for your agent: leave it a comment in its browser.

The buttons and panels of a page work while you write in it. Its scripts can tell that it is being written in by `data-editing` on `<html>`.

## What you tick, pick and fill in is kept

You can use a page while you read it: boxes to tick, choices, menus, text fields and sliders. What you change is saved into the file of the page by itself, and nothing else in it changes. The next time your agent reads the page, it finds what you picked. Search and password fields are not saved. Nor is what a script has only drawn, and the bar says so.

Each control has a number in the file, like `data-packup="3"`, by which it is known again. The program sees to that; a copy for others has none.

## Running a script with a click

Have your agent put a script beside the page, and on the page a link to it, which may look like a button. A click runs it: it can fetch the latest numbers, say, and write them into the file of the page, and they are on the screen at once. What you have just ticked or typed is saved first, so the script finds it in the file. The bar says the last line of what the script prints, or why it failed.

```html
<a href="update.mjs">Update</a>
```

`.js`, `.mjs`, `.cjs` and `.py` are run, on Windows also `.ps1`, `.cmd` and `.bat`, on macOS and Linux `.sh`. While the mouse is on the link, the bar says what it will run.

## The same looks for several pages

A page looks the way it says; one that says nothing looks the way the browser shows it. To give many pages the same looks, make a folder `Templates` in `~/packup` and put a page in it, say `Templates/Report.html`, with the looks in its `<style>`. A page that is to have them says

```html
<link rel="stylesheet" href=".Report.css">
```

You need not make that file: the next check makes it from the template and puts it beside the page. When you change the template, the pages that name it change along. A copied page has the looks in it.

Call a template `Default`, and every page without a style is given that line. A page that is to be left out can have a `<style>` of its own. Without such a template nothing is added to any page.

## Opening the original

A link on a page may lead to any file or folder on this computer. While the mouse is on it, the bar says where that is. A click opens the file in the program you use for it, and a folder in its own window. A path that stands in the words, like `D:\Films\cut.mp4`, can be clicked as well, as long as something is there.

Programs and scripts outside of `~/packup` are not run, only selected in their folder, and so is any whose path only stands in the words.

## Showing it to others

Copy makes the whole page, pictures and all, one file to paste into a chat. An agent gets the same file with

```sh
node ~/packup/.program/packup.mjs copy "name of the page"
```

For an address anyone can open, have your agent put the page on GitHub Pages. What is there is public.

## Your files

Pages are ordinary `.html` files in ordinary folders. There is no database and no account. Move, rename and delete them as you like; without Packup they still open in any browser.

## Who changed what

Ten seconds after somebody has finished writing, the program puts the change into the git repository in the folder by itself. Its author is “User” or the name of the agent, and its message says which pages have changed. What the same one goes on to write within half an hour is added to that entry, unless the folder is connected to GitHub.

`git log` shows it, or just ask your agent who has changed a page and what it said before. Pages that were deleted are in there, too, and can be brought back.

The program knows your changes when you make them on the page itself, and those of an agent with automatic checks. Everything else, from an agent with only the skill, a script or another editor, has “Others” as its author. Files of more than 10 MB are left out.

For a backup on GitHub, have your agent push the folder to a private repository of yours, and again when it should be brought up to date.

## What works where

| | |
|---|---|
| Windows | Used daily |
| Linux | Passes the tests, little used so far. Copy saves the file instead of putting it on the clipboard, and nothing starts at login: the next conversation starts it |
| macOS | Meant to work as on Linux; this version was not tested there |
| Claude Code, Codex, Antigravity | Skill and automatic checks |
| Cursor, VS Code with GitHub Copilot, Windsurf (now Devin Desktop), Gemini CLI, Trae, Trae CN, CodeBuddy | Skill and automatic checks, made from their documentation and not yet tried in the programs themselves. VS Code has the checks only where there is a `~/.copilot`, and Windsurf only where there is Devin's own folder (`~/.config/devin`, on Windows `%APPDATA%\devin`); otherwise just the skill. In Trae, see that the hooks are on under Settings > Hooks; in CodeBuddy, approve them with `/hooks` |
| Qoder, QoderWork, Kiro, Cline, Roo Code, OpenCode, Zed, JetBrains Junie, Kimi, Qwen Code, Kilo Code, Droid, OpenClaw | Only the skill: they are not told what is wrong with a page, nor what others have changed. Not yet tried in the programs themselves |
| Doubao (desktop) | Add it by hand: on its page of skills choose to upload one, and give it a folder with [`SKILL.md`](../skill/SKILL.md) in it. It has to be able to reach the files and run commands on this computer |
| DSH 0.3 and later | Add the plugin `mindtravel-packup` in DSH, that is all. Where Packup is not installed yet, it installs it, for DSH alone, and from then on an update of the plugin updates Packup. Skill, automatic checks, and DSH's own preview shows the pages with their bar. With the plugin, DSH writes a page in this folder without asking you each time; for a command that changes something there, and for a script, it still asks |
| Other agents that can run commands | Many read `~/.agents/skills`, where the skill is put for those above that do. Otherwise give them [`skill/SKILL.md`](../skill/SKILL.md). They, too, have only the skill and are not told what is wrong with a page |

## Privacy and safety

- Packup itself sends nothing anywhere, and there is a backup on GitHub only if you want one. **An agent that reads a page sends it to its own provider**, as with any file.
- A small program runs in the background and listens on `127.0.0.1` only. It shows, edits and copies pages only for whoever has the key in `~/packup`.
- Pages are web pages: scripts in them run, and could use that key to change other pages or to run a script that lies in `~/packup`. Do not put pages or scripts you do not trust in it.
- The installer adds a skill and hooks to the settings of the agents it finds, and keeps a copy of each settings file first (`*.before-packup`). On Windows it also has the small program start when you log in. The DSH plugin does the same and lets DSH write the pages in this one folder without asking, but does not go into the settings of any other agent.

## Update and remove

```sh
npx mindtravel-packup install     # again, to update
npx mindtravel-packup uninstall   # your pages stay
```

In DSH the plugin is taken out separately.
