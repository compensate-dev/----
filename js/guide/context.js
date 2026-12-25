// 梦客只识别站内题签和展位，不从正文容器取词，避免把草稿、照片或墙上的留言带进对话。
(() => {
  const page = location.pathname.split('/').pop().replace(/\.html$/, '') || 'index';
  const pages = new URL('../../pages/', document.currentScript.src);
  const q = selector => document.querySelector(selector);
  const selected = (selector, state) => Array.from(document.querySelectorAll(selector)).findIndex(item => item.matches(state));
  const link = (label, path) => ({label, href: new URL(path, path.startsWith('#') ? location.href : pages).href});
  const study = (label, hash) => link(label, `${page === 'learn' ? '' : 'learn.html'}#${hash}`);
  const year = id => link(`${id.slice(0, 3)} 年纪事`, `life.html#y${id}`);
  const readPoem = title => link(`读《${title.split('·')[0]}》`, `learn.html?read=${encodeURIComponent(title)}#voice`);
  const scene = (key, label, prompts, links) => ({key: `${page}:${key}`, label, prompts, links});
  const cabinet = study('循谱填词', 'write');
  const shelf = study('吟诵书架', 'voice');
  const life = link('江山旧梦', 'life.html#timeline');
  const map = link('水墨行迹', 'map.html');
  const finale = link('赴春水长流', 'finale.html');
  const wall = link('去笺语墙', 'jianyu.html');
  const archive = link('器物图录', 'wenwu.html#cong-ci-dao-wu');

  // 只用已知的词牌与首句认卷。同名词牌有多篇，不能只凭「虞美人」推断是哪一首。
  const yu = '虞美人·春花秋月何时了';
  const xiang = '相见欢·无言独上西楼';
  const lang = '浪淘沙令·帘外雨潺潺';
  const qing = '清平乐·别来春半';
  const po = '破阵子·四十年来家国';
  const slugs = {
    [yu]: 'yu-mei-ren-chun-hua-qiu-yue', [xiang]: 'xiang-jian-huan-wu-yan-du-shang',
    [lang]: 'lang-tao-sha-lian-wai-yu-chan', [qing]: 'qing-ping-yue-bie-lai-chun-ban',
    [po]: 'po-zhen-zi-si-shi-nian', '阮郎归·东风吹水日衔山': 'ruan-lang-gui-dong-feng-chui-shui',
  };
  function work(context, title) {
    if (!title) return context;
    // 《阮郎归》书架以首句作检索键，词库则保留原题下注。
    context.title = title === '阮郎归·东风吹水日衔山' ? '阮郎归·呈郑王十二弟' : title;
    if (slugs[title]) context.slug = slugs[title];
    return context;
  }
  const onScreen = selector => {
    const rect = q(selector)?.getBoundingClientRect();
    return rect?.height > 0 && rect.top < innerHeight && rect.bottom > 0;
  };

  function portal() {
    const [title, question] = [
      [yu, '《虞美人》为什么用春水写愁？'],
      [xiang, '《相见欢》里「锁清秋」的「锁」好在哪？'],
      [lang, '《浪淘沙令》怎样从梦里写到梦外？'],
      [qing, '《清平乐》为什么把离恨比作春草？'],
    ][document.body.dataset.leaf] || [yu, '如何读懂《虞美人》的设问？'];
    return work(scene(title, `卷首 · ${title.split('·')[0]}`,
      [question, '初读李煜，先看哪三件生平大事？', '李煜早晚期的词风有何不同？'],
      [link('生平叙事', 'story.html'), readPoem(title)]), title);
  }

  function story() {
    // 折子幕和随后的正文属同一章，换幕时保留同一组问题。
    const chapter = Math.ceil(Number(document.body.dataset.act || 0) / 2);
    const chapters = [
      ['月下故园', ['南唐与李煜是什么关系？', '李煜词里为何常写故国与月亮？'], [life, map]],
      ['识其人', ['李煜为何即位？', '从金陵到汴京，李煜的身份怎样变化？'], [year('961'), year('976')]],
      ['读其词', ['《虞美人》和《相见欢》怎样写愁？', '《浪淘沙令》的雨声有何用意？'], [readPoem(yu), readPoem(xiang)]],
      ['拾其句', ['李煜常用哪些意象写离别？', '「剪不断，理还乱」为什么分成两个短句？'], [readPoem(xiang), cabinet]],
      ['听回响', ['如何区分李煜的词与史料？', '李煜词里的「梦」有哪些含义？'], [link('帘外余音', 'wanxiang.html'), shelf]],
      ['留一笔', ['如何用眼前景物写离情？', '李煜怎样用一句景语收尾？'], [cabinet, wall]],
    ];
    const [label, prompts, links] = chapters[chapter] || chapters[0];
    return scene(chapter, `南唐卷首 · ${label}`, prompts, links);
  }

  const years = {
    '937': ['金陵初生', '李煜出生时的金陵是什么样？', '重瞳的说法出自何处？', 'jinling'],
    '954': ['东宫琴瑟', '大周后娥皇精通哪些才艺？', '重订《霓裳羽衣》有何记载？', 'jinling', '一斛珠·晓妆初过'],
    '961': ['南唐即位', '李煜并非长子，为何继位？', '李璟为何迁都洪州？', 'hongzhou', '玉楼春·晚妆初了明肌雪'],
    '964': ['昭惠长恨', '李煜如何悼念大周后？', '「鳏夫煜」出自哪里？', 'jinling', qing],
    '971': ['江南去号', '李煜为何改称江南国主？', '李从善为何被留在汴京？', 'bianjing', '望江南·多少恨'],
    '974': ['采石浮桥', '采石浮桥怎样影响战局？', '樊若水测江有哪些史料？', 'caishi', po],
    '975': ['金陵城破', '金陵失守有哪些原因？', '《破阵子》中的「辞庙」是什么意思？', 'jiangzhou', po],
    '976': ['汴京囚居', '「违命侯」这个封号从何而来？', '李煜在汴京的生活有何记载？', 'bianjing', xiang],
    '978': ['七夕绝唱', '牵机药之说有哪些不同记载？', '《虞美人》的写作时间能确定吗？', 'bianjing', yu],
    '978b': ['北邙归处', '关于李煜下葬，史料怎样记载？', '徐铉的墓志记下了什么？', 'beimang', lang],
  };
  function timeline() {
    const id = q('.timeline-item.is-active')?.id.slice(1);
    if (!years[id] || (!q('.timeline-story-dialog[open]') && !onScreen('#timeline'))) {
      return scene('life', '江山旧梦', ['李煜一生有哪几个转折？', '金陵与汴京在词里有什么不同？'], [year('937'), map]);
    }
    const [name, first, second, spot, title] = years[id];
    return work(scene(id, `${id.slice(0, 3)} 年 · ${name}`, [first, second],
      [link('地图寻迹', `map.html#spot=${spot}`), title ? readPoem(title) : shelf]), title);
  }

  function journey() {
    const stations = {
      金陵: ['937', '金陵为什么是南唐都城？', po],
      钟山: ['954', '「钟隐」这个号与钟山有何关系？', '渔父·浪花有意千里雪'],
      洪州: ['961', '洪州与金陵为何同称都城？'],
      采石矶: ['974', '采石矶为何是江防要地？', '乌夜啼·昨夜风兼雨'],
      江舟: ['975', '李煜辞庙北上的经过有何记载？', lang],
      汴京: ['976', '李煜到汴京后如何被安置？', yu],
      北邙山: ['978b', '关于李煜安葬之地，史料怎样记载？', lang],
    };
    const spot = q('[data-spot-name]')?.textContent.trim();
    if (!Object.hasOwn(stations, spot)) return scene('overview', '水墨行迹',
      ['从金陵到汴京，沿途发生了什么？', '哪些地名出现在李煜的词里？'], [life, readPoem(po)]);
    const [id, question, title] = stations[spot];
    return work(scene(spot, `水墨行迹 · ${spot}`, [question, years[id][2]], [year(id), title ? readPoem(title) : shelf]), title);
  }

  function echo() {
    const portrait = q('.memory-story-dialog[open]') ? q('.memory-story-image:not([hidden])') : onScreen('.media-carousel');
    if (!portrait) return scene('views', '帘外余音', ['如何分清词中的自述与史书的记载？', '李煜怎样把离愁写成眼前的景物？'], [life, finale]);
    const index = q('.media-caption.is-active')?.dataset.slide || '0';
    const portraits = [
      ['旧绘', '史书里如何描述李煜的容貌？', '子夜歌·人生愁恨何能免'],
      ['梅影', '李煜笔下的宫廷生活有哪些细节？', '玉楼春·晚妆初了明肌雪'],
      ['雨中', '「梦里不知身是客」写的是怎样的处境？', lang],
      ['戏台', '关于李煜与大小周后，史料记载了什么？', lang],
      ['杯酒', '《乌夜啼》里「醉乡」是什么意思？', '乌夜啼·昨夜风兼雨'],
    ];
    const [label, question, title] = portraits[index] || portraits[0];
    return work(scene(index, `帘外余音 · ${label}`, [question, '读李煜生平，怎样辨别艺术想象？'], [readPoem(title), life]), title);
  }

  function objects() {
    const id = q('#bookmark [data-object]')?.dataset.object;
    const variants = {
      autumn: ['月钩梧桐签', '《相见欢》的钩月和梧桐如何化为书签？', xiang],
      seal: ['「煜」字小印', '「剪不断，理还乱」如何用动作写离愁？', xiang],
      tape: ['落花流水纹', '《浪淘沙令》为何把流水和落花写在一起？', lang],
    };
    if (!Object.hasOwn(variants, id) || onScreen('#cong-ci-dao-wu')) return scene('archive', '文创雅集 · 器物图录',
      ['词中的春水怎样化成纸上纹样？', '《相见欢》的月与梧桐有什么关联？'], [readPoem(yu), readPoem(xiang)]);
    const [label, question, title] = variants[id];
    return work(scene(id, label, [question, `《${title}》是怎样收尾的？`], [readPoem(title), archive]), title);
  }

  function writing() {
    const desk = q('.workshop')?.hidden === false;
    const folio = q('#ci-folio[open]');
    // 选择书脊、翻开词谱和开始习作是三个状态；只读练习编号，绝不调用含有原稿的送评函数。
    const [id, scope] = desk ? (window.ciCompose?.key?.() || '').split(':') : [
      q(folio ? '.cw-plate .cw-cover' : '.cw-book[aria-current="true"] .cw-cover')?.dataset.art,
      folio ? q('.cw-scope [aria-pressed="true"]')?.dataset.scope : null,
    ];
    const tune = window.ciPatterns?.find(item => item.id === id);
    if (!tune?.lines?.[0]) return scene('free', id === 'free' ? '填词 · 自由写作' : '填词写作',
      ['如何从一处景物起笔？', '写离愁，怎样避免直说愁字？'], [readPoem(qing), shelf]);
    const part = {first:'上片', last:'下片', all:'全阕'}[scope] || '';
    const start = tune.lines[0].slice(0, -1);
    const book = window.ciBooks?.find(item => item.tune === tune.name && item.name === start);
    const title = book && `${book.tune}·${book.name}`;
    const line = folio && q('.cw-leaf .cw-line[aria-pressed="true"]');
    const index = line ? Array.from(line.parentElement.children).indexOf(line) + (scope === 'last' ? tune.split : 0) : -1;
    const focus = tune.lines[index] ? `「${tune.lines[index].slice(0,-1)}」` : `《${tune.name}》${part}`;
    const example = tune.lines[index] || tune.lines[scope === 'last' ? tune.split : 0] || tune.lines[0];
    return work(scene(`write:${id}:${scope || 'shelf'}:${index}`, `填词 · ${tune.name}${part ? ` · ${part}` : ''}`,
      [`${focus}如何断句？`, `《${tune.name}》${part}怎样押韵？`, `以「${example.slice(0,-1)}」为例，怎样看平仄？`],
      [title ? readPoem(title) : shelf, life]), title);
  }

  function voice() {
    // 卷中翻页时书架停在原处，须按卷内页码取书；练习弹窗则可能另选篇目。
    const practice = q('.ci-rehearsal[open]');
    const reader = q('.ci-reader[open]');
    const index = practice ? Number(q('#poem')?.value) : reader ? parseInt(q('.ci-progress')?.textContent, 10) - 1 :
      selected('.ci-row .ci-volume', '[aria-pressed="true"]');
    const book = window.ciBooks?.[index];
    if (!book) return scene('voice', '吟诵书架', ['初读李煜，如何安排换气？', '词的长短句如何停连？'], [cabinet, life]);
    const title = `${book.tune}·${book.name}`;
    return work(scene(`voice:${index}`, `${practice ? '吟诵' : '读词'} · ${book.name}`,
      [`「${book.name}」在哪里停顿？`, `《${title}》的情绪在哪里转折？`, `《${title}》结尾怎样收音？`], [cabinet, life]), title);
  }

  function brush(view) {
    const detail = q('.ink-detail[open]');
    const works = window.inkCollection || [];
    let item;
    // 同一词作可以有多幅相同书体的习帖，展位序号才是唯一标识。
    if (detail) item = works[Number(q('.ink-index')?.textContent.match(/\d+/)?.[0]) - 1];
    else if (view === 'grade') {
      const focus = q('#brush')?.dataset.focus;
      item = works.find(entry => [entry.poemTitle,entry.style,entry.focus].join(' · ') === focus);
    } else if (!q('.ink-hall.is-grid')) item = works[selected('.ink-steps button', '[aria-current]')];
    const next = view === 'grade' ? study('返回展厅', 'brush') : cabinet;
    if (!item) return scene(view, '书法展厅', ['临帖先看结体还是章法？', '同一句词，楷书与行书怎样处理留白？'], [next, shelf]);
    const tune = {浪淘沙:'浪淘沙令', 忆江南:'望江南'}[item.tune] || item.tune;
    const book = window.ciBooks?.find(entry => entry.tune === tune && entry.text.includes(item.title));
    const title = book && `${book.tune}·${book.name}`;
    return work(scene(`${view}:${works.indexOf(item)}`, `${view === 'grade' ? '评鉴' : '赏帖'} · ${item.title}`,
      [`用${item.style}写「${item.title}」要留意什么？`, `临写${item.style}时，怎样练习${item.focus}？`],
      [title ? readPoem(title) : shelf, next]), title);
  }

  function learn() {
    const view = document.body.dataset.study;
    if (view === 'write') return writing();
    if (view === 'voice') return voice();
    if (view === 'brush' || view === 'grade') return brush(view);
    return scene('home', '词学书斋', ['初学填词，怎样选词牌？', '如何从吟诵中听出停顿？', '临写李煜词，如何安排长短句？'], [shelf, cabinet]);
  }

  const sections = {
    index: portal, story, life: timeline, map: journey, wanxiang: echo, learn, wenwu: objects,
    finale: () => scene('end', '春水长流', ['「梦」在李煜词中有哪些含义？', '从《破阵子》到《虞美人》，写法有何不同？'], [wall, shelf]),
    jianyu: () => scene('wall', '笺语墙', ['李煜有哪些词句写思念？请注明出处。', '哪几首词写过离别？'], [readPoem(qing), finale]),
  };

  function read() {
    const context = (sections[page] || portal)();
    // 原生模态以外的元素不可交互。只在阅读与练习弹窗内陪读，序章、引导、录音和自由漫步时让出画面。
    const host = q('.ci-rehearsal[open]') || q('#poem-leaf[open], .ci-reader[open], #ci-folio[open], .ink-detail[open], .timeline-story-dialog[open], .memory-story-dialog[open]');
    // 首页导引的「梦客」一步要露出朱印，其余导引步仍让出画面。
    const hidden = !!q('#study-tour[open]:not([data-spot="guide"]), .ci-index[open], #cw-catalogue[open], #cw-continuation[open], .jy-drawer.is-open, #mapGuide:not([hidden])') ||
      (page === 'index' && !!q('html[data-entry], #cover[inert], #poem-leaf[open] #read[hidden]')) ||
      (page === 'story' && (!document.body.classList.contains('book-opened') || document.body.classList.contains('arrival-lock'))) ||
      (page === 'learn' && !!q('.ci-rehearsal[open] #voice[data-phase]:not([data-phase="idle"]), body[data-study="brush"] .ink-hall:is(.is-walking,.approaching):not(.is-grid)') && !q('.ink-detail[open]'));
    return {...context, hidden, host: hidden ? null : host};
  }

  let refreshNow = () => {};
  function watch(callback) {
    let previous;
    const refresh = () => {
      const current = read();
      if (previous && previous.key === current.key && previous.hidden === current.hidden && previous.host === current.host) return;
      previous = current;
      callback(current);
    };
    // 仅监听题签、路由与展位的离散变化。水面、书架动画逐帧修改的样式不应触发语境计算。
    const mutations = new MutationObserver(refresh);
    const observe = (selector, options) => document.querySelectorAll(selector).forEach(node => mutations.observe(node, options));
    const regions = typeof IntersectionObserver === 'function' ? new IntersectionObserver(refresh) : null;
    const bind = () => {
      observe('dialog:not(.at-modal)', {attributeFilter:['open','data-spot']});
      observe('.ci-progress, [data-spot-name], .ink-index, .memory-index', {childList:true});
      document.querySelectorAll('#timeline, .media-carousel, #cong-ci-dao-wu').forEach(node => regions?.observe(node));
      refresh();
    };
    observe('html', {attributeFilter:['data-entry']});
    observe('body', {attributeFilter:['class','data-leaf','data-study','data-act']});
    observe('#cover, #read, #mapGuide, .jy-drawer, .ink-hall, #brush, #voice, #ci-cabinet', {
      attributeFilter:['inert','hidden','class','data-focus','data-phase'],
    });
    observe('.ci-row, .cw-row, .cw-scope, .cw-leaf .cw-lines, .ink-steps, .media-choices', {
      subtree:true, attributeFilter:['aria-current','aria-pressed'],
    });
    observe('#cw-name, .cw-summary', {childList:true});
    observe('#atelier', {subtree:true, attributeFilter:['data-object']});
    // 文创首屏由组件挂载；吟诵读卷在第一次进入书架时才创建。
    const mount = new MutationObserver(bind);
    const atelier = q('#atelier');
    if (atelier) mount.observe(atelier, {childList:true});
    const events = new AbortController();
    const options = {signal:events.signal};
    document.addEventListener('DOMContentLoaded', bind, options);
    document.addEventListener('timeline:change', refresh, options);
    window.addEventListener('ci:voice', bind, options);
    q('#poem')?.addEventListener('change', refresh, options);
    bind();
    refreshNow = refresh;
    return () => {
      events.abort();
      mutations.disconnect();
      mount.disconnect();
      regions?.disconnect();
      refreshNow = () => {};
    };
  }

  // 导引切换步骤时同步让出一帧状态，免得印章被 hidden 挡住而量不到位置。
  window.LiyuGuideContext = {read, watch, refresh: () => refreshNow()};
})();
