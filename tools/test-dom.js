'use strict';

let JSDOM;
try {
  ({ JSDOM } = require('jsdom'));
} catch (e) {
  console.log('jsdom 未安装，跳过 DOM 测试（npm i --no-save jsdom）');
  process.exit(0);
}

const { buildPayload } = require('../src/payload');
const dict = require('../dictionary/zh-CN.json');

const html = `<!doctype html><html><body>
<button id="b1">Home</button>
<button id="b2">New chat</button>
<input id="i1" placeholder="Search">
<div id="d1">New <!-- -->chat</div>
<pre><code id="c1">Home</code></pre>
<p id="p1">Cannot translate this random sentence</p>
<button id="b3" title="Open in panel">x</button>
<textarea id="t1">Home</textarea>
</body></html>`;

const dom = new JSDOM(html, { runScripts: 'outside-only' });
const { window } = dom;
window.eval(buildPayload(dict));

let failed = 0;
function eq(name, got, expect) {
  if (got === expect) return;
  failed++;
  console.log('  FAIL  ' + name + '  got=' + JSON.stringify(got) + ' expect=' + JSON.stringify(expect));
}

const d = window.document;
eq('普通文本', d.getElementById('b1').textContent, '主页');
eq('短语', d.getElementById('b2').textContent, '新建聊天');
eq('placeholder', d.getElementById('i1').getAttribute('placeholder'), '搜索');
eq('拆分文本节点', d.getElementById('d1').textContent.replace(/\s+/g, ''), '新建聊天');
eq('代码块不翻译', d.getElementById('c1').textContent, 'Home');
eq('未知文本不翻译', d.getElementById('p1').textContent, 'Cannot translate this random sentence');
eq('title 属性', d.getElementById('b3').getAttribute('title'), '在面板中打开');
eq('输入框不翻译', d.getElementById('t1').value, 'Home');

const stats = window.__cpzh.stats();
eq('统计到中文', stats.zh > 0, true);
eq('统计到英文', stats.en >= 1, true);

window.__cpzh.restore();
eq('还原', d.getElementById('b1').textContent, 'Home');
window.__cpzh.toggle();
eq('再切回中文', d.getElementById('b1').textContent, '主页');

console.log('');
console.log('stats=' + JSON.stringify({ total: stats.total, zh: stats.zh, en: stats.en }));
console.log(failed ? 'FAILED: ' + failed : 'OK');
process.exit(failed ? 1 : 0);
