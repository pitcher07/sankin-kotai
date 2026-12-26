// 見ている機械の見分け（7.5-01。設計は design/koukai.md の「スマホ・タブレットの操作」）。ほかの部品より先に読む
// ・指で触る画面（スマホ・タブレット）なら、body に touch の印を付ける。画面の短い側が 600 より小さければ small も（置き場所・大きさは touch.css）
// ・指とマウスの両方が使える機械では、最後に使ったほうに合わせて切りかえる
// ・light：描く手間を減らすか（スマホ・タブレットのとき。karuku.js・style.js・ground.js・town.js・people.js・kaido.js が見る）。開いたときに決めて、途中では変えない
// ・URL の末尾：,touch で PC でも指の画面にする（確かめ用）・,hq で手間を減らさない・,karui で PC でも手間を減らす（確かめ用）
(function () {
  const H = location.hash, has = (k) => new RegExp("," + k + "\\b").test(H);
  const coarse = !!window.matchMedia?.("(pointer: coarse)").matches || has("touch"), fns = [];
  const DEV = window.EDO_DEV = {
    on: false, light: (coarse || has("karui")) && !has("hq"),
    onChange(f) { fns.push(f); f(DEV.on); },
    set(v) { if (v === DEV.on) return; DEV.on = v; mark(); for (const f of fns) f(v); },
    key: (s) => (DEV.on ? "" : s), // 「（Enter）」などのキーの名。指の画面では出さない
    get small() { return DEV.on && Math.min(window.innerWidth, window.innerHeight) < 600; },
    get tate() { return window.innerHeight > window.innerWidth; },
  };
  const mark = () => { const c = document.body.classList; c.toggle("touch", DEV.on); c.toggle("small", DEV.small); c.toggle("tate", DEV.tate); };
  DEV.on = coarse; mark(); window.addEventListener("resize", mark);
  if (!has("touch")) window.addEventListener("pointerdown", (e) => DEV.set(e.pointerType !== "mouse"), true);
})();
