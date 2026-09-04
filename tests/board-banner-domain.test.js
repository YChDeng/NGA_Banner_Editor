'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractBoardBannerHref } = require('../src/board-banner-domain');

test('extracts the editable banner topic only from the board header heading', () => {
  const html = `<div id="toptopics"><a href="/read.php?tid=111">ordinary</a><h3><a href='/thread.php?fid=854'>board</a><a href="/read.php?tid=39066831&amp;page=1">banner</a></h3></div><div id="toppedtopic"><a href="/read.php?tid=999">not selected</a></div>`;
  assert.equal(extractBoardBannerHref(html), '/read.php?tid=39066831&page=1');
});

test('does not guess a topic when the board header has no editable banner link', () => {
  assert.equal(extractBoardBannerHref(`<div id="toptopics"><a href="/read.php?tid=111">ordinary</a></div>`), '');
  assert.equal(extractBoardBannerHref(`<h3><a href="/read.php?tid=222">outside</a></h3>`), '');
});
