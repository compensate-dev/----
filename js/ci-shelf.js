// 在本地直接打开书斋也能读词。正文与站内词库一致，换行用于卷中分栏。
(() => {
  const books = [];
  function volume(theme, tune, roman, text, art, x, color, cloth) {
    books.push({
      theme, tune, roman, text, color, cloth,
      name: text.split(/[，。？、！]/)[0],
      image: `../assets/image/${art}.jpg`, pos: `${x}% center`
    });
  }

  volume('春花','相见欢','XIANG JIAN HUAN',
    '林花谢了春红，\n太匆匆。\n无奈朝来寒雨晚来风。\n胭脂泪，相留醉，\n几时重。\n自是人生长恨水长东。',
    'recite-wuyeti',15,'#763d48','#8d3942');
  volume('春花','虞美人','YU MEI REN',
    '风回小院庭芜绿，\n柳眼春相续。\n凭阑半日独无言，\n依旧竹声新月似当年。\n笙歌未散尊罍在，\n池面冰初解。\n烛明香暗画堂深，\n满鬓青霜残雪思难任。',
    'scene-ci-pavilion',20,'#305751','#d9c8a1');
  volume('春花','阮郎归','RUAN LANG GUI',
    '东风吹水日衔山，\n春来长是闲。\n落花狼藉酒阑珊，\n笙歌醉梦间。\n佩声悄，晚妆残，\n凭谁整翠鬟。\n留连光景惜朱颜，\n黄昏独倚阑。',
    'scene-game-lotus',87,'#395d55','#3c685d');
  volume('秋月','相见欢','XIANG JIAN HUAN',
    '无言独上西楼，\n月如钩。\n寂寞梧桐深院锁清秋。\n剪不断，理还乱，\n是离愁。\n别是一般滋味在心头。',
    'poem-xiangjianhuan',92,'#334a62','#293f54');
  volume('秋月','谢新恩','XIE XIN EN',
    '冉冉秋光留不住，\n满阶红叶暮。\n又是过重阳，台榭登临处，\n茱萸香坠。\n紫菊气，飘庭户，\n晚烟笼细雨。\n雍雍新雁咽寒声，\n愁恨年年长相似。',
    'recite-moon-courtyard',20,'#775036','#ad7033');
  volume('秋月','捣练子令','DAO LIAN ZI LING',
    '深院静，小庭空，\n断续寒砧断续风。\n无奈夜长人不寐，\n数声和月到帘栊。',
    'life-964-dazhouhou',46,'#343844','#373138');
  volume('宫苑','玉楼春','YU LOU CHUN',
    '晚妆初了明肌雪，\n春殿嫔娥鱼贯列。\n凤箫吹断水云间，\n重按霓裳歌遍彻。\n临春谁更飘香屑？\n醉拍阑干情味切。\n归时休放烛光红，\n待踏马蹄清夜月。',
    'life-954-ehuang',35,'#7b4333','#843e2b');
  volume('宫苑','一斛珠','YI HU ZHU',
    '晓妆初过，\n沉檀轻注些儿个。\n向人微露丁香颗，\n一曲清歌，暂引樱桃破。\n罗袖裛残殷色可，\n杯深旋被香醪涴。\n绣床斜凭娇无那，\n烂嚼红茸，笑向檀郎唾。',
    'liyu-wangchuan',45,'#744139','#dfc18e');
  volume('宫苑','菩萨蛮','PU SA MAN',
    '花明月暗笼轻雾，\n今宵好向郎边去。\n刬袜步香阶，\n手提金缕鞋。\n画堂南畔见，\n一向偎人颤。\n奴为出来难，\n教君恣意怜。',
    'scene-937',49,'#5a3741','#583b40');
  volume('离情','清平乐','QING PING YUE',
    '别来春半，触目柔肠断。\n砌下落梅如雪乱，\n拂了一身还满。\n雁来音信无凭，\n路遥归梦难成。\n离恨恰如春草，\n更行更远还生。',
    'poem-qingpingle',91,'#783e45','#8b3030');
  volume('离情','长相思','CHANG XIANG SI',
    '一重山，两重山。\n山远天高烟水寒，\n相思枫叶丹。\n菊花开，菊花残。\n塞雁高飞人未还，\n一帘风月闲。',
    'recite-spring-river',38,'#31575b','#465e56');
  volume('离情','临江仙','LIN JIANG XIAN',
    '樱桃落尽春归去，\n蝶翻金粉双飞。\n子规啼月小楼西，\n画帘珠箔，惆怅卷金泥。\n门巷寂寥人去后，\n望残烟草低迷。\n炉香闲袅凤凰儿，\n空持罗带，回首恨依依。',
    'recite-rain-courtyard',80,'#3b5055','#ad864e');
  volume('故国','虞美人','YU MEI REN',
    '春花秋月何时了？\n往事知多少。\n小楼昨夜又东风，\n故国不堪回首月明中。\n雕栏玉砌应犹在，\n只是朱颜改。\n问君能有几多愁？\n恰似一江春水向东流。',
    'recite-wuyeti',12,'#722e35','#792e29');
  volume('故国','破阵子','PO ZHEN ZI',
    '四十年来家国，\n三千里地山河。\n凤阁龙楼连霄汉，\n玉树琼枝作烟萝，\n几曾识干戈？\n一旦归为臣虏，\n沈腰潘鬓消磨。\n最是仓皇辞庙日，\n教坊犹奏别离歌，\n垂泪对宫娥。',
    'recite-pozhenzi',45,'#624536','#243337');
  volume('故国','浪淘沙令','LANG TAO SHA LING',
    '帘外雨潺潺，春意阑珊。\n罗衾不耐五更寒。\n梦里不知身是客，\n一晌贪欢。\n独自莫凭栏，无限江山。\n别时容易见时难。\n流水落花春去也，\n天上人间。',
    'poem-langtaosha',12,'#344954','#455964');
  volume('江南','望江南','WANG JIANG NAN',
    '多少恨，昨夜梦魂中。\n还似旧时游上苑，\n车如流水马如龙，\n花月正春风。',
    'life-971-quhao',52,'#674637','#963b24');
  volume('江南','渔父','YU FU',
    '浪花有意千里雪，\n桃花无言一队春。\n一壶酒，一竿身，\n快活如侬有几人。',
    'shop-scroll',41,'#335552','#1b514b');
  volume('江南','望江南','WANG JIANG NAN',
    '闲梦远，南国正芳春。\n船上管弦江面绿，\n满城飞絮辊轻尘，\n忙杀看花人。\n闲梦远，南国正清秋。\n千里江山寒色远，\n芦花深处泊孤舟，\n笛在月明楼。',
    'closing-background',73,'#505146','#d6c9ae');
  volume('身世','乌夜啼','WU YE TI',
    '昨夜风兼雨，\n帘帏飒飒秋声。\n烛残漏断频欹枕，\n起坐不能平。\n世事漫随流水，\n算来一梦浮生。\n醉乡路稳宜频到，\n此外不堪行。',
    'scene-961',48,'#343643','#252b37');
  volume('身世','子夜歌','ZI YE GE',
    '人生愁恨何能免，\n销魂独我情何限。\n故国梦重归，\n觉来双泪垂。\n高楼谁与上？\n长记秋晴望。\n往事已成空，\n还如一梦中。',
    'scene-978',46,'#523943','#66383d');
  volume('身世','浪淘沙','LANG TAO SHA',
    '往事只堪哀，对景难排。\n秋风庭院藓侵阶。\n一任珠帘闲不卷，\n终日谁来。\n金锁已沉埋，壮气蒿莱。\n晚凉天净月华开。\n想得玉楼瑶殿影，\n空照秦淮。',
    'life-976-weiminghou',55,'#394c53','#b4a586');
  volume('身世','望江南','WANG JIANG NAN',
    '多少泪，断脸复横颐。\n心事莫将和泪说，\n凤笙休向泪时吹，\n肠断更无疑。',
    'scene-975',47,'#604339','#735339');

  window.ciBooks = books;
})();

