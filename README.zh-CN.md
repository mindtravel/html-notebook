<div align="center">

<img src="icon.svg" width="96" alt="">

<h1>Packup</h1>

<p><b>将你的项目、记忆与习惯整理成美观的网页，</b><br>各家 AI 一起维护，支持一键编辑和分享。</p>

<p>
  <a href="#开始使用">开始使用</a> ·
  <a href="docs/guide.zh-CN.md">使用说明</a> ·
  <a href="CHANGELOG.md">更新记录</a> ·
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p>
  <a href="https://github.com/mindtravel/packup/releases"><img alt="Release" src="https://img.shields.io/github/v/release/mindtravel/packup?style=flat-square&color=e2a85a"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-514336?style=flat-square"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%E2%89%A5%2020-514336?style=flat-square">
  <img alt="Claude Code, Codex, Antigravity, DSH" src="https://img.shields.io/badge/agents-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20DSH-e2a85a?style=flat-square">
</p>

<p><img src="docs/demo.zh-CN.gif" width="900" alt="浏览器里的一张普通网页，只多了一条顶栏；打开目录、切换页面、直接在页面上改字"></p>

</div>

用 AI 越久，文件越乱：AI 记住了什么，用户看不见；换个 AI，还得从头说一次要求。

Packup 把项目、记忆和习惯整理成美观的网页，放进电脑上的一个文件夹；AI 记下的每件事，用户打开就能看、能改；所有 AI 读写的是同一份，换一个直接接着写。

## 工作机制

1. **先整理**：把下面「[开始使用](#开始使用)」里的那句话发给 AI。它先列清单，写明什么放进哪个文件夹；同意之后才写，原来的文件一点不动。
2. **再自动记录**：之后照常聊天。对话一开始，AI 就知道有哪些文件夹；提到哪件事，先去查那一页；有了新结论，自己写回去。
3. **换个 AI，直接接着写**：Claude Code、Codex、Antigravity、DSH 读写的是同一个文件夹，上一个 AI 记到哪，下一个就从哪接着写。
4. **改动都有历史**：看得出哪里是用户改的，哪里是哪个 AI 改的；AI 盖掉了用户改的字，会被提醒放回去；删掉的也能找回来。

文件夹默认是 `~/packup`，全部存在本地：不用账号，断网也能用；联网仅使用 GitHub，用来备份，开不开自己定。

## 界面

网页还在原来的浏览器或 IDE 里打开，顶部只多一条顶栏：

- **目录**：所有文件夹和页面都在里面，能直接搜标题和正文。
- **编辑**：直接在页面上改字，改了哪几个字，文件里就只变哪几个字。
- **复制**：整页连图片合成一个文件，发给别人，打开就能看。

## 在你常用的 AI 里打开

<table>
  <tr><td width="50%" align="center"><img src="docs/shots/orca.png" alt="Orca"><br><b>Orca</b></td><td width="50%" align="center"><img src="docs/shots/codex.png" alt="Codex"><br><b>Codex</b></td></tr>
  <tr><td width="50%" align="center"><img src="docs/shots/antigravity.png" alt="Antigravity"><br><b>Antigravity</b></td><td width="50%" align="center"><img src="docs/shots/dsh.png" alt="DSH"><br><b>DSH</b></td></tr>
</table>

## 开始使用

将下面这句话发给 Claude Code、Codex 或 Antigravity：

```text
帮我安装配置 skill https://github.com/mindtravel/packup ，把我的项目、记忆和习惯整理进去，一个项目一个文件夹。
先列清单给我看，我同意后再写，原件不动。
```

如需手动安装（需要 Node.js 20 以上和 git）：

```bash
npx mindtravel-packup install
```

安装时会给这些 agent 加上 skill 和钩子（先备份原配置），并在本机运行一个只供自己访问的后台程序；细节、更新和卸载见[使用说明](docs/guide.zh-CN.md)。

**DSH**（DeepSeek Harness）还差一步：在 DSH 里把 `mindtravel-packup` 加为插件。
