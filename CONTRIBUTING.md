# 参与翻译

界面上的中文都在 `dictionary/parts/*.json` 里，改 JSON 就行，不用改代码。

## 补词

1. 打开 Copilot，让它变成中文（双击 `启动（无窗口）.vbs`）；
2. 运行：

```bat
node src/cli.js harvest
```

3. 打开生成的 `harvest.json`，里面是当前界面还没翻译的英文，按出现次数排序；
4. 挑高频的，写进 `dictionary/parts/` 下任意一个 JSON，格式 `"English": "中文"`；
5. 合并并自检：

```bat
node tools/build-dict.js
node tools/test-dict.js
node tools/test-dom.js
```

6. 提交 PR。

## 约定

- 术语保持一致：Session 会话、Workspace 工作区、Repository 仓库、Pull request 拉取请求、Issue 议题、Agent 智能体、Canvas 画布；
- 代码、路径、模型名、命令不翻译；
- 按钮和菜单用短词，说明文字用完整句子；
- 中文标点用全角，英文缩写两侧留空格（如 `MCP 服务器`）。
