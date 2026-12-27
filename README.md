# HTML Notebook

**English** | [简体中文](README.zh-CN.md)

**Edit the HTML your AI writes right on the page, find it any time, and make it the local memory all your AIs share.**

Every page is kept in a folder on your computer, `~/html-notebook`: no account, no cloud. Each one is an ordinary `.html` file that opens in any browser.

![Opening the contents, going to another page, and writing on the page itself](docs/demo.gif)

---

Ask an AI for a report, a plan or a comparison and you get a beautifully laid out HTML file. Then these files end up scattered everywhere. To change a few words you have to ask the AI again, and in another conversation, or with another AI, there is no way to look up what you had worked out.

HTML Notebook puts them in one local folder and adds what they were missing:

- **Edit in place, layout intact.** Press **Edit** and change the words on the page itself. **Only the words you change are changed in the file**; its styles and structure stay as they were.
- **One memory for every AI.** Claude Code, Codex and Antigravity read and write the same folder. What you worked out with one, another can look up and carry on with.
- **Contents built in, always in step.** A bar at the top of every page takes you to any folder and page. When an AI updates the page you have open, it reloads by itself; when a file is moved, links and open pages follow.
- **Share as a single file.** Press **Copy** and the whole page, pictures included, becomes one self-contained `.html` file that anyone can open.

---

### Get started

Send this to Claude Code, Codex or Antigravity:

> Install and set up the skill https://github.com/mindtravel/html-notebook for me, then bring in my current project notes and the web pages I already have. Show me a list first, copy only after I agree, and leave the originals where they are.

To install it yourself (you need Node.js 20 or newer, and git):

```bash
npx github:mindtravel/html-notebook install
```

Installing adds a skill and hooks to these AIs (their settings are backed up first) and runs a small background program that only your own computer can reach. Details, updating and removing are in the [guide](docs/guide.md).
