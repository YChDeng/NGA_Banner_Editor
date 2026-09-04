const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const renderer = fs.readFileSync('src/renderer.js', 'utf8');
const css = fs.readFileSync('src/editor.css', 'utf8') + fs.readFileSync('src/app.css', 'utf8');

function colorFieldTemplate() {
  const match = renderer.match(/function renderColorField\([\s\S]*?\n  \}/);
  assert.ok(match, 'renderColorField should exist');
  return match[0];
}

test('color field does not label-wrap the native color input', () => {
  const template = colorFieldTemplate();
  assert.match(template, /<div class="color-field"><span class="color-field-label">/);
  assert.doesNotMatch(template, /<label class="color-field">/);
  assert.match(template, /<input class="color-swatch-input" type="color"/);
  assert.match(template, /<input class="color-hex-input"/);
  assert.match(template, /data-edit-kind="color"/);
  assert.match(template, /data-edit-kind="color-alpha"/);
  assert.match(template, /data-edit-kind="color-alpha-range"/);
  assert.match(template, /data-focus-key="range:/);
  assert.match(template, /alphaData = allowsAlpha/);
  assert.match(template, /maxlength="7"/);
  assert.match(template, /maxlength="9"/);
  assert.match(template, /color-alpha-preview/);
});

test('color swatch uses a separate native input inside its preview frame', () => {
  assert.match(css, /\.color-swatch \{[^}]*width: 34px;[^}]*height: 34px;[^}]*overflow: hidden;/s);
  assert.match(css, /\.color-swatch-input \{[^}]*width: 100% !important;[^}]*height: 100%;[^}]*padding: 3px;[^}]*border: 0;/s);
  assert.match(css, /\.color-swatch-input::-webkit-color-swatch-wrapper \{ padding: 0; \}/);
  assert.doesNotMatch(css, /color-alpha-control/);
  assert.doesNotMatch(css, /color-alpha-popover|color-alpha-picker/);
  assert.match(css, /\.color-alpha-inline \{[^}]*flex-wrap:wrap;/s);
  assert.match(css, /\.color-alpha-slider input\[type="range"\] \{[^}]*width:120px;/s);
  assert.match(css, /\.resource-fields \.color-alpha-slider,[\s\S]*\.text-style-fields \.color-alpha-slider \{[^}]*display:inline-flex;[^}]*grid-template-columns:none;[^}]*gap:4px;[^}]*margin-left:4px;/s);
  assert.match(css, /\.color-alpha-inline \{[^}]*column-gap:14px;[^}]*row-gap:6px;/s);
  assert.match(css, /\.color-alpha-slider \+ \.color-hex-input \{ margin-left:4px; \}/);
  assert.match(css, /\.color-alpha-preview-fill \{[^}]*background:var\(--alpha-preview-color/);
});

test('color field div keeps the former two-column alignment', () => {
  assert.match(css, /\.color-field \{[^}]*display: grid;[^}]*grid-template-columns: 5\.5em auto;[^}]*gap: 6px;[^}]*align-items: center;/s);
});
