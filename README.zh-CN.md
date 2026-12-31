<div align="center">

<img src="icon.svg" width="96" alt="">

<h1>HTML Notebook</h1>

<p><b>给普通网页加上一条顶栏，秒变你和 agent 共用的笔记本。</b><br>随时能找，直接能改，换个 agent 接着用，工作流照旧。</p>

<p>
  <a href="#开始使用">开始使用</a> ·
  <a href="docs/guide.zh-CN.md">使用说明</a> ·
  <a href="CHANGELOG.md">更新记录</a> ·
  <a href="README.md">English</a> · <b>简体中文</b>
</p>

<p>
  <a href="https://github.com/mindtravel/html-notebook/releases"><img alt="Release" src="https://img.shields.io/github/v/release/mindtravel/html-notebook?style=flat-square&color=e2a85a"></a>
  <a href="LICENSE"><img alt="MIT" src="https://img.shields.io/badge/license-MIT-514336?style=flat-square"></a>
  <img alt="Node.js 20+" src="https://img.shields.io/badge/node-%E2%89%A5%2020-514336?style=flat-square">
  <img alt="Claude Code, Codex, Antigravity, DSH" src="https://img.shields.io/badge/agents-Claude%20Code%20%7C%20Codex%20%7C%20Antigravity%20%7C%20DSH-e2a85a?style=flat-square">
</p>

<p><img src="docs/demo.zh-CN.gif" width="900" alt="浏览器里的一张普通网页，只多了一条顶栏；打开目录、切换页面、直接在页面上改字"></p>

</div>

顶栏上只有三样：目录、编辑、复制。还是在原来的浏览器或 IDE 里打开，不用换工具。

所有页面保存在本地目录 `~/html-notebook`——无需账号，不上云，每个页面都是普通的 `.html` 文件，任意浏览器即可打开。

让 agent 写报告、计划或方案对比，它能输出排版精良的 HTML。但之后这些文件往往散落各处：想改几个字，得再找 agent；换一个对话或换一个 agent，之前的结论也无从查起。

HTML Notebook 把这些文件收进同一个本地文件夹，补上它们原本缺少的部分：

- **原地编辑，不乱排版**：点击「编辑」，直接在页面上修改文字。**改了哪几个字，文件里就只变哪几个字**，不影响原有样式和结构。
- **多 agent 共用记忆**：Claude Code、Codex、Antigravity、DSH 读写的是同一个文件夹。在一个 agent 里聊出的结论与计划，换另一个 agent 同样能查到、接着改。
- **自带目录，自动同步**：每页顶部都有一条目录栏，方便在各文件夹和页面间切换，目录里能直接搜标题和正文；agent 更新当前打开的页面时会自动刷新；移动文件位置后，链接和已打开的页面也会同步跟随。
- **单文件分享**：点击「复制」，整页连同图片会合并为单个独立的 `.html` 文件，发给别人即可直接打开。

## 在你常用的 agent 里打开

<table>
  <tr><td width="50%" align="center"><img src="docs/shots/orca.png" alt="Orca"><br><b>Orca</b></td><td width="50%" align="center"><img src="docs/shots/codex.png" alt="Codex"><br><b>Codex</b></td></tr>
  <tr><td width="50%" align="center"><img src="docs/shots/antigravity.png" alt="Antigravity"><br><b>Antigravity</b></td><td width="50%" align="center"><img src="docs/shots/dsh.png" alt="DSH"><br><b>DSH</b></td></tr>
</table>

## 开始使用

将下面这句话发给 Claude Code、Codex 或 Antigravity：

```text
帮我安装配置 skill https://github.com/mindtravel/html-notebook ，把我的项目、记忆和习惯整理进去，一个项目一个文件夹。
先列清单给我看，我同意后再写，原件不动。
```

如需手动安装（需要 Node.js 20 以上和 git）：

```bash
npx github:mindtravel/html-notebook install
```

安装时会给这些 agent 加上 skill 和钩子（先备份原配置），并在本机运行一个只供自己访问的后台程序；细节、更新和卸载见[使用说明](docs/guide.zh-CN.md)。

**DSH**（DeepSeek Harness）还差一步：在 DSH 里把 `github:mindtravel/html-notebook` 加为插件。
