// 新作入展：按编号填写图片相对 learn.html 的路径、题名、词牌或出处、
// 临写重点、作品点评及临写提示。资料齐全后才会同时进入漫游、总览与评鉴。
window.inkCollection = Array.from({length:20}, (_, index) => ({
  slot:index+1, src:'', title:'', tune:'', focus:'', comment:'', tip:''
}));
