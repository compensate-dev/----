// 本地模型（Ollama / OpenAI 兼容）适配测试：用本机模拟端点验证协议与降级，不联网。
// 运行：node --test tests/local-model.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

const json = (res, status, data) => {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(data));
};
const completion = (content) => ({
  id: "chatcmpl-local", object: "chat.completion",
  choices: [{ index: 0, message: { role: "assistant", content }, finish_reason: "stop" }],
  usage: { prompt_tokens: 8, completion_tokens: 8, total_tokens: 16 },
});
const toolCompletion = (name, args) => ({
  id: "chatcmpl-local", object: "chat.completion",
  choices: [{
    index: 0,
    message: {
      role: "assistant", content: "",
      tool_calls: [{ id: "call_local_1", type: "function", function: { name, arguments: JSON.stringify(args) } }],
    },
    finish_reason: "tool_calls",
  }],
  usage: { prompt_tokens: 12, completion_tokens: 6, total_tokens: 18 },
});

const freePort = () => new Promise((resolvePort, reject) => {
  const probe = createServer();
  probe.once("error", reject);
  probe.listen(0, "127.0.0.1", () => {
    const { port } = probe.address();
    probe.close(() => resolvePort(port));
  });
});

const waitForServer = async (url, timeoutMs = 15_000) => {
  const started = Date.now();
  while (Date.now() - started < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* 还在启动 */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  throw new Error("本地服务未能按时启动");
};

test("本地模型模式：无需云端向量、支持工具调用与降级、评分可回传", async () => {
  const calls = [];
  const mock = createServer(async (req, res) => {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    let body = {};
    try { body = JSON.parse(raw || "{}"); } catch { body = {}; }
    if (req.method === "POST" && req.url === "/v1/chat/completions") {
      calls.push({ type: "chat", auth: req.headers.authorization, body });
      const messages = Array.isArray(body.messages) ? body.messages : [];
      const users = messages.filter((m) => m.role === "user").map((m) => String(m.content || ""));
      const userText = users.at(-1) || "";
      const systemText = messages.filter((m) => m.role === "system").map((m) => String(m.content || "")).join("\n");
      if (systemText.includes("三个维度顺序")) {
        return json(res, 200, completion(JSON.stringify({
          scores: [71, 68, 74],
          comment: "我读来，春水一组意象清楚，末句尚可再收束。",
          next: "把末句改短两字，再读一遍听收束。",
        })));
      }
      if (messages.some((m) => m.role === "tool")) {
        return json(res, 200, completion("查到了几阕写春水的词。"));
      }
      if (Array.isArray(body.tools) && body.tools.length) {
        if (userText.includes("降级")) return json(res, 400, { error: "model does not support tools" });
        return json(res, 200, toolCompletion("search_poems", { keyword: "春水" }));
      }
      return json(res, 200, completion("本地模型直接作答。"));
    }
    if (req.method === "POST" && req.url === "/v1/embeddings") {
      calls.push({ type: "embedding", auth: req.headers.authorization });
      return json(res, 500, { error: "本地模式不应请求云端向量" });
    }
    res.writeHead(404);
    res.end();
  });
  const mockPort = await new Promise((resolvePort, reject) => {
    mock.once("error", reject);
    mock.listen(0, "127.0.0.1", () => resolvePort(mock.address().port));
  });
  const appPort = await freePort();
  const child = spawn(process.execPath, ["server/index.mjs"], {
    cwd: ROOT,
    env: {
      ...process.env,
      PORT: String(appPort),
      LIYU_ROOT: ROOT,
      LIYU_LOCAL_MODEL: "mock-local",
      LIYU_LOCAL_BASE: `http://127.0.0.1:${mockPort}`,
    },
    stdio: ["ignore", "pipe", "pipe"],
  });
  let logs = "";
  child.stdout.on("data", (chunk) => { logs += chunk; });
  child.stderr.on("data", (chunk) => { logs += chunk; });
  const endpoint = `http://127.0.0.1:${appPort}/api/guide`;
  const post = async (payload) => {
    const res = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(30_000),
    });
    return { status: res.status, json: await res.json() };
  };
  try {
    await waitForServer(`http://127.0.0.1:${appPort}/index.html`);
    assert.match(logs, /本地模型模式/, logs || "未输出本地模型启动提示");

    // 1) 关键词检索可用，且不会调用云端 embedding
    const searched = await post({ action: "search", message: "春水" });
    assert.equal(searched.status, 200, JSON.stringify(searched.json));
    assert.ok(searched.json.sources?.length >= 1, "本地模式应退回关键词检索");
    assert.equal(calls.filter((c) => c.type === "embedding").length, 0, "本地模式默认不得请求远程向量");

    // 2) 工具调用闭环：模型调 search_poems → 工具回灌 → 回答带来源
    const toolAnswer = await post({ action: "ask", message: "找找写春水的词", page: "life", force: true });
    assert.equal(toolAnswer.status, 200, JSON.stringify(toolAnswer.json));
    assert.equal(toolAnswer.json.model, "mock-local");
    assert.ok(toolAnswer.json.tools?.includes("search_poems"), JSON.stringify(toolAnswer.json.tools));
    assert.match(toolAnswer.json.answer, /春水/);
    assert.ok(toolAnswer.json.sources?.some((item) => item.content.includes("春水")));

    // 3) 本地小模型不支持 function calling 时，自动降级为无工具单轮作答
    const fallback = await post({ action: "ask", message: "本地工具降级测试", page: "life", force: true });
    assert.equal(fallback.status, 200, JSON.stringify(fallback.json));
    assert.equal(fallback.json.model, "mock-local");
    assert.match(fallback.json.answer, /本地模型直接作答/);
    assert.equal((fallback.json.tools || []).length, 0);
    const fallbackChats = calls.filter((c) => c.type === "chat" && c.auth === "Bearer ollama");
    assert.ok(fallbackChats.some((c) => Array.isArray(c.body.tools) && c.body.tools.length), "应先用工具模式请求");
    assert.ok(fallbackChats.some((c) => !c.body.tools?.length), "工具报错后应降级为无工具请求");

    // 4) 书斋写作评分走本地模型
    const studio = await post({
      action: "studio", kind: "write", page: "learn", patternId: "yu", scope: "last",
      message: "请评阅我的下片习作。",
      draft: "晚风吹过小楼西，独自凭栏立。一江春水向东流？恰似离愁无尽头。",
    });
    assert.equal(studio.status, 200, JSON.stringify(studio.json));
    assert.deepEqual(studio.json.scores, [71, 68, 74]);
    assert.equal(studio.json.model, "mock-local");

    // 所有对话请求都带本地占位密钥与本地模型名
    for (const call of calls.filter((c) => c.type === "chat")) {
      assert.equal(call.auth, "Bearer ollama");
      assert.equal(call.body.model, "mock-local");
    }
    assert.equal(calls.filter((c) => c.type === "embedding").length, 0);
  } finally {
    child.kill();
    await new Promise((r) => mock.close(r));
  }
});
