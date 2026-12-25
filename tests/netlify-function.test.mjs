// 验证 Netlify 函数入口脱离仓库数据目录也能工作，并确认云端环境变量可被读取。
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const ENTRY = join(ROOT, "netlify", "functions", "guide.mjs");

test("Netlify 函数：无仓库数据目录时仍能读打包底本、规则小测和错误响应", async (t) => {
  const isolated = mkdtempSync(join(tmpdir(), "liyu-netlify-"));
  const previous = {
    NETLIFY: process.env.NETLIFY,
    LIYU_ROOT: process.env.LIYU_ROOT,
    GUIDE_API_KEY: process.env.GUIDE_API_KEY,
  };
  t.after(() => {
    rmSync(isolated, { recursive: true, force: true });
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  process.env.NETLIFY = "true";
  process.env.LIYU_ROOT = isolated;
  delete process.env.GUIDE_API_KEY;

  const { default: handler } = await import(`${pathToFileURL(ENTRY).href}?test=${Date.now()}`);
  const post = (body) => handler(new Request("https://example.netlify.app/api/guide", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  }));

  const quiz = await post({ action: "quiz", kind: "imagery", count: 1, seed: "netlify-check" });
  assert.equal(quiz.status, 200);
  const quizData = await quiz.json();
  assert.equal(quizData.model, "rule");
  assert.equal(quizData.items.length, 1);
  assert.ok(quizData.items[0].options.length >= 2);

  const search = await post({ action: "search", message: "月" });
  assert.equal(search.status, 200);
  assert.ok((await search.json()).sources.length >= 1);

  const wrongMethod = await handler(new Request("https://example.netlify.app/api/guide"));
  assert.equal(wrongMethod.status, 405);
  assert.equal(wrongMethod.headers.get("content-type"), "application/json; charset=utf-8");

  const badJson = await post("{");
  assert.equal(badJson.status, 400);
  assert.match((await badJson.json()).error, /JSON/);
});

test("Netlify 函数：Node 运行时读取 process.env 中的模型配置", () => {
  const isolated = mkdtempSync(join(tmpdir(), "liyu-netlify-env-"));
  try {
    const entryUrl = pathToFileURL(ENTRY).href;
    const code = `
      const nativeFetch = globalThis.fetch;
      const { default: handler } = await import(${JSON.stringify(`${entryUrl}?env=${Date.now()}`)});
      globalThis.fetch = async (input, init) => {
        const url = typeof input === "string" ? input : input.url;
        if (url === "https://mock.invalid/v1/chat/completions") {
          return new Response(JSON.stringify({
            choices: [{ message: { role: "assistant", content: "深院把梧桐和清秋都关在里面，我用「锁」字，是觉得人也一同被留住了。" } }]
          }), { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return nativeFetch(input, init);
      };
      const response = await handler(new Request("https://example.netlify.app/api/guide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ask",
          message: "《相见欢》为什么用「锁」字？",
          poemSlug: "xiang-jian-huan-wu-yan-du-shang",
          page: "词学书斋"
        })
      }));
      console.log(JSON.stringify({ status: response.status, body: await response.json() }));
    `;
    const result = spawnSync(process.execPath, ["--input-type=module", "-e", code], {
      cwd: ROOT,
      encoding: "utf8",
      env: {
        ...process.env,
        NETLIFY: "true",
        LIYU_ROOT: isolated,
        GUIDE_API_KEY: "test-only-key",
        GUIDE_API_BASE: "https://mock.invalid/v1",
        GUIDE_MODEL: "mock-cloud",
      },
      timeout: 20_000,
    });
    assert.equal(result.status, 0, result.stderr);
    const output = JSON.parse(result.stdout.trim().split(/\r?\n/).at(-1));
    assert.equal(output.status, 200);
    assert.equal(output.body.model, "mock-cloud");
    assert.match(output.body.answer, /锁/);
  } finally {
    rmSync(isolated, { recursive: true, force: true });
  }
});
