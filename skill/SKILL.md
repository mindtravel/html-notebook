---
name: packup
description: The user's memory, which is yours to maintain, kept as HTML in nested folders in ~/packup/. Other models and the user may change it, too. When the user is working, taking notes, mentioning something related, reporting, visualizing and so on, you can look up, add or maintain pages. Ask when it is not clear what the user wants, and after a change give the link to the file.
---

# The user's pages

## Look up
- Look at the file names first, then search the text. Read only the few that match, and stop once you have the answer.
- When pages disagree, go by the newer one in most cases, and tell the user of the conflict at a good moment.

## Write
- Give folders and files short, intuitive names. Keep what is about the same thing together, and split what is unrelated.
- Say only how things are now, not what they were changed from, and bring what is out of date in line.
- The history is kept in git by the program, so you need not commit; to see who has changed something, or to get back what was there, use `git log`.
- Give the source of figures and conclusions: which file, link or experiment. Mark guesses as guesses.
- What is in here is private. Take out what is sensitive where something may be sent to others.

## Pages
- A page is a single HTML file.
- Formulas are written in LaTeX, like `\(E=mc^2\)`, or `$$…$$` on a line of its own.
- Pictures, sound and video lie beside the page and are named by relative paths: `<img src="result.png">`. Another page is linked the same way: `<a href="../Reading/Books.html">Books</a>`.
- Move pages with ordinary commands; the links follow.
- Leave the last line, which loads `.nav.js`, as it is.
