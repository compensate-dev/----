// 词间春水 · 课堂育人线（原生 JS，无依赖）
// 职责：按当前词作生成学案、随堂三问、打印学案。
// 请求统一 POST 到 /api/guide（后端已实现 lesson / quiz），前端不接触任何密钥。
// 本脚本只在 pages/ci.html 生效；模式（class / student）由 js/mode.js 负责。
(() => {
  const ENDPOINT = window.LIYU_AI_ENDPOINT || "/api/guide";
  const params = new URLSearchParams(location.search);

  const lessonOutput = document.querySelector(".lesson-output");
  const quizOutput = document.querySelector(".quiz-output");
  const gradeSelect = document.querySelector(".lesson-grade");
  const focusInputs = Array.from(document.querySelectorAll(".classroom-focus input[type=checkbox]"));
  const generateBtn = document.querySelector(".lesson-generate");
  const printBtn = document.querySelector(".lesson-print");
  const quizKind = document.querySelector(".quiz-kind");
  const quizBtn = document.querySelector(".quiz-start");
  const currentLabel = document.querySelector(".classroom-current");

  // 缺任一必需节点说明当前页不是词作页，直接退出
  if (!lessonOutput || !quizOutput || !gradeSelect || !generateBtn || !printBtn || !quizKind || !quizBtn) return;

  // 同一标签页复用 AI 梦客的会话标识，便于日志串联（匿名，不含个人信息）
  const sessionId = (() => {
    try {
      const saved = sessionStorage.getItem("liyu-ai-session");
      if (saved) return saved;
      const id = `s-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem("liyu-ai-session", id);
      return id;
    } catch (error) {
      return `s-${Date.now().toString(36)}`;
    }
  })();

  // 班级参数：?seed= 可让全班拿到同一组题；缺省则本页随机
  const seed = params.get("seed") || Math.random().toString(36).slice(2, 10);

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

  // ---------- 当前词作：取 data-slug / URL 参数 / 锚点 ----------
  const articles = Array.from(document.querySelectorAll(".work-entry[data-slug]"));
  const titleOf = (article) => {
    const h3 = article.querySelector("h3");
    if (!h3) return "";
    const first = h3.firstChild;
    return ((first && first.textContent) || h3.textContent || "").trim();
  };

  const fromParam = params.get("poem") || "";
  let current = articles.find((article) => article.dataset.slug === fromParam) || null;

  const setCurrent = (article) => {
    if (!article || article === current) return;
    current = article;
    if (currentLabel) currentLabel.textContent = `当前词作：《${titleOf(article)}》`;
  };

  if (current) {
    if (currentLabel) currentLabel.textContent = `当前词作：《${titleOf(current)}》`;
  } else if (articles.length) {
    const hash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    const byHash = hash ? articles.find((article) => article.id === hash) : null;
    setCurrent(byHash || articles[0]);
  } else if (currentLabel) {
    currentLabel.hidden = true;
  }

  // 滚动时取离阅读位置最近的一阕，作为「当前词作」
  // ?poem= 已指定词作时不再跟随滚动改判
  if (!fromParam && articles.length > 1) {
    let ticking = false;
    const updateByScroll = () => {
      ticking = false;
      const mid = window.innerHeight * 0.45;
      let best = null;
      let bestDist = Infinity;
      articles.forEach((article) => {
        const rect = article.getBoundingClientRect();
        const dist = Math.abs(rect.top + rect.height / 2 - mid);
        if (dist < bestDist) {
          bestDist = dist;
          best = article;
        }
      });
      if (best) setCurrent(best);
    };
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(updateByScroll);
    }, { passive: true });
    window.addEventListener("hashchange", () => {
      const hash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
      const target = articles.find((article) => article.id === hash);
      if (target) setCurrent(target);
    });
  }

  const currentSlug = () => {
    if (fromParam && articles.some((article) => article.dataset.slug === fromParam)) return fromParam;
    if (current) return current.dataset.slug || "";
    const hash = decodeURIComponent((location.hash || "").replace(/^#/, ""));
    const target = articles.find((article) => article.id === hash);
    return (target && target.dataset.slug) || document.body.dataset.poemSlug || "";
  };

  // ---------- 请求封装 ----------
  const post = async (payload) => {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...payload, page: "词间春水", sessionId }),
    });
    let data = {};
    try {
      data = await response.json();
    } catch (error) {
      data = {};
    }
    if (!response.ok) throw new Error(data.error || "请求失败");
    return data;
  };

  // 统一失败文案：不弹 alert，只在各自容器里说明
  const showError = (container) => {
    container.innerHTML = "";
    const note = el("p", "classroom-error", "服务未就绪，请稍后再试");
    note.setAttribute("role", "alert");
    container.append(note);
  };

  // ---------- 学案渲染 ----------
  const GRADE_LABEL = { junior: "初中", senior: "高中" };

  const renderRhythmLine = (line) => {
    const item = el("li");
    const text = (line && line.text) || "";
    // 行末韵字：最后一个汉字（其后可能跟着句读标点）
    const match = text.match(/^(.*?)([\u3400-\u9fff])([。！？；：，、]*)$/);
    if (line && line.rhyme && match) {
      item.append(document.createTextNode(match[1]));
      item.append(el("mark", "lesson-rhyme", match[2]));
      item.append(document.createTextNode(match[3]));
    } else {
      item.append(document.createTextNode(text));
    }
    if (line && line.pause) {
      const pause = el("span", "lesson-pause", "／");
      pause.setAttribute("aria-label", "停顿");
      item.append(pause);
    }
    return item;
  };

  const renderCitations = (citations) => {
    const list = (Array.isArray(citations) ? citations : []).filter((item) => item && item.book);
    if (!list.length) return null;
    const box = el("div", "lesson-citations");
    box.append(el("h5", "", "可核对出处"));
    const ul = el("ul");
    list.forEach((item) => {
      const li = el("li");
      const label = `《${item.book}${item.juan ? `·${item.juan}` : ""}》`;
      if (item.url) {
        const link = el("a", "", label);
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener";
        if (item.quote) link.title = item.quote;
        li.append(link);
      } else {
        li.textContent = label;
      }
      if (item.quote) li.append(el("span", "lesson-cite-quote", `　${item.quote}`));
      ul.append(li);
    });
    box.append(ul);
    return box;
  };

  const renderLesson = (lesson) => {
    lessonOutput.innerHTML = "";
    const sheet = el("article", "lesson-sheet");
    sheet.id = "lessonSheet";
    const poem = lesson.poem || {};
    // 学生模式下不把参考答案写进 DOM，避免"藏起来但已下发"
    const studentMode = document.body.classList.contains("student-mode");

    const head = el("header", "lesson-head");
    head.append(el("p", "lesson-kicker", "LESSON · 课堂学案"));
    head.append(el("h3", "lesson-title", `《${poem.title || "词作"}》· 学案`));
    const metaBits = [
      GRADE_LABEL[lesson.grade] || "",
      poem.tune ? `词牌 ${poem.tune}` : "",
      poem.year ? `${poem.year} 年` : "",
    ].filter(Boolean);
    if (metaBits.length) head.append(el("p", "lesson-meta", metaBits.join(" · ")));
    if (Array.isArray(lesson.objectives) && lesson.objectives.length) {
      const objectives = el("ul", "lesson-objectives");
      lesson.objectives.forEach((text) => objectives.append(el("li", "", text)));
      head.append(objectives);
    }
    sheet.append(head);

    (Array.isArray(lesson.sections) ? lesson.sections : []).forEach((section) => {
      const box = el("section", "lesson-section");
      if (section.id) box.dataset.section = section.id;
      if (section.kind) box.dataset.kind = section.kind;
      box.append(el("h4", "", section.title || ""));

      if (section.kind === "rhythm") {
        if (section.prompt) box.append(el("p", "lesson-prompt", section.prompt));
        const lines = el("ol", "lesson-rhythm");
        (Array.isArray(section.lines) ? section.lines : []).forEach((line) => lines.append(renderRhythmLine(line)));
        box.append(lines);
      } else if (section.kind === "table") {
        if (section.prompt) box.append(el("p", "lesson-prompt", section.prompt));
        const table = el("table", "lesson-table");
        table.append(el("caption", "visually-hidden", section.title || "意象表"));
        const thead = el("thead");
        const headRow = el("tr");
        ["意象", "原句", "说明"].forEach((text) => {
          const th = el("th", "", text);
          th.scope = "col";
          headRow.append(th);
        });
        thead.append(headRow);
        table.append(thead);
        const tbody = el("tbody");
        (Array.isArray(section.rows) ? section.rows : []).forEach((row) => {
          const tr = el("tr");
          tr.append(el("td", "", row.word || ""), el("td", "", row.line || ""), el("td", "", row.note || ""));
          tbody.append(tr);
        });
        table.append(tbody);
        box.append(table);
      } else {
        // question / analysis / context / task
        if (section.prompt) {
          box.append(el("p", section.kind === "task" ? "lesson-task" : "lesson-prompt", section.prompt));
        }
        // 参考答案默认收起，并标「教师可见」；task 只显示 prompt
        if (section.kind !== "task" && section.answer && !studentMode) {
          const details = el("details", "lesson-answer answer-reveal");
          const summary = el("summary");
          summary.append(el("span", "", "参考答案"), el("em", "", "教师可见"));
          details.append(summary, el("div", "lesson-answer-body", section.answer));
          box.append(details);
        }
      }

      const cites = renderCitations(section.citations);
      if (cites) box.append(cites);
      sheet.append(box);
    });

    if (lesson.teacherNote && !studentMode) {
      const foot = el("footer", "lesson-note");
      foot.append(el("b", "", "教师说明"), el("span", "", lesson.teacherNote));
      sheet.append(foot);
    }

    lessonOutput.append(sheet);
    printBtn.disabled = false;
  };

  const collectFocus = () => focusInputs.filter((input) => input.checked).map((input) => input.value);

  const generateLesson = async () => {
    const poemSlug = currentSlug();
    if (!poemSlug) {
      showError(lessonOutput);
      return;
    }
    generateBtn.disabled = true;
    lessonOutput.innerHTML = "";
    const loading = el("p", "classroom-loading", "正在整理学案……");
    loading.setAttribute("role", "status");
    lessonOutput.append(loading);
    try {
      const payload = {
        action: "lesson",
        poemSlug,
        grade: gradeSelect.value === "senior" ? "senior" : "junior",
      };
      const focus = collectFocus();
      if (focus.length) payload.focus = focus;
      const data = await post(payload);
      if (!data.lesson) throw new Error("学案为空");
      renderLesson(data.lesson);
    } catch (error) {
      printBtn.disabled = true;
      showError(lessonOutput);
    } finally {
      generateBtn.disabled = false;
    }
  };

  generateBtn.addEventListener("click", generateLesson);

  printBtn.addEventListener("click", () => {
    if (printBtn.disabled) return;
    window.print();
  });

  // ---------- 随堂三问 ----------
  const QUIZ_LABEL = { date: "写作时间", imagery: "意象", craft: "手法" };

  const renderQuiz = (items) => {
    quizOutput.innerHTML = "";
    const wrap = el("section", "quiz-block");
    const head = el("header", "quiz-head");
    head.append(el("p", "lesson-kicker", "QUIZ · 随堂三问"));
    head.append(el("h3", "quiz-title", "读到这里，想一想"));
    head.append(el("p", "quiz-sub", "作答后立即显示判断与解析；不计分，不排名。"));
    wrap.append(head);

    items.forEach((item, index) => {
      const card = el("article", "quiz-item");
      card.append(el("p", "quiz-kicker", `第 ${index + 1} 问 · ${QUIZ_LABEL[item.kind] || "理解"}`));
      const stem = el("h4", "quiz-stem", item.stem || "");
      stem.id = `quiz-stem-${index}`;
      card.append(stem);

      const options = el("div", "quiz-options");
      options.setAttribute("role", "group");
      options.setAttribute("aria-labelledby", stem.id);
      const explain = el("p", "quiz-explain");
      explain.setAttribute("role", "status");
      explain.hidden = true;
      let answered = false;

      (Array.isArray(item.options) ? item.options : []).forEach((option) => {
        const id = String(option.id || "");
        const button = el("button", "quiz-option", `${id ? `${id.toUpperCase()}. ` : ""}${option.text || ""}`);
        button.type = "button";
        button.dataset.id = id;
        button.addEventListener("click", () => {
          if (answered) return;
          answered = true;
          Array.from(options.querySelectorAll(".quiz-option")).forEach((other) => {
            other.disabled = true;
            const isAnswer = other.dataset.id === item.answerId;
            if (isAnswer) other.classList.add("is-correct");
            if (other === button && !isAnswer) other.classList.add("is-wrong");
            other.setAttribute("aria-pressed", String(other === button));
          });
          explain.textContent = item.explain || "这一问没有附解析。";
          explain.hidden = false;
        });
        options.append(button);
      });

      card.append(options, explain);
      wrap.append(card);
    });

    quizOutput.append(wrap);
  };

  const startQuiz = async () => {
    quizBtn.disabled = true;
    quizOutput.innerHTML = "";
    const loading = el("p", "classroom-loading", "正在拟题……");
    loading.setAttribute("role", "status");
    quizOutput.append(loading);
    try {
      const data = await post({ action: "quiz", kind: quizKind.value, count: 3, seed });
      const items = Array.isArray(data.items) ? data.items : [];
      if (!items.length) throw new Error("没有题目");
      renderQuiz(items);
    } catch (error) {
      showError(quizOutput);
    } finally {
      quizBtn.disabled = false;
    }
  };

  quizBtn.addEventListener("click", startQuiz);
})();