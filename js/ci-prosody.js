// 仅供逐字初校：按旧声收录常用字，入声归仄。读音须看语境或未收的字留待查考。
(() => {
  // 不能用词谱要求的声调倒推实际读音，如「更」在「五更」「更远」里就不同。
  const ping = new Set(
    '风花春秋江山云烟天河湖东同红枫鸿穷童弓桐宫翁公功蓬丛虫松钟龙容踪峰冬浓胸逢农窗双' +
    '霜香芳黄光阳凉杨乡塘堂湘妆廊郎旁茫常裳苍桑航墙荒皇伤梁枝池诗词时知谁眉丝离悲飞归' +
    '微晖稀依扉非违梅回杯开来台埃苔哀雷鱼书居初如疏虚孤无珠朱苏芦波多何歌罗娥萝舟楼愁' +
    '流鸥洲州头游柔幽浮钩悠留羞收丘牛兮西迷低啼题溪鸡齐桥遥宵箫消潮娇摇萧飘霄高涛桃刀' +
    '袍豪毛劳腰雕巢梢交沙斜家霞年千怜边帘眠连莲田前圆寒残阑珊丹安兰欢宽官言园原魂村门' +
    '昏痕温存恩人身尘新真津邻频臣轮君群文芬青清明晴情生声城成平亭庭星萤灯凝冰凭登层' +
    '能陵曾轻灵零名鸣程盈琼心深音今吟寻林琴金阴衾临襟沉针簪南含衔帆凡闲颜关湾攀弯堪犹' +
    '潺滋肠贪沾阶鞋提戈辞潘仓垂车陈梧偎奴嫣凄痴纷绵翩涓栏笺三他伊其余吾乎夫于因期随' +
    '携梨蓑苹萍漪涟滩川泉渔船滔虹涯茅彤樱芙蓉瑶筝眸炉茶瓯柴篱檐蝉' +
    '砧栊狼笙鬟肌嫔休蹄翻规惆寥凰儿持帏宜'
  );
  const ze = new Set(
    '水海雨晚远柳草小晓酒有手首九口古苦满与许语我汝此里起倚纸紫子女侣影冷景岭井永静久走' +
    '守对故暮露去路树渡雾絮舞户浦梦夜院暗盼恨乱断半岸散见面怨燕雁信鬓韵问尽旧袖后候瘦' +
    '又漏绣兽醉翠泪岁客雪月色白落叶石竹玉日入一六七八十百独国不昨烛阁别惜寂寞目迹出袜识' +
    '作菊触恰拂急湿曲绿碧蝶鹤笛笠木薄足北忆欲却得绝发忽觉约缺隔息说陌宅积席骨食结直物' +
    '复合黑泊节上锁是味在下了怅愿逝漫似苑马事少砌改向外意耐五晌自莫限易也未步缕畔' +
    '颤地汉旦虏庙奏剪理待往只两塞画恣四凤最笑万点片淡浅短细美喜好暖染弄送伴坐立照映写' +
    '唱唤忍再寄倦换早尚肯怕抱二但若到内比怎甚可会共总试叹诉道把退巷闪烁壁阔野昼夕' +
    '夏腊镜锦绮扇塔殿杏李鸟雀鹊鹭' +
    '续奈寐佩整列按遍彻屑拍踏粉箔袅带飒稳算'
  );
  const tone = char => ping.has(char) ? '平' : ze.has(char) ? '仄' : '';

  function parse(text, lengths = []) {
    const lines = [];
    const manual = /[，。！？；：,.!?;:\r\n]/.test(text);
    let line;
    // match.index 与 textarea.selectionStart 同用 UTF-16；生僻字仍只占一个谱位。
    for (const {0: char, index} of text.matchAll(/\p{Script=Han}|[，。！？；：,.!?;:\r\n]/gu)) {
      if (!/\p{Script=Han}/u.test(char)) {
        line = null;
        continue;
      }
      if (!line || (!manual && lines.length < lengths.length && line.offsets.length === lengths[lines.length - 1])) {
        line = {text: '', start: index, end: index, offsets: []};
        lines.push(line);
      }
      line.text += char;
      line.offsets.push(index);
      line.end = index + char.length;
    }
    return lines;
  }
  // 续写前后使用同一套分句和旧声初校规则，浏览器与服务端均可读取。
  // pingChars/zeChars 只读暴露，供修稿时给模型列同声候选字，不做读音反推。
  globalThis.ciProsody = {parse, tone, pingChars: [...ping], zeChars: [...ze]};
})();
