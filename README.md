<div align="center">

<img src="icon.svg" width="96" alt="">

<h1>HTML Notebook</h1>

<p><b>One bar on top turns plain HTML pages into a notebook you share with your agent.</b><br>Find it, edit it in place, carry on in any agent. Your workflow stays as it is.</p>

<p>
  <a href="#get-started">Get started</a> ·
  <a href="docs/guide.md">Guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p>
  <a href="https://github.com/mindtravel/html-notebook/releases"><img alt="Release" src="https://img.shields.io/github/v/release/mindtravel/html-notebook?style=flat-square&color=e2a85a"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-514336?style=flat-square"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%E2%89%A5%2020-514336?style=flat-square">
  <img alt="Claude Code, Codex, Antigravity, DSH" src="https://img.shields.io/badge/agents-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20DSH-e2a85a?style=flat-square">
</p>

<p><img src="docs/demo.gif" width="900" alt="An ordinary page in a browser gets one bar at the top; then opening the contents, going to another page, and writing on the page itself"></p>

</div>

The bar has three things: Contents, Edit, Copy. Pages still open in the browser or IDE you already use.

Every page is kept in a folder on your computer, `~/html-notebook`: no account, no cloud. Each one is an ordinary `.html` file that opens in any browser.

Ask an agent for a report, a plan or a comparison and you get a beautifully laid out HTML file. Then these files end up scattered everywhere. To change a few words you have to ask the agent again, and in another conversation, or with another agent, there is no way to look up what you had worked out.

HTML Notebook puts them in one local folder and adds what they were missing:

- **Edit in place, layout intact.** Press **Edit** and change the words on the page itself. **Only the words you change are changed in the file**; its styles and structure stay as they were.
- **One memory for every agent.** Claude Code, Codex, Antigravity and DSH read and write the same folder. What you worked out with one, another can look up and carry on with.
- **Contents built in, always in step.** A bar at the top of every page takes you to any folder and page, and in Contents you can search titles and text. When an agent updates the page you have open, it reloads by itself; when a file is moved, links and open pages follow.
- **Share as a single file.** Press **Copy** and the whole page, pictures included, becomes one self-contained `.html` file that anyone can open.

## Open it where your agent is

<table>
  <tr><td width="50%" align="center"><img src="docs/shots/orca.png" alt="Orca"><br><b>Orca</b></td><td width="50%" align="center"><img src="docs/shots/codex.png" alt="Codex"><br><b>Codex</b></td></tr>
  <tr><td width="50%" align="center"><img src="docs/shots/antigravity.png" alt="Antigravity"><br><b>Antigravity</b></td><td width="50%" align="center"><img src="docs/shots/dsh.png" alt="DSH"><br><b>DSH</b></td></tr>
</table>

## Get started

Send this to Claude Code, Codex or Antigravity:

```text
Install and set up the skill https://github.com/mindtravel/html-notebook for me,
then bring in my current project notes and the web pages I already have.
Show me a list first, copy only after I agree, and leave the originals where they are.
```

To install it yourself (you need Node.js 20 or newer, and git):

```bash
npx github:mindtravel/html-notebook install
```

Installing adds a skill and hooks to these agents (their settings are backed up first) and runs a small background program that only your own computer can reach. Details, updating and removing are in the [guide](docs/guide.md).

**DSH** (DeepSeek Harness) needs one more step: add `github:mindtravel/html-notebook` as a plugin in DSH.
