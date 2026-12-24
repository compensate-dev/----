// 依谱写作测试只用人工字位串，不向外部模型提交读者草稿，也不把测试串当作词作。
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkContinuation, continuationPrompt, DraftError, localWritingReview,
  patternSpecText, prepareContinuation, readWriting, revisionSession, writingFailure,
} from "../supabase/functions/guide/ci-writing.ts";

const start = (patternId: string, scope: string, draft: string) =>
  prepareContinuation(readWriting({ patternId, scope, draft }));

test("十四个站内词谱的片段可独立选取，单调不接受上下片", () => {
  const ids = ["xiang", "qing", "huan", "jiang", "yu", "lang", "chang", "pu", "po", "dao", "ruan", "yulou", "lin", "wu"];
  for (const id of ids) {
    const all = start(id, "all", "春");
    if (id === "jiang" || id === "dao") {
      assert.throws(() => start(id, "first", "春"), DraftError);
      assert.throws(() => start(id, "last", "春"), DraftError);
    } else {
      const upper = start(id, "first", "春"), lower = start(id, "last", "春");
      assert.deepEqual([...upper.spec.tones, ...lower.spec.tones], all.spec.tones);
      assert.equal(upper.spec.rhymes + lower.spec.rhymes, all.spec.rhymes);
    }
    for (const [i, choices] of all.slots.entries()) {
      assert.equal(Boolean(choices), all.spec.rhymes[i] !== "-", `${id} 的第 ${i + 1} 句`);
    }
  }
  assert.throws(() => start("yu", "outside", "春"), DraftError);
  assert.throws(() => start("unknown", "all", "春"), DraftError);
  assert.throws(() => prepareContinuation(readWriting({ draft: "山" })), DraftError);
  assert.ok(continuationPrompt(start("yu", "last", "春")).includes("《虞美人》下片"));
});

test("部分分句与生僻字按字位锁住，原标点、换行和已写的平仄冲突不被改动", () => {
  const plan = start("xiang", "first", "𠮷雨！\n雨");
  const lines = ["𠮷雨江雨春楼", "雨春秋", "江雨江春春雨雨春愁"];
  const result = checkContinuation(JSON.stringify({ lines }), plan, []);
  assert.equal(result.text, "𠮷雨江雨春楼！\n雨春秋。江雨江春春雨雨春愁。");
  assert.match(result.label, /拟作.*非李煜原词/);
  assert.ok(result.notes.some((note) => note.includes("已保留")));
  const joined = start("xiang", "first", "𠮷雨江雨春楼雨");
  assert.deepEqual(joined.prefixes, ["𠮷雨江雨春楼", "雨", ""]);
});

test("续写拒绝改字、错句长、错平仄、错韵脚、整句照搬和非结构化答复", () => {
  const plan = start("xiang", "first", "𠮷春，雨");
  const valid = ["𠮷春江雨春楼", "雨春秋", "江雨江春春雨雨春愁"];
  for (const [index, word, error] of [
    [0, "山春江雨春楼", /原有字/], [1, "雨秋", /应为3字/],
    [1, "雨雨秋", /宜平/], [1, "雨春风", /末字/],
    [2, "寂寞梧桐深院锁清秋", /照搬原词/],
  ] as const) {
    const lines = [...valid];
    lines[index] = word;
    assert.throws(() => checkContinuation(JSON.stringify({ lines }), plan, []), error);
  }
  assert.throws(() => checkContinuation("格式错误", plan, []), DraftError);
  assert.throws(() => checkContinuation(JSON.stringify(valid.slice(1)), plan, []), DraftError);
  assert.throws(() => checkContinuation(JSON.stringify(valid), plan, [valid.join("")]), /原词/);
});

