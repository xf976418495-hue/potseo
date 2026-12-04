import fs from 'node:fs';
const js = fs.readFileSync('global-theme.js', 'utf8');

// Mock DOM
global.document = {
  documentElement: {
    dataset: {},
    setAttribute: (k, v) => console.log('html attr:', k, v),
    style: { setProperty: (k, v) => console.log('html style set:', k, v) }
  },
  body: {
    dataset: {},
    setAttribute: (k, v) => console.log('body attr:', k, v),
    style: { setProperty: (k, v) => {}, set backgroundImage(v) { console.log('body bg set:', v); } }
  },
  getElementById: (id) => {
    console.log('getElementById:', id);
    return { style: {}, innerText: '' };
  },
  createElement: (tag) => ({ style: {}, appendChild: () => {}, querySelector: () => null, querySelectorAll: () => [] }),
  head: { appendChild: () => {} },
  addEventListener: () => {}
};
global.window = global;
global.window.addEventListener = () => {};
global.CustomEvent = class CustomEvent { constructor(type, data) { this.type = type; this.detail = data ? data.detail : null; } };
global.dispatchEvent = (e) => console.log('dispatchEvent:', e.type, e.detail);
global.localStorage = {
  getItem: () => 'mint_galaxy',
  setItem: (k, v) => console.log('localStorage.setItem:', k, v)
};

try {
  eval(js);
  console.log('global-theme.js evaluated successfully!');
  console.log('Testing window.setGlobalTheme("dreamy_blue")...');
  window.setGlobalTheme('dreamy_blue');
  console.log('Test SUCCESS!');
} catch (e) {
  console.error('Error during execution:', e);
}
