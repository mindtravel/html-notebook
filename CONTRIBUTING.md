# Contributing

Bug reports and pull requests are welcome, in English or Chinese. For something new, please open an issue first: this project is meant to stay small.

```
src/notebook.mjs   checks pages, corrects links, answers hooks, runs in the background
src/nav.js         the bar at the top of every page
src/edit.js        writing in a page; boxes.js tells the page's own words from what scripts made
src/open.html      leads to a page from the root folder
bin/               installer
skill/             what the AI reads
```

There is nothing to build, and the program uses no packages: only Node and git.

```sh
npm install
npx playwright install chromium
npm test                 # the program and the installer, in temporary folders
npm run test:browser     # the pages in a real browser; CHROME=/path/to/chrome uses your own
```

Please add a test for what you change. Texts are in English and Chinese, side by side in the code. Leave personal pages, names and paths out of issues and tests.

Security problems: please use "Report a vulnerability" on the Security tab instead of an issue.