test("满稿、超字、超句、错误韵脚和长相思叠韵冲突在提交模型前提示", () => {
  assert.throws(() => start("yu", "first", "春".repeat(28)), /已填满/);
  assert.throws(() => start("yu", "first", "春".repeat(8) + "，风"), /超过/);
  assert.throws(() => start("yu", "first", "春，风，山，水，花"), /断句/);
  assert.throws(() => start("xiang", "first", "春春春雨春楼，雨春风"), /韵脚/);
  assert.throws(() => start("chang", "first", "春江山，春江闲"), /同一个字/);
});

test("分句修稿只采纳通过校验的整句，已合格句不受下一轮修改影响", () => {
  const plan = start("yu", "last", "晚风吹过");
  const session = revisionSession(plan, []);
  assert.ok(plan.slots[0].includes("海") && plan.slots[1].includes("待"));
  assert.ok(plan.slots[3].includes("舟"));
  const lines = ["晚风吹过春江海", "江雨春春待", "江春江雨雨春秋", "江雨江春春雨东春秋"];
  assert.throws(() => session.accept(JSON.stringify({ lines })), /第4句第7字/);
  assert.ok(session.prompt().includes("〔待改4〕"));
  assert.ok(!session.prompt().includes("〔待改3〕"));
  const done = session.accept(JSON.stringify({ repairs: {
    1: ["晚风吹过春江改"],
    4: ["江雨江春春雨东春秋", "江雨江春春雨雨春风", "江雨江春春雨雨春舟"],
  } }));
  assert.equal(done.lines[0], "晚风吹过春江海，");
  assert.equal(done.lines[3], "江雨江春春雨雨春舟。");
});

test("跨轮留下已合谱的候选，不拆开两个错句拼字，叠韵须与上句一致", () => {
  const session = revisionSession(start("chang", "first", "春"), []);
  assert.throws(() => session.accept(JSON.stringify({ lines: [
    "春江山", "春江闲", "江雨春春江春寒", "春江春雨寒",
  ] })), /同用/);
  assert.throws(() => session.accept(JSON.stringify({ repairs: {
    2: ["雨江闲", "雨雨山"], 3: ["江雨春春江春寒", "江春春春江雨寒"],
  } })), /第3句/);
  const done = session.accept(JSON.stringify({ repairs: { 3: ["江雨春春江雨寒"] } }));
  assert.equal(done.lines[1], "雨雨山。");
  assert.equal(done.lines[2], "江雨春春江雨寒，");
});

test("无模型时只反馈可复核的校谱数据，故障提示不带上游原文", () => {
  const reason = writingFailure({ status: 402, message: "上游返回的内部信息" });
  assert.equal(reason, "AI 服务额度不足");
  assert.equal(writingFailure({ status: 401 }), "AI 服务授权失败");
  assert.match(writingFailure({ status: 429 }), /频繁/);
  assert.match(writingFailure({ name: "AbortError" }), /超时/);
  const result = localWritingReview(readWriting({ patternId: "yu", scope: "first", draft: "春雨江" }), reason);
  assert.equal(result.local, true);
  assert.equal(result.model, "rule");
  assert.deepEqual(result.scores, ["3/28", "0/4", "1 字"]);
  assert.deepEqual(localWritingReview(readWriting({ draft: "春雨，江南春。" }), reason).scores, ["5 字", "2 句", "3 字"]);
});

test("词谱问答底本按片取谱，稿内套句与范词连续六字同被拦下", () => {
  const spec = patternSpecText({ patternId: "yu", scope: "last" });
  assert.match(spec, /《虞美人》下片/);
  assert.match(spec, /7字 中平中仄平平仄/);
  assert.equal(patternSpecText({ patternId: "unknown", scope: "last" }), "");
  const plan = start("yu", "last", "晚");
  assert.throws(() => checkContinuation(JSON.stringify({ lines: [
    "晚风吹过春江海", "夜雨春春待", "一川烟雨带愁流", "恰似一川烟雨带愁流",
  ] }), plan, []), /重复套用/);
  assert.throws(() => checkContinuation(JSON.stringify({ lines: [
    "晚风吹过春江海", "夜雨春春待", "一江春水向东流", "恰似离人心上许多愁",
  ] }), plan, []), /照搬原词/);
});
