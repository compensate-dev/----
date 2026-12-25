// 只使用本机的临时端口，验证读者真正使用的站点入口和不依赖模型的功能。
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";

test("本机站点：页面和词库可读、私有文件隔离、音视频分段、规则小测", async t => {
  const child = spawn(process.execPath, ["server/index.mjs"], {
    cwd: new URL("../", import.meta.url),
    stdio: ["ignore", "pipe", "inherit"],
    // 即使小测意外走到模型分支，也不能使用本机保存的云端凭据。
    env: { ...process.env, PORT: "0", LIYU_LOCAL_MODEL: "test", LIYU_LOCAL_BASE: "http://127.0.0.1:1" },
  });
  const closed = once(child, "close");
  t.after(async () => {
    child.kill();
    await closed;
  });

  const signal = AbortSignal.timeout(20_000);
  let origin;
  for await (const line of createInterface({ input: child.stdout, signal })) {
    const port = line.match(/http:\/\/localhost:(\d+)/)?.[1];
    if (port) {
      origin = `http://127.0.0.1:${port}`;
      break;
    }
  }
  assert.ok(origin, "未能取得本机服务地址");
  const request = (path, options = {}) => fetch(origin + path, { signal, redirect: "error", ...options });
  for (const path of ["/", "/pages/learn.html", "/js/wenwu-build/atelier.css?v=1", "/data/liyu-data.json"]) {
    assert.equal((await request(path, { method: "HEAD" })).status, 200, path);
  }
  for (const path of ["/.env.local", "/server/index.mjs", "/logs/guide.jsonl", "/data/history/vectors.json"]) {
    assert.equal((await request(path, { method: "HEAD" })).status, 404, path);
  }
  for (const path of ["/assets/video/life-hero-river.mp4", "/assets/audio/home-background.flac"]) {
    const media = await request(path, { headers: { range: "bytes=4-19" } });
    assert.equal(media.status, 206, path);
    assert.match(media.headers.get("content-range") || "", /^bytes 4-19\/\d+$/);
    assert.equal((await media.arrayBuffer()).byteLength, 16);
  }
  const quiz = await request("/api/guide", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action: "quiz", kind: "imagery", count: 1 }),
  });
  assert.equal(quiz.status, 200);
  const result = await quiz.json();
  assert.equal(result.model, "rule");
  assert.equal(result.items.length, 1);
});
