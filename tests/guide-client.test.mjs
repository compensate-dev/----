// 静态部署或接口异常时，前端不能把空响应直接当 JSON 解析而暴露原始异常。
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { request } from "../js/guide/client.js";

const data = JSON.parse(readFileSync(new URL("../data/liyu-data.json", import.meta.url), "utf8"));
const library = { poems: data.poems, events: data.timeline_events };

test("前端客户端：404 HTML、空响应、模型欠费与正常响应都有可读反馈", async (t) => {
  const nativeFetch = globalThis.fetch;
  const nativeWindow = globalThis.window;
  t.after(() => {
    globalThis.fetch = nativeFetch;
    if (nativeWindow === undefined) delete globalThis.window;
    else globalThis.window = nativeWindow;
  });
  globalThis.window = {
    LiyuGuideReading: { library: async () => library },
  };

  globalThis.fetch = async (input) => {
    const url = String(input);
    if (url.includes("/static-404")) {
      return new Response("<html><body>Not Found</body></html>", {
        status: 404,
        headers: { "Content-Type": "text/html; charset=utf-8" },
      });
    }
    if (url.includes("/empty-200")) return new Response("", { status: 200 });
    if (url.includes("/quota")) {
      return new Response(JSON.stringify({ error: "梦客暂时走神了：模型服务返回 402" }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ action: "ask", answer: "来自后端", model: "mock-cloud" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  };

  const timeline = await request(
    { action: "ask", message: "初读李煜，先看哪三件生平大事？" },
    { endpoint: "https://example.test/static-404" },
  );
  assert.equal(timeline.local, true);
  assert.equal(timeline.model, "rule");
  assert.match(timeline.answer, /961/);
  assert.match(timeline.answer, /975/);
  assert.match(timeline.answer, /976/);
  assert.doesNotMatch(timeline.answer, /Unexpected end of JSON input/);

  const empty = await request(
    { action: "search", message: "月" },
    { endpoint: "https://example.test/empty-200" },
  );
  assert.equal(empty.local, true);
  assert.ok(empty.sources.length >= 1);

  await assert.rejects(
    request(
      { action: "ci_continue", draft: "晚风吹过", patternId: "xiang", scope: "first" },
      { endpoint: "https://example.test/quota" },
    ),
    /额度不足/,
  );

  const remote = await request(
    { action: "ask", message: "《相见欢》写了什么？" },
    { endpoint: "https://example.test/remote" },
  );
  assert.equal(remote.model, "mock-cloud");
  assert.equal(remote.answer, "来自后端");
});
