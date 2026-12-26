// 左上の札をたたむ・ひらく（7.5-03。設計は design/koukai.md の「画面の表示」）
// ・いつもはひらいている。歩きはじめると、景色が広く見えるように自分でたたむ。見物に戻ると、たたむ前の様子に戻す
// ・歩いているあいだに自分でひらいたときは、そのままひらいておく（次に歩きはじめたときに、またたたむ）
// ・見物のときにたたんだことは覚えておく（localStorage の edo3d.panel）
// ・スマホ（小さな画面。7.5-01）では、いつもたたんで始める。視点や「歩く」を選んだら、選んだ所が見えるように、またたたむ。覚えておくのは PC・タブレットだけ
// ・確かめ用（URL の末尾の ,lite・,tri・,stats・,panel）のときは、数字の欄を読むので、自分ではたたまない
(function () {
  const E = window.EDO3D, ui = document.getElementById("ui"), btn = document.getElementById("uiFold");
  const small = () => !!window.EDO_DEV?.small;
  const KEEP = /,(lite|tri|stats|panel)\b/.test(location.hash);
  let was = false, user = null;
  try { user = localStorage.getItem("edo3d.panel"); } catch { /* 覚えられない環境では、毎回ひらいて始める */ }
  const fold = (on) => { ui.classList.toggle("fold", on); btn.textContent = on ? "ひらく" : "たたむ"; btn.setAttribute("aria-expanded", String(!on)); };
  btn.addEventListener("click", () => {
    const on = !ui.classList.contains("fold"); fold(on);
    if (!was && !small()) { user = on ? "fold" : "open"; try { localStorage.setItem("edo3d.panel", user); } catch { /* 同上 */ } }
  });
  // 毎コマ：歩いているかどうかが変わったときだけ
  E.Panel = { update(walking) {
    if (walking === was) return; was = walking;
    document.body.classList.toggle("walking", walking);
    if (!KEEP) fold(walking || small() || user === "fold");
  } };
  if (!KEEP) fold(small() || user === "fold");
  ui.addEventListener("click", (e) => { if (small() && e.target.closest("[data-view]")) fold(true); });
})();
