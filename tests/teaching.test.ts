// 课堂育人线 · 纯逻辑单元测试
// 运行：node --test tests/teaching.test.ts

import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import {
  buildLesson,
  buildQuiz,
  buildRhythmLines,
  capCritiqueByLength,
  checkCitations,
  fallbackCritique,
  gradeQuiz,
  loadPoemMeta,
  parseCritique,
  phaseLabel,
  splitPoemLines,
  tutorFallback,
  tutorFocus,
} from "../supabase/functions/guide/teaching.ts";

const data = JSON.parse(readFileSync(new URL("../data/liyu-data.json", import.meta.url), "utf8"));
const poems = data.poems;
const metas = loadPoemMeta(process.cwd());
const metapoemFile = JSON.parse(
  readFileSync(new URL("../data/teaching/poem-meta.json", import.meta.url), "utf8"),
);

describe("标注数据", () => {
  test("每首词都有韵脚、手法、意象标注", () => {
    for (const poem of poems) {
      const meta = metapoemFile[poem.slug];
      assert.ok(meta, `${poem.slug} 缺标注`);
      assert.ok(meta.rhymeChars?.length, `${poem.slug} 缺韵脚`);
      assert.ok(meta.craft?.length, `${poem.slug} 缺手法`);
      assert.ok(meta.images?.length, `${poem.slug} 缺意象`);
      for (const craft of meta.craft) {
        assert.ok(poem.content.includes(craft.line.replace(/[。！？]$/, "")), `${poem.slug} 手法例句不在原文`);
      }
      for (const image of meta.images) {
        assert.ok(poem.content.includes(image.line.replace(/[。！？]$/, "")), `${poem.slug} 意象例句不在原文`);
      }
    }
  });

  test("phase 文案可读", () => {
    assert.match(phaseLabel("early"), /盛时/);
    assert.match(phaseLabel("late"), /囚居/);
    assert.equal(phaseLabel("unknown"), "难以据词断定");
  });
});

describe("诵读与学案", () => {
  test("按句读切分且不丢句末标点", () => {
    const lines = splitPoemLines(poems[0].content);
    assert.ok(lines.length >= 6);
    assert.ok(lines[0].endsWith("？"));
  });

  test("韵脚标记命中", () => {
    const lines = buildRhythmLines(poems[0], metas[poems[0].slug]);
    assert.ok(lines.some((line) => line.rhyme));
    assert.ok(lines.every((line) => line.pause === /[。！？]$/.test(line.text)));
  });

  test("两学段都产出完整学案", () => {
    for (const poem of poems) {
      for (const grade of ["junior", "senior"] as const) {
        const lesson = buildLesson(poem, metas[poem.slug], grade);
        assert.equal(lesson.grade, grade);
        assert.equal(lesson.sections.length, 6);
        assert.equal(lesson.objectives.length, 4);
        for (const section of lesson.sections) {
          assert.ok(section.id && section.kind && section.title, `${poem.slug} 学案段落缺字段`);
          if (section.kind !== "rhythm" && section.kind !== "table" && section.kind !== "task") {
            assert.ok(section.prompt, `${poem.slug} ${section.id} 缺问题`);
          }
        }
      }
    }
  });

  test("可指定只要某几段", () => {
    const lesson = buildLesson(poems[0], metas[poems[0].slug], "junior", ["recite", "writing"]);
    assert.deepEqual(lesson.sections.map((s) => s.id), ["recite", "writing"]);
  });
});

describe("随堂小测", () => {
  test("同 seed 结果稳定", () => {
    const a = buildQuiz(poems, metas, "date", 3, "class-7");
    const b = buildQuiz(poems, metas, "date", 3, "class-7");
    assert.deepEqual(a, b);
  });

  test("四类题型都能出题，答案必在选项内", () => {
    for (const kind of ["date", "imagery", "craft", "quote"] as const) {
      const items = buildQuiz(poems, metas, kind, 3, "seed");
      assert.ok(items.length >= 2, `${kind} 出题不足`);
      for (const item of items) {
        assert.equal(item.kind, kind);
        assert.ok(item.options.length >= 3);
        assert.ok(item.options.some((option) => option.id === item.answerId));
        assert.ok(item.explain.length > 0);
        assert.equal(item.citations.length, 0);
      }
    }
  });

  test("辨原句题型：答案出自本阕，干扰句出自站内其他词作", () => {
    for (const item of buildQuiz(poems, metas, "quote", 5, "quote-check")) {
      const title = /^下列哪一句出自《([^》]+)》？$/u.exec(item.stem)?.[1];
      assert.ok(title, item.stem);
      const work = poems.find((poem) => poem.title === title);
      assert.ok(work, title);
      const answer = item.options.find((option) => option.id === item.answerId)?.text;
      assert.ok(work.content.includes(answer), answer);
      for (const option of item.options) {
        if (option.text === answer) continue;
        assert.ok(!work.content.includes(option.text), `干扰句不应出自本阕：${option.text}`);
        assert.ok(
          poems.some((poem) => poem.slug !== work.slug && poem.content.includes(option.text)),
          `干扰句应是站内原句：${option.text}`,
        );
      }
    }
  });

  test("判题与错因", () => {
    const [item] = buildQuiz(poems, metas, "date", 1, "grade");
    const wrong = item.options.find((option) => option.id !== item.answerId)!;
    assert.equal(gradeQuiz(item, item.answerId).correct, true);
    assert.equal(gradeQuiz(item, wrong.id).correct, false);
    assert.equal(gradeQuiz(item, wrong.id).explain, item.explain);
  });
});

