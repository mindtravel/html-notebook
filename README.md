# HTML Notebook

**English** | [简体中文](README.zh-CN.md)

**An HTML notebook for you and your agent. Find it, edit it in place, share it across agents.**

Every page is kept in a folder on your computer, `~/html-notebook`: no account, no cloud. Each one is an ordinary `.html` file that opens in any browser.

![Opening the contents, going to another page, and writing on the page itself](docs/demo.gif)

---

Ask an agent for a report, a plan or a comparison and you get a beautifully laid out HTML file. Then these files end up scattered everywhere. To change a few words you have to ask the agent again, and in another conversation, or with another agent, there is no way to look up what you had worked out.

HTML Notebook puts them in one local folder and adds what they were missing:

- **Edit in place, layout intact.** Press **Edit** and change the words on the page itself. **Only the words you change are changed in the file**; its styles and structure stay as they were.
- **One memory for every agent.** Claude Code, Codex, Antigravity and DSH read and write the same folder. What you worked out with one, another can look up and carry on with.
- **Contents built in, always in step.** A bar at the top of every page takes you to any folder and page. When an agent updates the page you have open, it reloads by itself; when a file is moved, links and open pages follow.
- **Share as a single file.** Press **Copy** and the whole page, pictures included, becomes one self-contained `.html` file that anyone can open.

---

### Get started

Send this to Claude Code, Codex or Antigravity:

> Install and set up the skill https://github.com/mindtravel/html-notebook for me, then bring in my current project notes and the web pages I already have. Show me a list first, copy only after I agree, and leave the originals where they are.

To install it yourself (you need Node.js 20 or newer, and git):

```bash
npx github:mindtravel/html-notebook install
```

Installing adds a skill and hooks to these agents (their settings are backed up first) and runs a small background program that only your own computer can reach. Details, updating and removing are in the [guide](docs/guide.md).

**DSH:** the installer puts the skill in `~/.dsh/skills/html-notebook`. DSH's own plugin system supplies automatic context and checks, so add this repository as a DSH plugin too. The bundle is included in this repository and supports DSH `0.3.0-rc.4`. DSH owns plugin installation and removal; remove the plugin before uninstalling the core program.
