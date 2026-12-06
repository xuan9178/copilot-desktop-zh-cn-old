'use strict';

// 合并旧词典与新增词条，生成最终的 dictionary/zh-CN.json
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const OLD = process.env.OLD_DICT || 'D:/GitHub Copilot/copilot-zh/dictionary.json';

function norm(s) {
  return String(s)
    .replace(/\u00a0/g, ' ')
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201c\u201d]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

function readJson(p, fallback) {
  try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { return fallback; }
}

const old = readJson(OLD, { texts: {}, textPatterns: [], attrs: {}, attrPatterns: [], wholeElements: {} });

const texts = {};
let collisions = 0;
function addText(k, v) {
  const key = norm(k);
  if (!key || !v) return;
  if (texts[key] !== undefined && texts[key] !== v) collisions++;
  texts[key] = v;
}

for (const [k, v] of Object.entries(old.texts || {})) addText(k, v);

// 所有新增词条放在 dictionary/parts/ 下，按文件名顺序合并，后面的覆盖前面的
const partsDir = path.join(ROOT, 'dictionary', 'parts');
const partFiles = fs.readdirSync(partsDir).filter((f) => f.endsWith('.json')).sort();
for (const f of partFiles) {
  const data = readJson(path.join(partsDir, f), {});
  for (const [k, v] of Object.entries(data)) addText(k, v);
}

// 修正旧规则里丢失捕获组的问题
const FIXES = new Map([
  ['^Preview: (.+)$', ['^Preview: (.+)$', '预览：$1', '']],
  ['^(\\d+) action without shortcut$', ['^(\\d+) actions? without shortcut$', '$1 个操作，无快捷键', '']],
  ['^Removes (.+) from the sidebar\\. Your main checkout stays, but session worktrees are deleted and recovering uncommitted work from them is manual\\.$',
    ['^Removes (.+) from the sidebar\\. Your main checkout stays, but session worktrees are deleted and recovering uncommitted work from them is manual\\.$',
      '从侧边栏移除 $1。你的主检出会保留，但会话工作树会被删除，未提交的工作需要手动恢复。', '']],
  ['^(\\d+) (issue|issues)$', ['^(\\d+) (issue|issues)$', '$1 个议题', '']],
  ['^Chat messages used: (\\d+)%$', ['^Chat messages used: (\\d+)%$', '聊天消息已使用：$1%', '']],
  ['^Chat messages quota: (\\d+)% used$', ['^Chat messages quota: (\\d+)% used$', '聊天消息配额：已用 $1%', '']],
  ['^Model provider status checked: (\\d+) connected\\.$', ['^Model provider status checked: (\\d+) connected\\.$', '模型提供方状态检查：已连接 $1 个。', '']],
  ['^Provided by your GitHub account @(.+)\\.$', ['^Provided by your GitHub account @(.+)\\.$', '由你的 GitHub 账号 @$1 提供。', '']],
  ['^Connected, (.+)$', ['^Connected, (.+)$', '已连接：$1', '']]
]);

const patterns = [];
const seenPat = new Set();
for (const p of old.textPatterns || []) {
  const key = p[0];
  const fixed = FIXES.get(key) || p;
  if (seenPat.has(fixed[0])) continue;
  seenPat.add(fixed[0]);
  patterns.push(fixed);
}

const EXTRA = [
  ['^(\\d+) selected$', '已选择 $1 项', ''],
  ['^Page (\\d+) of (\\d+)$', '第 $1 页，共 $2 页', ''],
  ['^(\\d+) files?$', '$1 个文件', ''],
  ['^(\\d+) folders?$', '$1 个文件夹', ''],
  ['^(\\d+) items?$', '$1 项', ''],
  ['^(\\d+) lines?$', '$1 行', ''],
  ['^(\\d+) (second|seconds)$', '$1 秒', ''],
  ['^(\\d+) (minute|minutes)$', '$1 分钟', ''],
  ['^(\\d+) (hour|hours)$', '$1 小时', ''],
  ['^(\\d+) (day|days)$', '$1 天', ''],
  ['^Today at (.+)$', '今天 $1', ''],
  ['^Yesterday at (.+)$', '昨天 $1', ''],
  ['^Actions for (.+)$', '$1 的操作', ''],
  ['^Provided by the GitHub account @(.+) on github\\.com\\.$', '由 GitHub 账号 @$1 提供。', ''],
  ['^Search (\\d+) palettes…$', '搜索 $1 个配色…', ''],
  ['^Not installed · (.+)$', '未安装 · $1', ''],
  ['^Account actions, @(.+)$', '账号操作，@$1', ''],
  ['^Session: (.+) AI credits, Ctrl \\+ Shift \\+ U$', '会话：$1 AI 积分，Ctrl + Shift + U', ''],
  ['^Chat messages quota: (\\d+)% used, Ctrl \\+ Shift \\+ U$', '聊天消息配额：已用 $1%，Ctrl + Shift + U', ''],
  ['^Downloading update - (.+)$', '正在下载更新 - $1', ''],
  ['^New session in (.+)$', '在 $1 中新建会话', '']
];
for (const p of EXTRA) {
  if (seenPat.has(p[0])) continue;
  seenPat.add(p[0]);
  patterns.push(p);
}

const attrs = {};
for (const [k, v] of Object.entries(old.attrs || {})) {
  const key = norm(k);
  if (key && v) attrs[key] = v;
}

const out = {
  meta: {
    version: '1.5.0',
    updated: new Date().toISOString().slice(0, 10),
    counts: {
      texts: Object.keys(texts).length,
      patterns: patterns.length,
      attrs: Object.keys(attrs).length
    }
  },
  texts,
  textPatterns: patterns,
  attrs,
  attrPatterns: old.attrPatterns || [],
  wholeElements: old.wholeElements || {}
};

fs.writeFileSync(path.join(ROOT, 'dictionary', 'zh-CN.json'), JSON.stringify(out, null, 1) + '\n');
console.log('texts=' + Object.keys(texts).length + ' patterns=' + patterns.length + ' attrs=' + Object.keys(attrs).length);
console.log('collisions=' + collisions);
