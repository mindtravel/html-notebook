# Changelog

## 0.7.0 (unreleased)

- HTML Notebook is called Packup now and has a new icon. `npx mindtravel-packup install` takes over what you have: your pages stay in the folder they are in. In DSH, add the plugin `mindtravel-packup` and remove `html-notebook`.
- The pages can lie in any folder: `npx mindtravel-packup install ~/Documents/Pages`.
- In DSH your agent writes a page without asking you each time: the plugin lets it write in this one folder and nowhere else. On Windows that is true of the file tools of DSH; a command that changes something there still asks. DSH 0.2.2 or newer is needed.
- The welcome page is a short film now: eight screens, in English or Chinese, show what Packup does. The last one has the sentence for your agent, copied with one click.
- The history says who has changed what. Ten seconds after you or an agent has written something it is kept in git, under your name or the agent's, and called by the pages it is about. What the same one writes within half an hour is one entry, as long as the folder is not connected to GitHub or the like. Until now there were only snapshots of everything, when a conversation began, and nobody could tell whose anything was.
- An agent that has to do with the pages again is told what you and the other agents have changed there since: who, on which page, what it said and what it says now.
- There is no trash any more: a page that is deleted is deleted, and git still has it. A folder called `Trash` is one like any other.
- The skill is shorter. An agent without hooks is no longer asked by it to run the check itself.
- An agent whose page keeps something in the browser (`localStorage`) is told, once, that what the controls hold is saved into the file by itself.
- Fixed: with Node 20, installing it or starting its program could end midway without a word.
- Fixed: what you ticked on a page that had only just opened could be undone in its file by the next thing you ticked, while the bar said that it was saved.

## 0.6.1 (2026-12-31)

- It is on npm now: `npx html-notebook install`, and in DSH the plugin is called `html-notebook`. Both came from GitHub until now, which is slow in some places. The old way still works.
- The welcome page asks your agent to bring in your projects, memories and habits, one folder per project, and to show you a list first.
- WorkBuddy is no longer one of the agents it installs itself in.

## 0.6.0 (2026-12-31)

- Contents has a box to search in, and the cursor is in it already. The names that match are there as you write, and below them the pages that say it, each with the line it is in. Enter opens the first one, a click any other, at these words. While the box is empty, the folders are there as ever.
- An agent that writes a page from what it had read before you changed something there is told which of your changes are gone, and to put them back. Until now nobody noticed.
- When you and an agent write in a page at the same time, much more of what the agent wrote stays. Only where both have changed the very same words are yours kept and its given up, and lines that each has added in the same place are both there.
- What the program cannot do, keep a snapshot, say, is told to your agent, once, so that you hear of it.
- In Orca a link to a certain place in another page leads to that place, also when it is the first one you follow in a tab. The page had opened at its top.
- A snapshot leaves out files of more than 10 MB. Each new version of a video was kept as a whole, and that could take longer than an agent waits.
- Fixed: what you had just changed could be lost when a check wrote into the page at the very same moment.
- Fixed: where you and an agent wrote at the same time, what it had changed could end up in the line beside its own.
- Fixed: a link that follows what was moved was changed in the wrong place when its tag had `href=` in its title, say.
- Fixed: when HTML Notebook was removed while its program was starting, a part of it could come back.
- Fixed: while a page was written in, Contents stayed open when you clicked into the words, and Escape in it ended the writing, too.
- Fixed: on a page that puts a function of its own in the place of `fetch`, to show itself without its server, say, nothing in the bar worked but Contents.
- Fixed: on a page with a Content-Security-Policy the bar could be without its looks, and it said that the program was not running when it was the page that let nothing connect.
- Fixed: a page with a `<template>` in it could not be written in, nor was what you ticked or filled in there saved.
- Fixed: a snapshot that was ended midway kept every later one from being made, and nothing said so.
- Fixed: when Orca answered nothing to the question which tabs it has, the program in the background ended, and nothing you changed on a page was saved until your agent used the notebook again.

## 0.5.0 (2026-12-30)

