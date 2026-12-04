import fs from 'node:fs';
import vm from 'node:vm';

const noop = () => {};
const style = { setProperty: noop, colorScheme: '' };
const element = { dataset: {}, style, setAttribute: noop };
const context = {
  console: { warn: noop },
  localStorage: { getItem: () => null, setItem: noop },
  CustomEvent: class CustomEvent {
    constructor(type, init) { this.type = type; this.detail = init?.detail; }
  },
  document: {
    documentElement: element,
    body: { ...element, dataset: {}, style: { ...style } },
    head: { appendChild: noop },
    readyState: 'loading',
    addEventListener: noop,
    getElementById: () => null,
    createElement: () => ({ style: {} })
  },
  addEventListener: noop,
  dispatchEvent: noop
};
context.window = context;

vm.runInNewContext(fs.readFileSync('global-theme.js', 'utf8'), context);

function parseColor(value) {
  if (value.startsWith('#')) {
    const hex = value.slice(1);
    const full = hex.length === 3 ? [...hex].map(char => char + char).join('') : hex;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: 1
    };
  }

  const match = value.match(/rgba?\(([^)]+)\)/);
  if (!match) throw new Error(`Unsupported color: ${value}`);
  const parts = match[1].split(',').map(part => Number(part.trim()));
  return { r: parts[0], g: parts[1], b: parts[2], a: parts[3] ?? 1 };
}

function composite(foreground, background) {
  const alpha = foreground.a;
  return {
    r: foreground.r * alpha + background.r * (1 - alpha),
    g: foreground.g * alpha + background.g * (1 - alpha),
    b: foreground.b * alpha + background.b * (1 - alpha),
    a: 1
  };
}

function luminance(color) {
  const channels = [color.r, color.g, color.b].map(channel => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function contrast(foreground, background) {
  const light = Math.max(luminance(foreground), luminance(background));
  const dark = Math.min(luminance(foreground), luminance(background));
  return (light + 0.05) / (dark + 0.05);
}

const failures = [];
for (const theme of Object.values(context.THEMES_CONFIG)) {
  const vars = theme.vars;
  const page = parseColor(vars['--color-bg']);
  const card = composite(parseColor(vars['--color-surface-card']), page);
  const checks = [
    ['main', '--color-text-main', page, 7],
    ['card title', '--color-text-main', card, 7],
    ['card body', '--color-text-sub', card, 4.5],
    ['secondary', '--color-text-secondary', card, 4.5],
    ['muted', '--color-text-muted', card, 4.5]
  ];

  for (const [label, token, background, minimum] of checks) {
    const ratio = contrast(parseColor(vars[token]), background);
    if (ratio < minimum) {
      failures.push(`${theme.id} ${label}: ${ratio.toFixed(2)} < ${minimum}`);
    }
  }
}

if (failures.length) {
  console.error(`Theme contrast check failed:\n${failures.join('\n')}`);
  process.exit(1);
}

console.log(`Theme contrast check passed for ${context.ALL_THEMES.length} themes.`);
