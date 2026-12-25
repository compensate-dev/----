// 只在回环地址验证演示入口；口令从本次子进程获取，不写入日志或测试报告。
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

test("临时演示：口令、资源边界、媒体分段和同源梦客请求", async (t) => {
  const child = spawn(process.execPath, ["server/index.mjs", "--demo", "--preview"], {
    cwd: new URL("../", import.meta.url),
    stdio: ["ignore", "pipe", "ignore"],
    // 即使小测意外走到模型分支，也不应触发真实的云端调用。
    env: { ...process.env, LIYU_LOCAL_MODEL: "demo-test", LIYU_LOCAL_BASE: "http://127.0.0.1:1" },
  });
  const closed = new Promise((resolve) => child.once("close", resolve));
  t.after(async () => {
    child.kill();
    await closed;
  });

  const signal = AbortSignal.timeout(20_000);
  let origin, password;
  for await (const line of createInterface({ input: child.stdout, signal })) {
    origin ||= line.match(/本机预览：(http:\/\/127\.0\.0\.1:\d+)/)?.[1];
    password ||= line.match(/本次口令：([A-Za-z0-9_-]+)/)?.[1];
    if (origin && password) break;
  }
  assert.ok(origin && password, "未能取得本机演示入口");
  const authorization = `Basic ${Buffer.from(`guest:${password}`).toString("base64")}`;
  const request = (path, options = {}) => fetch(origin + path, { signal, redirect: "error", ...options });
  const post = (headers = {}, body = '{"action":"quiz","count":1}') => request("/api/guide", {
    method: "POST", body, headers: { authorization, origin, "Content-Type": "application/json", ...headers },
  });

  const anonymous = await request("/");
  assert.equal(anonymous.status, 401);
  assert.match(anonymous.headers.get("www-authenticate") || "", /^Basic /i);
  assert.equal((await post({ authorization: "" })).status, 401);
  assert.equal((await request("/", { headers: { authorization: "Basic Z3Vlc3Q6" } })).status, 401);

  const head = (path) => request(path, { method: "HEAD", headers: { authorization } });
  for (const path of ["/", "/pages/learn.html", "/js/wenwu-build/atelier.css?v=1", "/data/liyu-data.json"]) {
    assert.equal((await head(path)).status, 200, path);
  }
  // 包含 Windows 反斜杠变体，避免路径解码和文件系统归一化后越过公开目录。
  for (const path of [
    "/.env.local", "/README.md", "/server/index.mjs", "/dev/gallery/viewer.js", "/logs/guide.jsonl",
    "/data/history/vectors.json", "/data/facts.json", "/js/..%2Fdev/gallery/viewer.js",
    "/js/..%5Cdev%5Cgallery%5Cviewer.js", "/api/other",
  ]) {
    assert.equal((await head(path)).status, 404, path);
  }
  for (const path of ["/assets/video/life-hero-river.mp4", "/assets/audio/home-background.flac"]) {
    const media = await request(path, { headers: { authorization, range: "bytes=4-19" } });
    assert.equal(media.status, 206, path);
    assert.match(media.headers.get("content-range") || "", /^bytes 4-19\/\d+$/);
    assert.equal((await media.arrayBuffer()).byteLength, 16);
  }

  assert.equal((await post({ origin: "https://example.invalid" })).status, 403);
  assert.equal((await post({ "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post({}, " ".repeat(2 * 1024 * 1024 + 1))).status, 413);
  const quiz = await post();
  assert.equal(quiz.status, 200);
  const result = await quiz.json();
  assert.equal(result.model, "rule");
  assert.equal(result.items.length, 1);
});
