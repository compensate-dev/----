// 词间春水 · 课堂学案与随堂三问（原生 JS，无依赖）
// 职责：按当前阅读的词作生成学案与小测；请求统一 POST 到 /api/guide，
// 前端不接触任何密钥。只在 pages/ci.html 生效；class / student 模式由 js/mode.js 负责。
(() => {
  const panel = document.querySelector(".classroom-panel");
  if (!panel) return;

  const ENDPOINT = window.LIYU_AI_ENDPOINT || "/api/guide";
  const articles = Array.from(document.querySelectorAll(".work-entry[data-slug]"));
  const params = new URLSearchParams(location.search);
  // 班级参数：?seed= 让全班拿到同一组题；缺省则本页随机
  const seed = params.get("seed") || Math.random().toString(36).slice(2, 10);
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

  const el = (tag, className, text) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  };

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

  const titleOf = (article) => {
    const h3 = article && article.querySelector(".work-main h3");
    if (!h3) return "";
    const first = h3.firstChild;
    return ((first && first.textContent) || h3.textContent || "").trim();
  };

  const showError = (container, text) => {
    container.innerHTML = "";
    const note = el("p", "classroom-error", text);
    note.setAttribute("role", "alert");
    container.append(note);
  };

  // ---------- 当前词作：滚动时取离视口中线最近的一阕 ----------
  const currentLabel = panel.querySelector(".classroom-current");
  let current = articles[0] || null;

  const setCurrent = (article) => {
    if (!article || article === current) return;
    current = article;
    if (currentLabel) currentLabel.textContent = `当前词作：《${titleOf(article)}》`;
  };

  if (current && currentLabel) {
    currentLabel.textContent = `当前词作：《${titleOf(current)}》`;
  }

  if (articles.length) {
    let ticking = false;
    const updateCurrent = () => {
      ticking = false;
      const middle = window.innerHeight / 2;
      let best = current;
      let bestDistance = Infinity;
      articles.forEach((article) => {
        const rect = article.getBoundingClientRect();
        const distance = Math.abs((rect.top + rect.bottom) / 2 - middle);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = article;
        }
      });
      setCurrent(best);
    };
    window.addEventListener("scroll", () => {
      if (ticking) return;
      ticking = true;
      window.requestAnimationFrame(updateCurrent);
    }, { passive: true });
    updateCurrent();
  }

  // ---------- 学案渲染 ----------
  const GRADE_LABEL = { junior: "初中", senior: "高中" };

  const renderRhythmLine = (line) => {
    const item = el("li");
    const text = (line && line.text) || "";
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

  const renderLesson = (lesson, container, printButton) => {
    container.innerHTML = "";
    const sheet = el("article", "lesson-sheet");
    const poem = lesson.poem || {};
    const inStudentMode = document.body.classList.contains("student-mode");

    const head = el("header", "lesson-head");
    head.append(el("p", "lesson-kicker", "LESSON · 备课笺"));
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
        if (section.prompt) {
          box.append(el("p", section.kind === "task" ? "lesson-task" : "lesson-prompt", section.prompt));
        }
        // 参考答案默认收起，并标「教师可见」；student 模式不写入 DOM
        if (section.kind !== "task" && section.answer && !inStudentMode) {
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

    if (lesson.teacherNote && !inStudentMode) {
      const foot = el("footer", "lesson-note");
      foot.append(el("b", "", "教师说明"), el("span", "", lesson.teacherNote));
      sheet.append(foot);
    }

    container.append(sheet);
    if (printButton) printButton.disabled = false;
  };

  // ---------- 随堂三问 ----------
  const QUIZ_LABEL = { date: "写作时间", imagery: "意象", craft: "手法" };

  const renderQuizItem = (item, index, kind) => {
    const card = el("article", "quiz-item");
    card.append(el("p", "quiz-kicker", `第 ${index + 1} 问 · ${QUIZ_LABEL[kind] || "理解"}`));
    card.append(el("h4", "quiz-stem", item.stem || ""));

    const options = el("div", "quiz-options");
    const explain = el("p", "quiz-explain");
    explain.hidden = true;
    explain.setAttribute("role", "status");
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
          if (other.dataset.id === item.answerId) other.classList.add("is-correct");
          if (other === button && other.dataset.id !== item.answerId) other.classList.add("is-wrong");
          other.setAttribute("aria-pressed", String(other === button));
        });
        explain.textContent = item.explain || "这一问没有附解析。";
        explain.hidden = false;
      });
      options.append(button);
    });

    card.append(options, explain);
    const cites = renderCitations(item.citations);
    if (cites) card.append(cites);
    return card;
  };

  const renderQuiz = (items, article, kind, container) => {
    container.innerHTML = "";
    const block = el("div", "quiz-block");
    const head = el("div", "quiz-head");
    head.append(el("h3", "", `随堂三问 · 《${titleOf(article)}》`));
    head.append(el("p", "quiz-sub", "只作即时判断，不计分、不排名。"));
    block.append(head);
    items.forEach((item, index) => block.append(renderQuizItem(item, index, kind)));
    container.append(block);
  };

  // ---------- 控件绑定 ----------
  const gradeSelect = panel.querySelector(".lesson-grade");
  const focusInputs = Array.from(panel.querySelectorAll(".classroom-focus input"));
  const generateButton = panel.querySelector(".lesson-generate");
  const printButton = panel.querySelector(".lesson-print");
  const lessonOutput = panel.querySelector(".lesson-output");
  const quizKind = panel.querySelector(".quiz-kind");
  const quizStart = panel.querySelector(".quiz-start");
  const quizOutput = panel.querySelector(".quiz-output");

  if (generateButton && lessonOutput) {
    generateButton.addEventListener("click", async () => {
      const article = current || articles[0];
      if (!article) {
        showError(lessonOutput, "请先选择一首词。");
        return;
      }
      generateButton.disabled = true;
      if (printButton) printButton.disabled = true;
      lessonOutput.innerHTML = "";
      const loading = el("p", "classroom-loading", "正在整理学案……");
      loading.setAttribute("role", "status");
      lessonOutput.append(loading);
      try {
        const focus = focusInputs.filter((input) => input.checked).map((input) => input.value);
        const data = await post({
          action: "lesson",
          poemSlug: article.dataset.slug,
          grade: gradeSelect && gradeSelect.value === "senior" ? "senior" : "junior",
          focus,
        });
        if (!data.lesson) throw new Error("学案为空");
        renderLesson(data.lesson, lessonOutput, printButton);
      } catch (error) {
        if (printButton) printButton.disabled = true;
        showError(lessonOutput, "学案暂时没备好，请稍后再试。");
      } finally {
        generateButton.disabled = false;
      }
    });
  }

  if (printButton) {
    printButton.addEventListener("click", () => {
      if (!printButton.disabled) window.print();
    });
  }

  if (quizStart && quizOutput) {
    quizStart.addEventListener("click", async () => {
      const article = current || articles[0];
      if (!article) {
        showError(quizOutput, "请先选择一首词。");
        return;
      }
      const kind = quizKind && QUIZ_LABEL[quizKind.value] ? quizKind.value : "date";
      quizStart.disabled = true;
      quizOutput.innerHTML = "";
      const loading = el("p", "classroom-loading", "正在备好三问……");
      loading.setAttribute("role", "status");
      quizOutput.append(loading);
      try {
        const data = await post({
          action: "quiz",
          poemSlug: article.dataset.slug,
          kind,
          count: 3,
          seed,
        });
        const items = Array.isArray(data.items) ? data.items : [];
        if (!items.length) throw new Error("没有题目");
        renderQuiz(items, article, kind, quizOutput);
      } catch (error) {
        showError(quizOutput, "三问暂时没备好，请稍后再试。");
      } finally {
        quizStart.disabled = false;
      }
    });
  }
})();