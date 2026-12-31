<div align="center">

<img src="icon.svg" width="96" alt="">

<h1>Packup</h1>

<p><b>Organize your projects, memories, and habits into clean local web pages —</b><br>shared across every AI, editable in place, and ready to share in one click.</p>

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

The longer you work with AI, the messier things get: you can't see what an AI remembers, and switching to another AI means repeating everything from scratch.

Packup turns your projects, memories, and habits into clean web pages inside one local folder. Everything an AI notes down is right there for you to read and edit — and every AI reads and writes the exact same files, so switching tools feels seamless.

## How It Works

1. **Organize first**: Send [the prompt below](#get-started) to your AI. It lists what goes into which folder first and only writes after you approve — your original files stay untouched.
2. **Keep up automatically**: Chat as usual. Every new session starts knowing your folders; when a topic comes up, the AI checks the page first and writes new conclusions back.
3. **Switch AIs without losing context**: Claude Code, Codex, Antigravity, and DSH all share the same folder. One AI picks up right where another left off.
4. **Full edit history**: See what you changed vs. what each AI changed. If an AI overwrites your edits, it gets reminded to restore them; anything deleted can be recovered.

Pages live in `~/packup` by default — 100% local, no account required, works offline. Optional GitHub backup, completely up to you.

## Interface

Pages open in your regular browser or IDE, with just one slim bar at the top:

- **Contents**: Browse every folder and page, with instant search across titles and content.
- **Edit**: Fix words directly on the page — only the exact words you touch change in the file.
- **Copy**: Bundle the entire page and its images into a single self-contained file to share with anyone.

## Works in Your Favorite AI Clients

<table>
  <tr><td width="50%" align="center"><img src="docs/shots/orca.png" alt="Orca"><br><b>Orca</b></td><td width="50%" align="center"><img src="docs/shots/codex.png" alt="Codex"><br><b>Codex</b></td></tr>
  <tr><td width="50%" align="center"><img src="docs/shots/antigravity.png" alt="Antigravity"><br><b>Antigravity</b></td><td width="50%" align="center"><img src="docs/shots/dsh.png" alt="DSH"><br><b>DSH</b></td></tr>
</table>

## Get Started

Send this to Claude Code, Codex, or Antigravity:

```text
Install and configure the skill https://github.com/mindtravel/packup,
then organize my projects, memories, and habits into it — one folder per project.
Show me the plan first and wait for my approval before writing.
Do not touch my original files.
```

Or install manually (requires Node.js 20+ and git):

```bash
npx mindtravel-packup install
```

Setup backs up your existing configs first, adds the skill and hooks, and runs a localhost-only helper service. See the [docs](docs/guide.md) for details, updates, and uninstall.

**DSH** (DeepSeek Harness) needs one more step: add `mindtravel-packup` as a plugin in DSH.
