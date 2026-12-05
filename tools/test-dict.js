'use strict';

const fs = require('fs');
const path = require('path');
const { makeMatcher, normalize } = require('../src/payload');

const ROOT = path.join(__dirname, '..');
const dict = JSON.parse(fs.readFileSync(path.join(ROOT, 'dictionary', 'zh-CN.json'), 'utf8'));

let failed = 0;
function check(name, cond, extra) {
  if (cond) return;
  failed++;
  console.log('  FAIL  ' + name + (extra ? '  ' + extra : ''));
}

check('texts 存在', dict.texts && typeof dict.texts === 'object');
check('textPatterns 是数组', Array.isArray(dict.textPatterns));
check('attrs 存在', dict.attrs && typeof dict.attrs === 'object');

for (const [k, v] of Object.entries(dict.texts)) {
  check('空译文: ' + k, typeof v === 'string' && v.trim().length > 0);
  check('键未归一化: ' + k, k === normalize(k));
}

for (const p of dict.textPatterns) {
  try { new RegExp(p[0], p[2] || ''); } catch (e) { check('正则无法编译: ' + p[0], false, e.message); }
  check('正则替换缺少捕获引用: ' + p[0], !/\(.+\)/.test(p[0]) || /\$\d/.test(p[1]) || !/\([^?]/.test(p[0]));
}

const tr = makeMatcher(dict);
const cases = [
  ['Home', '主页'],
  ['Settings', '设置'],
  ['New chat', '新建聊天'],
  ['Pull request', '拉取请求'],
  ['3 sessions', '3 个会话'],
  ['2 days ago', '2 天前'],
  ['Page 2 of 5', '第 2 页，共 5 页'],
  ['3 files', '3 个文件'],
  ['Cannot translate this random sentence', null],
  ['已经是中文了', null]
];

for (const [input, expect] of cases) {
  const got = tr(input);
  check('翻译用例: ' + input, got === expect, 'got=' + JSON.stringify(got) + ' expect=' + JSON.stringify(expect));
}

const attrPatterns = (dict.attrPatterns || []).map(([p, r, f]) => [new RegExp(p, f || ''), r]);
function trAttr(s) {
  const n = normalize(s);
  if (dict.attrs[n] !== undefined) return dict.attrs[n];
  for (const [re, rep] of attrPatterns) if (re.test(n)) return n.replace(re, rep);
  return null;
}
check('属性用例', trAttr('Open user menu for alice') === '打开 alice 的用户菜单', trAttr('Open user menu for alice'));

console.log('');
console.log('texts=' + Object.keys(dict.texts).length + ' patterns=' + dict.textPatterns.length + ' attrs=' + Object.keys(dict.attrs).length);
console.log(failed ? 'FAILED: ' + failed : 'OK');
process.exit(failed ? 1 : 0);