describe("引用核对", () => {
  const lookup = (book: string, juan: string) =>
    book.includes("新五代史") && juan === "卷62"
      ? { text: "開寶八年冬，金陵陷，後主降。", url: "https://example.test/62" }
      : null;

  test("书卷可定位、无引文 → verified", () => {
    const { checks, summary } = checkCitations("李煜降宋（《新五代史·卷62》）。", lookup);
    assert.equal(checks[0].status, "verified");
    assert.equal(summary.verified, 1);
  });

  test("引文与原文相符 → verified", () => {
    const { checks } = checkCitations("《新五代史·卷62》记「金陵陷」。", lookup);
    assert.equal(checks[0].status, "verified");
  });

  test("引文与原文不符 → mismatch", () => {
    const { checks, summary } = checkCitations("《新五代史·卷62》记「小楼昨夜又东风」。", lookup);
    assert.equal(checks[0].status, "mismatch");
    assert.equal(summary.mismatch, 1);
  });

  test("书卷不在四库 → not_found", () => {
    const { checks } = checkCitations("此说见《南唐二主词》。", lookup);
    assert.equal(checks[0].status, "not_found");
  });

  test("有引文未标出处 → unreferenced", () => {
    const { checks, summary } = checkCitations("他写过「小楼昨夜又东风」这样的句子。", lookup);
    assert.equal(checks[0].status, "unreferenced");
    assert.equal(summary.unreferenced, 1);
  });

  test("空文本不报错", () => {
    const { checks, summary } = checkCitations("", lookup);
    assert.deepEqual(checks, []);
    assert.equal(summary.total, 0);
  });
});

describe("诗教三阶提示", () => {
  test("三阶焦点正确", () => {
    assert.equal(tutorFocus(1), "observation");
    assert.equal(tutorFocus(2), "craft");
    assert.equal(tutorFocus(3), "emotion");
  });

  test("本地兜底提示必带问句与上片原文", () => {
    for (const level of [1, 2, 3]) {
      const hint = tutorFallback(level, poems[0], metas[poems[0].slug]);
      assert.equal(hint.level, level);
      assert.match(hint.prompt, /[？?]$/);
      assert.ok(hint.lookAt.length > 0);
      assert.ok(hint.followUps.length > 0);
    }
  });
});

describe("梦客戏评", () => {
  test("解析模型固定格式", () => {
    const critique = parseCritique("总分：82\n意象：85\n语言：80\n情致：88\n声律：75\n评语：这一句有风声。\n建议：再收一收。");
    assert.ok(critique);
    assert.equal(critique!.total, 82);
    assert.equal(critique!.dimensions.length, 4);
    assert.equal(critique!.dimensions[0].score, 85);
    assert.equal(critique!.comment, "这一句有风声。");
    assert.equal(critique!.suggestion, "再收一收。");
    assert.match(critique!.disclaimer, /不作学业评价/);
  });

  test("缺总分视为无法解析", () => {
    assert.equal(parseCritique("意象很好，情致也真。"), null);
    assert.equal(parseCritique(""), null);
  });

  test("缺维度分时用总分兜底，且分数不越界", () => {
    const critique = parseCritique("总分：120\n评语：好。");
    assert.ok(critique);
    assert.equal(critique!.total, 100);
    assert.equal(critique!.dimensions.length, 4);
    assert.ok(critique!.dimensions.every((item) => item.score === 100));
  });

  test("本地兜底评分稳定且带免责声明", () => {
    const a = fallbackCritique("一江春水向东流，月落小楼。");
    const b = fallbackCritique("一江春水向东流，月落小楼。");
    assert.deepEqual(a, b);
    assert.ok(a.total >= 55 && a.total <= 92);
    assert.equal(a.dimensions.length, 4);
    assert.match(a.comment, /春水/);
    assert.match(a.disclaimer, /不作学业评价/);
  });

  test("无意象时也能给出温和评语", () => {
    const critique = fallbackCritique("今天心里有点空。");
    assert.ok(critique.comment.length > 0);
    assert.ok(critique.total >= 55);
  });

  test("两三字残句分数封顶 70", () => {
    const base = parseCritique("总分：88\n意象：90\n语言：86\n情致：88\n声律：85")!;
    const capped = capCritiqueByLength("春水", base);
    assert.equal(capped.total, 70);
    assert.ok(capped.dimensions.every((item) => item.score <= 70));
  });

  test("完整句不受残句封顶影响", () => {
    const base = parseCritique("总分：88\n意象：90\n语言：86\n情致：88\n声律：85")!;
    assert.equal(capCritiqueByLength("一江春水向东流", base).total, 88);
  });
});
