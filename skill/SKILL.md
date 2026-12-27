---
name: html-notebook
description: The user's notebook in ~/html-notebook/, where every page is an .html file that the user and every AI read and write. Use it when the user mentions something done, decided or said before; when work on a project goes on; when the background is unclear; when a conclusion will be of use later; when the user says "note this down", or asks for a report, a plan or a dashboard to keep. Not for small one-off questions.
---

# The user's HTML notebook

When a conversation begins you are given its folders. If you were not, the automatic check is not connected here, so do two things yourself: list two levels of folders first, and after writing run `node ~/html-notebook/.program/notebook.mjs` and fix the page until it says there are no problems.

## Look up
- Look at the file names first, then search the text; skip `Trash/`. Read only the few that match, and stop once you have the answer.
- When pages disagree, go by the newer one, and tell the user which is out of date.

## Write
- Search for a page about the same thing first. If there is one, change it; make a new one only if there is none. One page, one subject. Name pages and folders in the user's language, so that the name alone says what is inside.
- Say how things are now, not what they were changed from, and bring what is out of date in line.
- Read a page again before changing it, and do not rewrite it as a whole: the user may have just edited it.
- Give the source of figures and conclusions: a file, a link, an experiment. Mark guesses as guesses.
- What is in here is private. Do not put it into projects or send it anywhere unless the user asks.

## Pages
- A page is HTML, a whole document or only `<h2>Title</h2><p>Words</p>`. Layout, charts and interaction are up to you. Saving the file is all there is to it; what is wrong with it is said after your command, with the line.
- Formulas are written in LaTeX: `\(E=mc^2\)`, or `$$…$$` on a line of its own.
- Pictures, sound and video lie beside the page and are named by relative paths: `<img src="result.png">`. Another page is linked the same way: `<a href="../Reading/Books.html">Books</a>`.
- Move pages with ordinary commands; the links follow. Moving one into `Trash/` deletes it, moving it out brings it back.
- Leave the last line, which loads `.nav.js`, as it is.
