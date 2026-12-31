<div align="center">

<img src="icon.svg" width="96" alt="">

<h1>Packup</h1>

<p><b>Turns your projects, memory and habits into good-looking web pages</b><br>that all your AI agents maintain together, with one-click editing and sharing.</p>

<p>
  <a href="#get-started">Get started</a> ·
  <a href="docs/guide.md">Guide</a> ·
  <a href="CHANGELOG.md">Changelog</a> ·
  <b>English</b> · <a href="README.zh-CN.md">简体中文</a>
</p>

<p>
  <a href="https://github.com/mindtravel/packup/releases"><img alt="Release" src="https://img.shields.io/github/v/release/mindtravel/packup?style=flat-square&color=e2a85a"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-514336?style=flat-square"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%E2%89%A5%2020-514336?style=flat-square">
  <img alt="Claude Code, Codex, Antigravity, DSH" src="https://img.shields.io/badge/agents-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20DSH-e2a85a?style=flat-square">
</p>

<p><img src="docs/demo.gif" width="900" alt="An ordinary page in a browser gets one bar at the top; then opening the contents, going to another page, and writing on the page itself"></p>

</div>

The longer you use AI, the messier your files get: you can't see what it remembers, and with another AI you have to explain everything all over again.

Packup turns your projects, memory and habits into good-looking web pages, in one folder on your computer. Whatever an AI notes down, you can open, read and change. All your AIs read and write the same pages, so when you switch, the next one simply carries on.

## How it works

1. **First, it organizes.** Send your AI the message under [Get started](#get-started). It begins with a list of what goes into which folder, writes only after you agree, and leaves your original files untouched.
2. **Then it takes notes by itself.** Just chat as usual. When a conversation begins, the AI knows which folders there are. When a topic comes up, it checks that page first; when you reach a new conclusion, it writes it down by itself.
3. **Switch AI and carry on.** Claude Code, Codex, Antigravity and DSH read and write the same folder. Where one left off, the next picks up.
4. **Every change has a history.** You can see which changes are yours and which AI made the others. An AI that writes over your words is reminded to put them back. What was deleted can be brought back, too.

The folder is `~/packup` by default, and everything stays on your computer: no account, and it works offline. It goes online only for GitHub, as a backup, and only if you want it to.

## What it looks like

Pages still open in the browser or IDE you already use, with just one bar added at the top:

- **Contents**: every folder and page is in there, and you can search titles and text.
- **Edit**: change words right on the page. Only the words you change are changed in the file.
- **Copy**: the whole page, pictures included, becomes one file. Send it to anyone, and it just opens.

## Open it in the AI you use

<table>
  <tr><td width="50%" align="center"><img src="docs/shots/orca.png" alt="Orca"><br><b>Orca</b></td><td width="50%" align="center"><img src="docs/shots/codex.png" alt="Codex"><br><b>Codex</b></td></tr>
  <tr><td width="50%" align="center"><img src="docs/shots/antigravity.png" alt="Antigravity"><br><b>Antigravity</b></td><td width="50%" align="center"><img src="docs/shots/dsh.png" alt="DSH"><br><b>DSH</b></td></tr>
</table>

## Get started

Send this to Claude Code, Codex or Antigravity:

```text
Install and set up the skill https://github.com/mindtravel/packup for me,
then bring in my projects, memories and habits, one folder per project.
Show me a list first, write only after I agree, and leave the originals as they are.
```

To install it yourself (you need Node.js 20 or newer, and git):

```bash
npx mindtravel-packup install
```

Installing adds a skill and hooks to these agents (their settings are backed up first) and runs a small background program that only your own computer can reach. Details, updating and removing are in the [guide](docs/guide.md).

**DSH** (DeepSeek Harness) needs one more step: add `mindtravel-packup` as a plugin in DSH.
