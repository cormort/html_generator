// editor.js 純函式單元測試（零依賴）：node --test tests/editor.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const src = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', 'editor.js'), 'utf8');

const stubEl = () => new Proxy(function () {}, {
  get: (_, k) => (k === 'classList' ? { add() {}, remove() {} } : k === 'dataset' || k === 'style' ? {} : stubEl()),
  set: () => true,
  apply: () => stubEl(),
});
const store = new Map();
const window = {
  addEventListener() {},
  localStorage: { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) },
};
const ctx = vm.createContext({
  window, console, setTimeout, clearTimeout,
  document: { querySelector: stubEl, querySelectorAll: () => [], createElement: stubEl, createDocumentFragment: stubEl, addEventListener() {} },
  localStorage: window.localStorage,
});
vm.runInContext(src, ctx);
const { AIReplace, Tabs, App } = window;

test('CSS 替換：一般規則', () => {
  const r = AIReplace._replaceCSSRule('a{color:red}\n.btn{color:blue}', '.btn{color:green}');
  assert.equal(r.text, 'a{color:red}\n.btn{color:green}');
});

test('CSS 替換：巢狀 @media', () => {
  const css = '@media (max-width:1px){.x{a:b}}\n.y{c:d}';
  const r = AIReplace._replaceCSSRule(css, '@media (max-width:1px){.x{a:z}}');
  assert.equal(r.text, '@media (max-width:1px){.x{a:z}}\n.y{c:d}');
});

test('CSS 替換：字串內的右括號不影響範圍', () => {
  const r = AIReplace._replaceCSSRule('.a{content:"}"}\n.b{x:y}', '.a{content:"ok"}');
  assert.equal(r.text, '.a{content:"ok"}\n.b{x:y}');
  const r2 = AIReplace._replaceCSSRule(".a{content:'\\'}'}\n.b{x:y}", '.a{k:v}');
  assert.equal(r2.text, '.a{k:v}\n.b{x:y}');
});

test('CSS 替換：註解內的右括號不影響範圍', () => {
  const r = AIReplace._replaceCSSRule('.a{/* } */color:red}\n.b{x:y}', '.a{color:blue}');
  assert.equal(r.text, '.a{color:blue}\n.b{x:y}');
});

test('CSS 替換：選擇器邊界（.btn 不誤中 .card .btn）', () => {
  assert.equal(AIReplace._replaceCSSRule('.card .btn{a:b}', '.btn{a:c}'), null);
});

test('CSS 替換：括號不平衡 → null', () => {
  assert.equal(AIReplace._replaceCSSRule('.a{color:red', '.a{color:blue}'), null);
});

test('Tabs.rename：副檔名改變時更新 mode', () => {
  Tabs.list = [{ id: 't1', name: 'a.html', mode: 'html', content: '' }];
  Tabs.activeId = 'other';
  App.renderTabs = () => {};
  for (const [name, mode] of [['a.md', 'md'], ['a.css', 'css'], ['a.js', 'js'], ['a.html', 'html']]) {
    Tabs.rename('t1', name);
    assert.equal(Tabs.list[0].mode, mode);
    assert.equal(Tabs.list[0].name, name);
  }
});

test('Tabs.rename：同名為 no-op', () => {
  Tabs.list = [{ id: 't1', name: 'a.md', mode: 'md', content: '' }];
  let rendered = 0;
  App.renderTabs = () => { rendered++; };
  Tabs.rename('t1', 'a.md');
  assert.equal(rendered, 0);
});
