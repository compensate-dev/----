// 用站内原词和书架实卷双向核对，避免同调误链或把题下注当作首句。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const data = JSON.parse(source('../data/liyu-data.json'));
function createReader(fetch = async () => ({ ok: true, json: () => data })) {
  const window = {};
  const document = { currentScript: { src: 'https://example.test/site/js/guide/reading.js?v=1' } };
  runInNewContext(source('../js/guide/reading.js'), { window, document, fetch, URL });
  return window.LiyuGuideReading;
}

test('所有对读链接均能在吟诵书架唯一定位到相同原文', async () => {
  const window = { addEventListener() {} };
  runInNewContext(source('../js/ci-shelf.js'), { window });
  const works = await createReader().load();
  assert.equal(works.length, data.poems.length);
  for (const work of works) {
    const url = new URL(work.href);
    assert.equal(url.pathname, '/site/pages/learn.html');
    assert.equal(url.hash, '#voice');
    const volumes = window.ciBooks.filter(book => `${book.tune}·${book.name}` === url.searchParams.get('read'));
    assert.equal(volumes.length, 1, work.title);
    assert.equal(volumes[0].text.replace(/\s/g, ''), work.content, work.title);
  }
});

test('对读只取原文连续摘句，优先跨期，不能把题注或未收录内容当诗句', async () => {
  const reader = createReader();
  const works = await reader.load();
  for (const word of ['月', '梦', '水', '雨', '花', '愁']) {
    const pairs = reader.pick(works, word);
    assert.ok(pairs.length >= 2, word);
    assert.equal(new Set(pairs.map(work => work.slug)).size, pairs.length);
    assert.notEqual(pairs[0].phase, pairs[1].phase);
    for (const { slug, line } of pairs) {
      assert.ok(line.includes(word));
      assert.ok(data.poems.find(poem => poem.slug === slug).content.includes(line));
    }
  }
  for (const term of ['', '。', '春花秋月何时了？', '呈郑王十二弟', '不存在的原句']) {
    assert.equal(reader.pick(works, term).length, 0);
  }
});

test('词库断网后允许重试，首次使用前不请求，多次打开仅加载一次', async () => {
  let requests = 0;
  const reader = createReader(async url => {
    assert.equal(url.href, 'https://example.test/site/data/liyu-data.json');
    return { ok: ++requests > 1, json: () => data };
  });
  assert.equal(requests, 0);
  await assert.rejects(reader.load(), /词库/);
  await Promise.all([reader.load(), reader.load()]);
  await reader.load();
  assert.equal(requests, 2);
});
