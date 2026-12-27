# HTML Notebook（HTML 笔记本）

[English](README.md)

**AI 写的 HTML，终于有地方放、能直接改、能找到，而且你用的每个 AI 都看得到。**

![HTML Notebook 的一页，目录开着](docs/page.png)

让 AI 写报告、计划、对比，它能给你一个很好看的 HTML 文件。然后这个文件就躺在某个文件夹里：想改一个字，得再找 AI；换个对话，它就不知道有这回事了。

HTML Notebook 把这些文件收进一个文件夹 `~/html-notebook`，再补上缺的东西：

- **目录**：每一页顶上都有一条栏，点开就是所有文件夹。
- **编辑**：点“编辑”，直接在页面上打字。你改了哪几个字，文件里就只变哪几个字。
- **自动刷新**：AI 改了你正开着的页面，它会自己刷新；文件搬了家，页面也跟着过去。
- **复制**：点一下，整页连同图片变成一个 HTML 文件，直接发给别人。

Claude Code、Codex、Antigravity 读写的是同一个文件夹，所以它也是**它们共用的记忆**：你和这个 AI 聊出来的结论，另一个 AI 也查得到。

## 安装

需要 [Node.js](https://nodejs.org) 20 以上和 [git](https://git-scm.com)。

```sh
npx github:mindtravel/html-notebook install
```

装好后会显示第一页的地址，用浏览器打开，再和 AI 开一个新对话就行。

用 Codex 的话，还要在里面运行一次 `/hooks`，信任新加的两个钩子。Codex 对所有钩子都这样要求。

## 把已有的东西搬进来

把这句话发给你的 AI：

> 用 html-notebook skill，把我现有的项目进度和已经做好的网页整理进去。先列清单给我看，我同意后再复制，原件不动。

之后照常说话就行：“把这个记下来”“厨房那件事我们上次怎么定的？”“做一页，比较这三个方案”。

## AI 会收到什么

- 对话开始时：两层文件夹的名字，不包括页面内容。
- 写完一页后：哪里写错了，像编译器报错那样告诉它。

```
旅行/里斯本.html:12  <div> 没有闭合
旅行/里斯本.html:20  地图.png 不在页面旁边
把这个文件改好就行。
```

页面搬家或改名后，页面之间的链接会自动改好。

## 文件都是你的

页面就是普通文件夹里的普通 `.html` 文件，没有数据库，不用注册。随便移动、改名、删除；哪天不用 HTML Notebook 了，任何浏览器照样能打开。

文件夹里有一个 git 仓库，对话开始时存一次快照，最多半小时一次，改坏了能找回以前的版本。

## 支持情况

| | |
|---|---|
| Windows | 每天在用 |
| macOS、Linux | 通过了测试，实际用得还少。“复制”会把文件存下来，不进剪贴板；不会开机自启，下次和 AI 对话时启动 |
| Claude Code、Codex、Antigravity | 有 skill，也会自动检查 |
| 其他能运行命令的 AI | 把 [`skill/SKILL.md`](skill/SKILL.md) 给它，由它自己运行检查 |

## 隐私和安全

- HTML Notebook 不往外发任何东西。**但 AI 读了哪一页，那一页就会发给它的模型服务商**，和读其他文件一样。
- 后台有一个小程序，只在本机 `127.0.0.1` 上监听。它凭笔记本文件夹里的密钥修改和复制页面，不对外提供页面。
- 页面就是网页，里面的脚本会运行，也能用这个密钥改别的页面。信不过的网页不要放进来。
- 安装程序会给找到的 AI 加上 skill 和钩子，改设置之前先备份（`*.before-html-notebook`）。

## 更新和卸载

```sh
npx github:mindtravel/html-notebook install     # 再运行一次就是更新
npx github:mindtravel/html-notebook uninstall   # 页面会留下
```

## 参与

见 [CONTRIBUTING.md](CONTRIBUTING.md)。使用 [MIT](LICENSE) 许可证。
