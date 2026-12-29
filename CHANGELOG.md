# Changelog

## Unreleased

- A link to a file or a folder on your computer opens the original in the program you use for it, whatever browser or app shows the page. While the mouse is on the link, the bar says where it leads. Programs and scripts are not run, only selected in their folder.
- A path that stands in the words of a page can be clicked too, as long as something is there. The file stays as it is.
- An agent is told when it links to a file or a folder that is not there.
- A new notebook begins with a page that takes you through it. It starts as an ordinary web page; then the bar comes in and says what it is for. From there it is one thing at a time, with a pointer that shows where: fill a gap in a line, have your agent write the next one, have it write your first page, find that in Contents. What else there is, up to a backup and an address on GitHub, waits until you want it. The page opens by itself after installing.
- Contents always has the pages that were written since the page was opened.
- Every page has its bar, also one that you put into the folder yourself: with the next conversation, or as soon as you open Contents on any page.
- Writing in a page is two things now: changing words, and adding or taking out lines. Enter gives one more line that is the very same as the one the cursor is in, a heading, too: the dot, the box to tick, the size, but none of the words. Backspace in an empty line takes it out, and at the beginning of a line joins it to the one above. In a card or a cell of a table the new line is in the same box. What you type looks like the letter before it, and only behind a link it is plain.
- What cannot be written in is pale while you write, and a click on it says who can change it: your agent, when you leave it a comment. Bold and italic, words within a drawing and taking out pictures are the agent's now. "Use page" is gone, for the buttons and panels of a page work while you write in it.
- The line under the mouse or the cursor is lit softly, where it had a hard blue frame.
- Nothing moves when Edit is pressed or Done. On Windows a second scroll bar had come in beside the first, and most lines were broken anew.
- Fixed: where Enter was pressed within bold words, the other part could lose it in the file, though not on the screen.
- In a small window the path in the bar is cut off in front, and an ellipsis says so.
- A page that loads its bar by a wrong path is put right by the check.
- Undo and Redo, while a page is written in, go back to the page as it was opened, to the letter, and forth again.
- Pages can share their looks. A page names one in the folder `Templates` and has the looks of that page, also when they change and when it is copied. With a template called `Default`, pages without a style are given it. Without one, nothing is added to any page.
- A page without a style is shown as the browser shows it. Until now the bar gave it a font, a width and lines in its tables.
- Links follow a page however it was moved: by you or by an agent, hundreds at once, or written anew in the same moment. A check that was ended before it was done is finished by the next one. Until now some of these links led nowhere, and nobody said so.
- When a page is gone that others still link to, the agent is told which these are, and in which line.
- A copy of a page is a page of its own; its links are left as they are.
- A check takes a tenth of a second in a notebook of 600 pages, where it took one and a half, and moving 350 pages takes one and a half seconds instead of minutes.
- `node ~/html-notebook/.program/notebook.mjs copy "name of the page"` gives an agent what Copy gives you: the page as one file.
- A copied page no longer says where on your computer the files it links to are.
- Fixed: a page that was written while its tab was in the background, or twice within a second or two, could go on showing what it said before.

## 0.3.1 (2026-12-28)

- A page with formulas says in its bar when they could not be drawn, and why. They are drawn a few seconds after the background program is there again.
- The background program is started again after every check of the pages if it has ended, for instance when the computer was restarted. Until now only a new conversation did that, and only in agents with hooks.
- On Windows it no longer ends together with the terminal or the command of the agent that started it.
- Fixed: where the sandbox of an agent allowed no listening, the background program wrote a wrong setting and could never be started again. A setting left like that is put right by the next check.

## 0.3.0 (2026-12-28)

- Installed in many more agents, when they are here: Cursor, VS Code with GitHub Copilot, Windsurf (Devin Desktop), Gemini CLI, Trae, Trae CN and CodeBuddy with the skill and the automatic checks; WorkBuddy, Qoder, QoderWork, Kiro, Cline, Roo Code, OpenCode, Zed, JetBrains Junie, Kimi, Qwen Code, Kilo Code, Droid and OpenClaw with the skill. Made from their documentation, not yet tried in each of them.
- An agent whose settings or folder cannot be written to, or whose hooks have taken another form, no longer keeps anything else from being installed.
- The skill for Codex is now in `~/.agents/skills`, the folder its documentation names; the old one is taken away.
- The DSH plugin can be added in DSH 0.4 and every later version. It was held to 0.3.
- A new icon: an open notebook.
- The bar has a new look, and its contents open as a card below the button. In a small window the nearest folders and the name of the page stay.
- Fixed: DSH 0.4 showed the pages of the notebook without their bar.
- Fixed: on Windows, Node 22 and some later versions installed nothing where the name of your home folder has other than plain letters, such as Chinese or accented ones.
- Fixed: uninstalling gives back the settings of each agent exactly as they were, unless something else in them has changed since. The copy kept of them was overwritten.
- Fixed: settings that are a link stay one, and can be read by nobody who could not before.
- Fixed: on macOS and Linux the automatic checks ended when Node was updated. Codex will ask you once more to trust its two hooks.

## 0.2.3 (2026-12-27)

- DSH's own preview shows the pages of the notebook with their bar: contents, writing in the page, copying, formulas, and it follows the file. Other HTML files are shown as before.

## 0.2.2 (2026-12-27)

- Works in DSH (DeepSeek Harness) too: the skill is installed with the others, and this repository is a DSH plugin that names the folders and checks the pages.
- Fixed: used inside DeepSeek Harness or another Electron app, the notebook had Windows open that app at login, and ran in the background as that app. It now always uses Node.

## 0.2.1 (2026-12-27)

- The cursor is always seen: also in words filled with a gradient, where it was as transparent as they are, and in the words of a drawing, which can now be written in.
- While a page is written in, its own clicks, right clicks, wheel and keys rest. Press "Use page" to have them back, to turn a slide for instance.

## 0.2.0 (2026-12-27)

- Formulas written in LaTeX are drawn by [KaTeX](https://katex.org), which comes with the notebook.
- Installed in English or Chinese, whichever you choose: `install en`, `install zh`.
- Fixed: right after installing, the welcome page could not be written in.
- A copy also holds background pictures and the covers of videos.

## 0.1.0 (2026-12-27)

First release: contents, editing in place, live reload and copying for pages in `~/html-notebook`; checks and link correction for Claude Code, Codex and Antigravity; installer.
