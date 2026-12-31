# Contributing

Bug reports and pull requests are welcome, in English or Chinese. For something new, please open an issue first: this project is meant to stay small.

```
src/packup.mjs     the command
src/check.mjs      a check of all pages: faults.mjs says what is wrong with one, links.mjs has links
                   follow what was moved, changes.mjs keeps what the person has changed
src/keeper.mjs     who has changed what: what is kept, under whose name, and what the others are told
                   of it; history.mjs is the git beneath
src/hooks.mjs      what an agent is told and when; agents.mjs has all that differs between agents
src/server.mjs     runs in the background; browser.mjs does there what a page asks for
src/pages.mjs      the files: whatever writes a page does it by `change` in here; place.mjs says
                   where they lie
src/html.mjs       how HTML is read, for the program and the browser alike
src/nav.js         the bar at the top of every page
src/edit.js        writing in a page
src/open.html      leads to a page from the root folder
bin/               installer
dsh/               plugin for DeepSeek Harness
skill/             what the agent reads
icon.svg           the icon; docs/icon.png is drawn from it, for markets that take no SVG
```

There is nothing to build, and the program uses no packages: only Node and git.

```sh
npm install
npx playwright install chromium
npm test                 # the program and the installer, in temporary folders
npm run test:browser     # the pages in a real browser; CHROME=/path/to/chrome uses your own
                         # BROWSER=firefox or webkit for the others, once installed; some tests expect Chrome
npm run test:random      # random pages, moves and keys for a minute; for changes to how HTML is read,
                         # how a page is written in or saved, and how links follow
```

Please add a test for what you change. Texts are in English and Chinese, side by side in the code. Leave personal pages, names and paths out of issues and tests.

Security problems: please use "Report a vulnerability" on the Security tab instead of an issue.
