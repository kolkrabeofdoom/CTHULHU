const test = require('node:test');
const assert = require('node:assert/strict');
const { html, escapeHtml, safeUrl } = require('../html-safe.js');

test('escaped eingesetzte Werte', () => {
    const name = '<img src=x onerror="alert(1)">';
    assert.equal(String(html`<b>${name}</b>`), '<b>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</b>');
});

test('Attribute können nicht verlassen werden', () => {
    const evil = '" autofocus onfocus="alert(1)';
    assert.equal(String(html`<div title="${evil}"></div>`), '<div title="&quot; autofocus onfocus=&quot;alert(1)"></div>');
    assert.equal(escapeHtml("'"), '&#39;');
});

test('verschachtelte html-Fragmente bleiben Markup', () => {
    const badge = html`<span class="x">${'A&B'}</span>`;
    assert.equal(String(html`<div>${badge}</div>`), '<div><span class="x">A&amp;B</span></div>');
});

test('Arrays werden elementweise eingesetzt', () => {
    const items = ['<a>', html`<i>ok</i>`];
    assert.equal(String(html`<p>${items}</p>`), '<p>&lt;a&gt;<i>ok</i></p>');
});

test('leere Werte ergeben nichts', () => {
    assert.equal(String(html`${null}${undefined}${false}${0}`), '0');
});

test('safeUrl lässt nur sichere Schemata durch', () => {
    assert.equal(safeUrl('https://cdn.bsky.app/img/avatar.jpg'), 'https://cdn.bsky.app/img/avatar.jpg');
    assert.equal(safeUrl('javascript:alert(1)'), '');
    assert.equal(safeUrl(' JaVaScRiPt:alert(1)'), '');
    assert.equal(safeUrl('data:text/html,<script>'), '');
    assert.equal(safeUrl('data:image/png;base64,AAAA'), 'data:image/png;base64,AAAA');
    assert.equal(safeUrl(''), '');
});