// 词库供书斋共用；只在首次进入吟诵时装帧、加载画作并创建读词卷。
window.addEventListener('ci:voice', () => {
  const books = window.ciBooks;
  const shelf = document.querySelector('.ci-shelf');
  const row = shelf.querySelector('.ci-row');
  const caption = shelf.querySelector('.ci-caption');
  const ruler = shelf.querySelector('.ci-ruler');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const wrap = i => (i + books.length) % books.length;
  const number = n => String(n).padStart(2, '0');
  let selected = books.findIndex(book => book.theme === '故国');
  let gesture;

  function piece(className, text = '') {
    const span = document.createElement('span');
    span.className = className;
    span.textContent = text;
    return span;
  }
  function makeCover(book, useArt = true) {
    const face = piece('ci-cover');
    if (useArt) face.style.setProperty('--art', `url("${book.image}")`);
    face.style.setProperty('--crop', book.pos);
    face.style.setProperty('--cloth', book.cloth);
    const slip = piece('ci-slip', book.tune);
    slip.append(piece('ci-author', '南唐　李煜'));
    face.append(slip, piece('ci-stitches'), piece('ci-mark', '重光'));
    return face;
  }

  const topics = [...new Set(books.map(book => book.theme))].map(theme => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.textContent = theme;
    tab.addEventListener('click', () => {
      const next = wrap(selected + 1);
      select(books[selected].theme === theme && books[next].theme === theme
        ? next : books.findIndex(book => book.theme === theme));
    });
    shelf.querySelector('.ci-topics').append(tab);
    return tab;
  });

  // 书架的每一格都有封面和书脊两张相邻的面；旋转时为封面让出宽度。
  const volumes = books.map((book, i) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'ci-volume';
    const spine = piece('ci-spine');
    const type = ['foil','paper','ink','silk','paper','foil','ink','silk','paper'][i % 9];
    spine.dataset.binding = type;
    spine.style.setProperty('--cloth', book.cloth);
    spine.style.setProperty('--crop', book.pos);
    spine.append(piece('ci-spine-name', book.tune), piece('ci-imprint', '煜'));
    const cover = makeCover(book, false);
    cover.append(piece('ci-bookmark', '展卷'));
    const block = piece('ci-block');
    block.append(spine, cover);
    button.append(block);
    button.addEventListener('click', () => {
      if (selected === i) openReader(i, button);
      else select(i);
    });
    button.style.setProperty('--ratio', [.87,.9,.96,.84,.91,.94,.89,.95,.86][i % 9]);
    row.append(button);
    return {
      button, spine, cover, book,
      width: [.138,.16,.196,.146,.127,.146,.186,.143][i % 8]
    };
  });
  const rehearsal = document.querySelector('.ci-rehearsal');
  const desk = document.querySelector('.workshop .desk');
  const workshop = desk.parentNode;
  const choice = document.getElementById('poem');
  const fromFile = location.protocol === 'file:';
  let online;
  if (fromFile) {
    const hint = document.createElement('p');
    hint.className = 'ci-online';
    online = document.createElement('a');
    online.target = '_blank';
    online.rel = 'noopener';
    online.textContent = '打开本阕 AI 评分版 ↗';
    hint.append('当前为本地练习，仅显示节奏数据。',online);
    document.querySelector('#voice .row').after(hint);
  }
  function updateLink() {
    if (online) online.href = `http://localhost:53422/pages/learn.html?recite=${Number(choice.value)}`;
  }
  const readerIsOpen = () => !!document.querySelector('.ci-reader[open]');
  const openReader = window.createCiReader({books, makeCover, onChange: index => select(index), onPractice: practice});
  const recital = shelf.querySelector('.ci-read-aloud');
  recital.addEventListener('click', () => openReader(selected, recital, true));
  shelf.querySelector('.ci-train').onclick = () => practice(selected);

  // 同一张练习笺既能放在书斋，也能从书架或正在看的词卷中取出。
  function practice(i) {
    window.ciStudio.open(i);
    updateLink();
    rehearsal.append(desk);
    rehearsal.showModal();
    rehearsal.scrollTop = 0;
  }
  rehearsal.onclose = () => {
    if (rehearsal.open || !rehearsal.contains(desk)) return;
    window.ciStudio.close();
    workshop.append(desk);
    if (!readerIsOpen()) select(Number(choice.value));
  };
  choice.addEventListener('change', () => {
    updateLink();
    if (!readerIsOpen()) select(Number(choice.value));
  });

  const catalogue = document.querySelector('.ci-index');
  const query = catalogue.querySelector('input');
  const results = catalogue.querySelector('.ci-results');
  function listBooks() {
    const keyword = query.value.replace(/[\s，。？！、·]/g, '').toLowerCase();
    const matches = [];
    books.forEach((book,i) => {
      const search = [book.theme,book.tune,book.text,book.roman].join('').replace(/[\s，。？！、·]/g, '').toLowerCase();
      if (!search.includes(keyword)) return;
      const item = document.createElement('button');
      item.type = 'button';
      item.setAttribute('aria-pressed', i === selected);
      item.append(piece('ci-index-num', number(i+1)), piece('ci-index-name',book.tune),
        piece('ci-index-line', book.name), piece('ci-index-theme',book.theme));
      item.onclick = () => {
        catalogue.close();
        select(i, true);
      };
      matches.push(item);
    });
    catalogue.querySelector('output').textContent = `${matches.length} 阕`;
    results.replaceChildren(...matches);
    if (!matches.length) results.append(piece('ci-no-result','未寻得此句，试试「春花」或「明月」。'));
    results.scrollTop = 0;
  }
  query.oninput = listBooks;
  query.onkeydown = e => {
    if (e.key === 'Enter' && !e.isComposing) results.querySelector('button')?.click();
  };
  shelf.querySelector('.ci-catalogue').onclick = () => {
    query.value = '';
    listBooks();
    catalogue.showModal();
    results.querySelector('[aria-pressed=true]')?.scrollIntoView({block:'center'});
  };
  for (const sheet of [catalogue,rehearsal]) {
    sheet.querySelector('.ci-dismiss').onclick = () => sheet.close();
    sheet.addEventListener('click', e => {
      const rect = sheet.getBoundingClientRect();
      if (e.target === sheet && (e.clientX < rect.left || e.clientX > rect.right ||
          e.clientY < rect.top || e.clientY > rect.bottom)) sheet.close();
    });
  }

  let bookHeight = 0, viewportWidth = 0, resizeFrame;
  function resize({width, height}) {
    if (!width || !height || (height === bookHeight && width === viewportWidth)) return;
    bookHeight = height;
    viewportWidth = width;
    row.classList.add('ci-resizing');
    row.style.setProperty('--face', `${height * .62}px`);
    volumes.forEach(v => v.button.style.setProperty('--thick', `${height * v.width}px`));
    layout();
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => row.classList.remove('ci-resizing'));
  }

  function layout() {
    if (!bookHeight) return;
    const front = bookHeight * .62;
    const distance = [front / 2 + 5,front / 2 + 5];
    for (let offset = 0; offset <= books.length / 2; offset++) {
      for (const side of [-1,1]) {
        if (offset === 0 && side < 0 || offset * 2 === books.length && side > 0) continue;
        const volume = volumes[wrap(selected + offset * side)];
        const {button, width, spine, cover, book} = volume;
        const slot = side > 0 ? 1 : 0;
        const spineWidth = bookHeight * width;
        const x = offset ? side * (distance[slot] + spineWidth / 2) : 0;
        if (offset) distance[slot] += spineWidth + 1;
        // 两边各预留一册的空间。屏外书不绘制；插画只给可见书脊和相邻封面。
        const outside = Math.abs(x) > viewportWidth / 2 + front;
        if (outside) {
          if (!button.hidden) button.hidden = true;
          continue;
        }
        if (!volume.bound && ['paper','silk'].includes(spine.dataset.binding)) {
          spine.style.setProperty('--art', `url("${book.image}")`);
          volume.bound = true;
        }
        if (!volume.illustrated && offset <= 1) {
          cover.style.setProperty('--art', `url("${book.image}")`);
          volume.illustrated = true;
        }
        // 换到另一端的书直接归位，避免从书架正中穿过。
        button.classList.toggle('ci-wrap', button.hidden || Math.abs(volume.x - x) > bookHeight * 1.8);
        if (button.hidden) button.hidden = false;
        volume.x = x;
        button.style.setProperty('--x', `${x}px`);
        spine.style.setProperty('--shade', Math.min(.55, offset * .052));
        button.style.zIndex = books.length - offset;
      }
    }
  }

  let previous = -1, captionMotion;
  function select(i, focus = false) {
    selected = wrap(i);
    if (selected === previous) {
      if (focus) volumes[selected].button.focus({preventScroll:true});
      return volumes[selected].button;
    }
    const book = books[selected];
    shelf.style.setProperty('--tone', book.color);
    document.querySelector('meta[name=theme-color]').content = book.color;
    shelf.querySelector('.ci-horizon').style.backgroundImage = `url("${book.image}")`;
    ruler.querySelector('span').textContent = `${number(selected + 1)}  /  ${books.length}`;
    ruler.style.setProperty('--position', `${selected / (books.length - 1) * 100}%`);
    topics.forEach(tab => tab.setAttribute('aria-pressed', tab.textContent === book.theme));
    volumes.forEach(({button}, j) => {
      if (previous !== -1 && j !== selected && j !== previous) return;
      const active = j === selected;
      button.tabIndex = active ? 0 : -1;
      button.setAttribute('aria-pressed', active);
      button.setAttribute('aria-label', `${active ? '展卷' : '选择'}：${books[j].tune}·${books[j].name}`);
    });
    previous = selected;
    layout();
    caption.querySelector('h2').textContent = book.tune;
    caption.querySelector('.ci-roman').textContent = `南唐　·　李煜`;
    const lines = book.text.split('\n');
    caption.querySelector('p').textContent = lines[0].endsWith('。')
      ? lines[0] : lines.slice(0,2).join('');
    captionMotion?.cancel();
    if (!reduce.matches) captionMotion = caption.querySelector('div').animate(
      [{opacity:0, transform:'translateY(8px)'},{opacity:1, transform:'none'}], {duration:420}
    );
    if (focus) volumes[selected].button.focus({preventScroll:true});
    return volumes[selected].button;
  }

  shelf.querySelector('.ci-back').onclick = () => select(selected - 1);
  shelf.querySelector('.ci-forward').onclick = () => select(selected + 1);
  document.addEventListener('keydown', e => {
    if (document.body.dataset.study !== 'voice') return;
    if (e.metaKey || e.ctrlKey || e.altKey || e.shiftKey || document.querySelector('dialog[open]')) return;
    if (!shelf.contains(e.target) && (e.target !== document.body || shelf.getBoundingClientRect().bottom < innerHeight * .5)) return;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      select(selected + (e.key === 'ArrowRight' ? 1 : -1), true);
    } else if (e.key === 'Enter' && e.target === document.body) {
      e.preventDefault();
      openReader(selected, volumes[selected].button);
    }
  });

  const stage = shelf.querySelector('.ci-stage');
  stage.addEventListener('pointerdown', e => {
    if (!e.isPrimary || e.button !== 0 || e.target.closest('.ci-back,.ci-forward')) return;
    gesture = {x:e.clientX,y:e.clientY,id:e.pointerId};
  });
  let dragFrame;
  stage.addEventListener('pointermove', e => {
    if (e.pointerId !== gesture?.id) return;
    const dx = e.clientX - gesture.x;
    if (!gesture.drag && Math.abs(dx) > Math.max(8,Math.abs(e.clientY - gesture.y))) {
      stage.setPointerCapture(e.pointerId);
      gesture.drag = true;
      row.classList.add('ci-dragging');
    }
    if (gesture.drag) {
      gesture.dx = dx;
      if (!dragFrame) dragFrame = requestAnimationFrame(() => {
        dragFrame = 0;
        row.style.translate = `${gesture.dx * .55}px 0`;
      });
    }
  });
  function endDrag(e) {
    if (gesture?.id !== e.pointerId) return;
    const dx = e.clientX - gesture.x;
    const drag = gesture.drag;
    cancelAnimationFrame(dragFrame);
    dragFrame = 0;
    gesture = null;
    row.classList.remove('ci-dragging');
    row.style.translate = '';
    if (drag && Math.abs(dx) > 28 && e.type === 'pointerup') select(selected - Math.sign(dx));
  }
  stage.addEventListener('pointerup',endDrag);
  stage.addEventListener('pointercancel',endDrag);
  stage.addEventListener('lostpointercapture',endDrag);
  const params = new URLSearchParams(location.search);
  const value = params.get('recite');
  const linked = !fromFile && value !== null && /^\d{1,2}$/.test(value) && !!books[Number(value)];
  // 从首页或叙事词卡展卷。按首句区分同名词牌，不依赖书架顺序。
  const title = params.get('read');
  const reading = books.findIndex(book => book.name === title || `${book.tune}·${book.name}` === title);
  if (linked) selected = Number(value);
  else if (reading >= 0) selected = reading;
  shelf.hidden = false;
  document.body.id = 'library';
  select(selected);
  resize(row.getBoundingClientRect());
  new ResizeObserver(([entry]) => resize(entry.contentRect)).observe(row);
  updateLink();
  if (linked) practice(selected);
  else if (reading >= 0) openReader(selected, volumes[selected].button);
}, {once:true});
