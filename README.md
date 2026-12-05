# GitHub Copilot 桌面版中文界面

把 Windows 上的 GitHub Copilot 桌面版变成中文。不改程序、不花钱、随时能关。

> 不想看技术词？直接看 [使用说明](使用说明.md)，那里全是人话。

## 为什么做这个

Copilot 桌面版目前只有英文界面，官方也没有中文计划。这个项目用运行时替换的方式，把菜单、按钮、设置、弹窗换成中文，不改动 Copilot 的程序文件，升级也不用重装。

界面译文是随仓库分发的静态词库，运行时不联网、不调用任何翻译服务，完全免费。AI 的回复不翻译，而是让它直接用中文回答——没有延迟，也不会把代码和术语翻坏。

## 三步开始

1. 把 Copilot 彻底退出（右下角托盘图标也要退）；
2. 双击 `启动（无窗口）.vbs`（想看启动过程就用 `启动.cmd`）；
3. 等半分钟，界面就是中文。

文件夹放哪儿都行。程序会自己找 Copilot 装在哪儿，找到一次就记住。想停的时候双击 `停止.vbs`。

想以后不用管：再双击一次 `安装开机启动.cmd`。之后正常打开 Copilot 就会自动变中文，关掉 Copilot 后台也会自己退出。

## 文件说明

| 文件 | 用途 |
|---|---|
| `启动（无窗口）.vbs` | 双击启动，没有黑窗口 |
| `启动.cmd` | 想看启动过程时用，会留一个黑窗口 |
| `停止.vbs` | 停止汉化，恢复英文 |
| `安装开机启动.cmd` | 设一次，以后随 Copilot 自动开关 |
| `取消开机启动.cmd` | 取消自动 |
| `诊断.cmd` | 出问题时双击，生成检查报告 |
| `管理员运行.cmd` | 普通方式打不开时用 |
| `使用说明.md` | 白话版说明书 |

第一次运行只会在你自己的用户设置里加一条小开关，不需要管理员权限。

## 它能做什么

- 菜单、按钮、设置、弹窗、提示，换成中文；
- 代码、路径、模型名、你自己发的消息，不动；
- AI 的回复：让它直接说中文，不翻译，所以不用等，也不会把代码翻坏。

## 它不会做什么

- 不改 Copilot 的程序文件；
- 不联网、不上传聊天记录、文件名或代码；
- 不收钱，没有会员，没有次数限制。

## 想变回英文

双击 `停止.vbs`，刷新 Copilot 页面。或者运行：

```bat
node src/cli.js restore
```

## 出问题了

先看 [使用说明](使用说明.md) 第八节。还是不行，运行：

```bat
node src/cli.js doctor
```

把输出贴到 issue 里。

## 常用命令

```bat
node src/cli.js start      :: 启动并变中文（默认）
node src/cli.js doctor     :: 检查哪里出了问题
node src/cli.js harvest    :: 导出还没翻译的英文
node src/cli.js restore    :: 中文 / 英文来回切
```

---

## 给开发者

### 原理

Copilot 桌面版是 Tauri + WebView2。启动时给它加一个本机调试开关，然后用调试协议连进去，在页面里按词典替换文字。应用本体不动，所以升级不用重装。

1. `启动.cmd` 检查用户级策略，没有就写 `--remote-debugging-port=9222`（只对 `github.exe`）；
2. 启动 Copilot，等 `127.0.0.1:9222`；
3. 连上 `tauri.localhost` 页面，用 `Page.addScriptToEvaluateOnNewDocument` 注入引擎；
4. 引擎按「整句 → 逐节点 → 属性」三层匹配，替换文案；
5. `MutationObserver` + 3 秒兜底轮询处理 React 重渲染，刷新后自动重注入。

### 目录

```
src/payload.js     页面内引擎（整句优先、原文还原、统计、harvest）
src/cdp.js         调试协议客户端（零依赖，Node 22 内置 WebSocket）
src/injector.js    注入、保活、断线重连
src/launcher.js    找安装路径、读写策略、启动、版本探测
src/cli.js         命令行入口
dictionary/        词典（parts/ 是源文件，zh-CN.json 是合并产物）
tools/             合并词典、词典测试、DOM 测试
```

### 词典

`dictionary/zh-CN.json` 是运行时读的文件，由 `dictionary/parts/*.json` 合并而来。

| 字段 | 作用 | 示例 |
|---|---|---|
| `texts` | 精确文本 | `"Home": "主页"` |
| `textPatterns` | 文本正则 | `["^(\\d+) files?$", "$1 个文件", ""]` |
| `attrs` | 属性精确匹配 | `"Open in panel": "在面板中打开"` |
| `attrPatterns` | 属性正则 | `["^Open user menu for (.+)$", "打开 $1 的用户菜单", ""]` |
| `wholeElements` | 多文本节点整句 | `"Chat: New chat": "聊天: 新建聊天"` |

加词的流程：

1. `node src/cli.js harvest` 导出 `harvest.json`；
2. 挑高频的写进 `dictionary/parts/` 下的 JSON；
3. `node tools/build-dict.js` 合并；
4. `node tools/test-dict.js` 和 `node tools/test-dom.js` 自检。

### 测试

```bat
node tools/test-dict.js   :: 词典结构、正则、样例
node tools/test-dom.js    :: 模拟页面里跑一遍注入（需要 npm i --no-save jsdom）
```

### 已知限制

- 图标、图片里内嵌的英文翻不了；
- 未收录的动态文案会保留英文，用 `harvest` 补；
- 只支持 Windows + WebView2 版 Copilot；
- 调试端口只监听本机，但本机任何程序都能连，用完可以删策略关掉。

## 免责声明

非官方社区汉化，与 GitHub 公司无关。仅供学习交流，请遵守 GitHub Copilot 服务条款。使用风险自负。

## License

MIT。基于 [zhao818/copilot-desktop-zh](https://github.com/zhao818/copilot-desktop-zh)，保留原始版权声明。
