# 使用说明

[English](guide.md)

安装时跟随电脑的语言。想自己选，用 `install zh` 装中文版，用 `install en` 装英文版；以后再运行一次就能换。

用 Codex 的话，装好后在里面运行一次 `/hooks`，信任新加的两个钩子。Codex 对所有钩子都这样要求。

## agent 会收到什么

- 对话开始时：两层文件夹的名字，不包括页面内容。
- 写完一页后：哪里写错了，像编译器报错那样告诉它。

```
旅行/里斯本.html:12  <div> 没有闭合
旅行/里斯本.html:20  地图.png 不在页面旁边
把这个文件改好就行。
```

页面、文件、文件夹搬走或改名后，指向它们的链接会自动跟过去；带链接的页面自己搬家也一样。在 Windows 上，笔记本外面的文件也跟得上。

## 自己能直接改什么

点「编辑」，点哪行就改哪行。回车在下面加一行，圆点、字号都跟着；空行上按退格，这行就删掉。在卡片和表格的格子里，回车是在同一个框里多一行。发淡的地方（图、脚本画出来的字）改不了。这些，还有加粗、换颜色、加卡片加表格，都用 agent 自带的批注告诉它。

编辑时，网页自己的按钮和折叠照常能用。网页的脚本可以看 `<html>` 上有没有 `data-editing`，知道自己正在被编辑。

## 让几页长得一样

页面长什么样，由它自己说了算；什么都没说的，就是浏览器原本的样子。想让很多页用同一种样子，在笔记本里建一个文件夹「模板」，放一页进去，比如 `模板/报告.html`，样式写在它的 `<style>` 里。哪一页要用，就在那一页里写：

```html
<link rel="stylesheet" href=".报告.css">
```

这个文件不用自己做，下次检查时会照着模板做好，放到页面旁边。以后改模板那一页，引用它的页面都跟着变；复制出去的那一份自带样式。

模板起名叫 `默认`，没有样式的页面就会自动加上这一行。哪一页不想要，写上自己的 `<style>` 就行。没有这个模板，哪一页都不会加东西。

## 打开原件

页面里的链接可以指向这台电脑上的任何文件或文件夹。鼠标停在上面，顶栏会写出它在哪；点一下，就用你平时的程序打开，文件夹则直接弹出来。正文里写着的路径（如 `D:\片子\成片.mp4`）也能点，只要那里真有东西。

程序和脚本不会运行，只在文件夹里替你选中。

## 给别人看

点「复制」，整页连同图片变成一个文件，粘贴到聊天里就能发。agent 要同样的文件，可以运行：

```sh
node ~/html-notebook/.program/notebook.mjs copy 页面名
```

想要一个谁都能打开的网址，让 agent 把页面放到 GitHub Pages 上。那里的内容是公开的。

## 文件都是你的

页面就是普通文件夹里的普通 `.html` 文件，没有数据库，不用注册。随便移动、改名、删除；哪天不用 HTML Notebook 了，任何浏览器照样能打开。

文件夹里有一个 git 仓库，对话开始时存一次快照，最多半小时一次，改坏了能找回以前的版本。

## 支持情况

| | |
|---|---|
| Windows | 每天在用 |
| Linux | 通过了测试，实际用得还少。“复制”会把文件存下来，不进剪贴板；不会开机自启，下次和 agent 对话时启动 |
| macOS | 按和 Linux 一样来做的，这一版没有在上面测试 |
| Claude Code、Codex、Antigravity | 有 skill，也会自动检查 |
| Cursor、VS Code + GitHub Copilot、Windsurf（现名 Devin Desktop）、Gemini CLI、Trae、Trae CN、CodeBuddy | 有 skill，也会自动检查；按官方文档做的，还没在真软件里试过。VS Code 要有 `~/.copilot`，Windsurf 要有 Devin 自己的文件夹（`~/.config/devin`，Windows 上是 `%APPDATA%\devin`），才会自动检查，没有就只有 skill。Trae 要在 设置 > Hooks 里确认钩子是打开的，CodeBuddy 要运行 `/hooks` 审核 |
| WorkBuddy、Qoder、QoderWork、Kiro、Cline、Roo Code、OpenCode、Zed、JetBrains Junie、Kimi、Qwen Code、Kilo Code、Droid、OpenClaw | 有 skill，由它自己运行检查；还没在真软件里试过 |
| 豆包电脑版 | 手动加：在它的技能页选「上传技能」，上传一个装有 `SKILL.md` 的文件夹（用 [`SKILL.zh-CN.md`](../skill/SKILL.zh-CN.md)，改名为 `SKILL.md`）。它要能读写本机文件、运行命令才用得上 |
| DSH 0.3 及以后 | 有 skill；在 DSH 里把 `github:mindtravel/html-notebook` 加为插件后，也会自动检查。DSH 自带的预览里也有顶栏，能直接改字 |
| 其他能运行命令的 agent | 很多会读 `~/.agents/skills`，上面这些里读它的，skill 就装在那里。不读的，把 [`skill/SKILL.zh-CN.md`](../skill/SKILL.zh-CN.md) 给它，由它自己运行检查 |

## 隐私和安全

- HTML Notebook 不往外发任何东西。**但 agent 读了哪一页，那一页就会发给它的模型服务商**，和读其他文件一样。
- 后台有一个小程序，只在本机 `127.0.0.1` 上监听。只有拿着笔记本文件夹里那把密钥，才能通过它看、改、复制页面。
- 页面就是网页，里面的脚本会运行，也能用这个密钥改别的页面。信不过的网页不要放进来。
- 安装程序会给找到的 agent 加上 skill 和钩子，改设置之前先备份（`*.before-html-notebook`）。

## 更新和卸载

```sh
npx github:mindtravel/html-notebook install     # 再运行一次就是更新
npx github:mindtravel/html-notebook uninstall   # 页面会留下
```