- What you tick, pick or fill in on a page is saved into its file, and nothing else in the file changes: boxes to tick, choices, menus, text fields, sliders. An agent finds it when it reads the page, and no page needs a program of its own to keep it. Each control gets a number in the file, `data-notebook="3"`, so that the right one is found however the scripts of the page move things around; a copy for others has none. Search and password fields are left out. What a script has only drawn cannot be saved, and the bar says so.
- A click on a link to a script in the notebook runs it: JavaScript, Python and shell scripts, on Windows PowerShell and batch files. What it writes into the page is on the screen at once, and the bar says the last line of what it prints, or why it failed. While the mouse is on the link, the bar says what it will run. Scripts elsewhere are still only selected in their folder.
- An agent that makes a page call a program on this computer is told, once, that none is needed; one whose page draws its controls with a script, that those are not saved.
- Bold and italic are back: pick some words while you write in a page and press B or I above them, or Ctrl+B or Ctrl+I; once more, and they are as before. Nothing but the words that are picked changes. In a heading, or where the page has made words bold itself, that is taken off, too.
- In DSH the plugin is all you have to add: where there is no notebook yet, it installs one, for DSH alone, and an update of the plugin brings the notebook up to date. If Node.js or git is missing, your agent tells you.
- Going back to a page shows it as its file is now, not with what was ticked when you left it.
- After an update the pages that are open are loaded again by themselves, with the new bar.
- Fixed: a page in which a line ends with a carriage return alone could not be written in.
- Fixed: when the bar's line was added to a page, the time the page was written could move by half a millisecond, and an agent could take it for changed by somebody else.
- Fixed: after a Backspace with nothing to delete, right behind a formula, say, Undo could no longer bring back words that were deleted before.
- Fixed: where a line of a list and the one that belongs to it were both empty, Delete took out both.

## 0.4.0 (2026-12-29)

- A link to a file or a folder on your computer opens the original in the program you use for it, whatever browser or app shows the page. While the mouse is on the link, the bar says where it leads. Programs and scripts are not run, only selected in their folder.
- A path that stands in the words of a page can be clicked too, as long as something is there. The file stays as it is.
- An agent is told when it links to a file or a folder that is not there.
- The first page of a new notebook opens by itself after installing.
- Contents always has the pages that were written since the page was opened.
- Every page has its bar, also one that you put into the folder yourself: with the next conversation, or as soon as you open Contents on any page.
- Writing in a page is two things now: changing words, and adding or taking out lines. Enter gives one more line that is the very same as the one the cursor is in, a heading, too: the dot, the box to tick, the size, but none of the words. Backspace in an empty line takes it out, and at the beginning of a line joins it to the one above. In a card or a cell of a table the new line is in the same box. What you type looks like the letter before it, and only behind a link it is plain.
- What cannot be written in is pale while you write, and a click on it says who can change it: your agent, when you leave it a comment. Bold and italic, words within a drawing and taking out pictures are the agent's now. "Use page" is gone, for the buttons and panels of a page work while you write in it.
- The line the cursor is in has a frame.
- Nothing moves when Edit is pressed or Done. On Windows a second scroll bar had come in beside the first, and most lines were broken anew.
- Fixed: where Enter was pressed within bold words, the other part could lose it in the file, though not on the screen.
- In a small window the path in the bar is cut off in front, and an ellipsis says so.
- A page that loads its bar by a wrong path is put right by the check.
- Undo and Redo, while a page is written in, go back to the page as it was opened, to the letter, and forth again.
- Pages can share their looks. A page names one in the folder `Templates` and has the looks of that page, also when they change and when it is copied. With a template called `Default`, pages without a style are given it. Without one, nothing is added to any page.
- A page without a style is shown as the browser shows it. Until now the bar gave it a font, a width and lines in its tables.
- Links follow what they lead to, a page, a file or a folder, however it was moved: by you or by an agent, hundreds at once, or written anew in the same moment. So do the links on a page that is moved itself. On Windows that goes for files and folders outside of the notebook, too. Neither you nor the agent has to do anything about it, and nothing is added to the pages. Until now some of these links led nowhere.
- What was moved a moment ago, or since the page was opened, is found when you click the link. When it is nowhere any more, the bar says so.
- A check that was ended before it was done is finished by the next one.
- A copy of a page is a page of its own; its links are left as they are.
- Moving many pages at once holds no check up any more: 350 of 600 take it one or two seconds, where it was minutes on Windows, and the checks after it are as quick as ever.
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
