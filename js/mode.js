// 一梦江愁 · 课堂 / 学生模式（全站，原生 JS，无依赖）
// 职责：读取 URL ?mode=class / ?mode=student，写入 localStorage.liyu-mode，
// 并给 <body> 挂 class-mode / student-mode，供 style.css 调整阅读版式。
// 无参数时沿用上次选择；?mode=normal 或 ?mode=default 可清除选择。
(() => {
  const KEY = "liyu-mode";
  const VALID = ["class", "student"];

  let queryMode = "";
  try {
    queryMode = new URLSearchParams(location.search).get("mode") || "";
  } catch (error) {
    queryMode = "";
  }

  let mode = "";
  try {
    if (VALID.includes(queryMode)) {
      mode = queryMode;
      localStorage.setItem(KEY, queryMode);
    } else if (queryMode === "normal" || queryMode === "default") {
      localStorage.removeItem(KEY);
    } else {
      mode = localStorage.getItem(KEY) || "";
    }
  } catch (error) {
    // 隐私模式禁写存储时，仅让 URL 参数在本次生效
    mode = VALID.includes(queryMode) ? queryMode : "";
  }

  if (!VALID.includes(mode)) mode = "";

  document.body.classList.toggle("class-mode", mode === "class");
  document.body.classList.toggle("student-mode", mode === "student");
  document.body.dataset.mode = mode || "normal";
  // 供同页其它前端模块读取（不暴露任何用户信息）
  window.LIYU_MODE = mode || "normal";
})();