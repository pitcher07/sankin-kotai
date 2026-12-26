// 見物で、鳶になって飛ぶ・馬になって走る（7.9-04。設計は design/naru.md の「ブラウザ版」）。ここは切りかえ・キー・ボタン・印。飛び方は naru_tobi.js、走り方は naru_uma.js、形は naru_kata.js
// ・G：鳶になる／歩く　U：馬になる／歩く　C：見る所　Space：とまる・飛び立つ（鳶のとき）。どれも、画面のボタンでもできる（地図の下の #naruBar。指のときは右下。切りかえは左上の #naruMode）
// ・何になっているかは E.Walk.kind（"hito"・"uma"・"tobi"）。どれも E.Walk.active のうち（見物の「回して見る」ではない）
(function () {
  const E = window.EDO3D, $ = (s) => document.querySelector(s), key = (s) => window.EDO_DEV?.key("（" + s + "）") ?? "（" + s + "）";
  let K, modes, bar, miBtn, toBtn, shirushi, msg, was = null, msgT = 0; const P = new THREE.Vector3();
  const now = () => (E.Walk.active ? E.Walk.kind : ""), hakobare = () => E.Kachi?.riding || E.Watashi?.riding; // 舟・人足に運ばれているあいだは、馬の姿を出さない
  const text = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const busy = () => !$("#bigmap").hidden || !$("#lexicon").hidden;

  function miNext() { const o = now() === "tobi" ? E.NaruTobi : now() === "uma" ? E.NaruUma : null; if (o) { o.mi = (o.mi + 1) % o.MI.length; if (o === E.NaruUma) E.Walk.fitView(); } }
  function onKey(e) {
    if (e.target.matches?.("input[type=search], input[type=text], textarea") || e.ctrlKey || e.metaKey || e.altKey || busy()) return;
    const k = now(), down = e.type === "keydown";
    if (e.code === "Space" && k === "tobi") { e.preventDefault(); if (down && !e.repeat) E.NaruTobi.tomaru(); return; } // 押しボタンが選ばれていても、Space はとまる・飛び立つに使う
    if (!down || e.repeat) return;
    if (e.code === "KeyG") k === "tobi" ? modes.hito() : modes.tobi();
    else if (e.code === "KeyU") k === "uma" ? modes.hito() : modes.uma();
    else if (e.code === "KeyC") miNext();
  }

  E.Naru = {
    // m：{ tobi(), uma(), hito() }：なる（main.js）。k：walk.js の持ち物
    init(k, m) {
      K = k; modes = m; bar = $("#naruBar"); miBtn = $("#naruMi"); toBtn = $("#naruTomaru"); shirushi = $("#naruShirushi"); msg = $("#naruMsg"); E.NaruTobi.init(k); E.NaruUma.init(k);
      window.addEventListener("keydown", onKey, true); window.addEventListener("keyup", onKey, true);
      const osu = (b, f) => b.addEventListener("click", () => { f(); b.blur(); }); // 押したあと、キーがボタンに取られないように放す
      osu(miBtn, miNext); osu(toBtn, () => E.NaruTobi.tomaru()); for (const b of document.querySelectorAll("#naruMode [data-naru]")) osu(b, () => modes[b.dataset.naru]());
    },
    hajime(kind, o) { E.NaruKata.load(); if (kind === "tobi") E.NaruTobi.hajime(o); }, // walk.js から：なったとき
    ugoku(kind, dt) { (kind === "tobi" ? E.NaruTobi.tobu : E.NaruUma.hashiru)(dt); },  // 毎コマ（walk.js の update から）
    hitokoto(t) { msg.textContent = t; msg.hidden = false; msgT = 2.4; },
    // 毎コマの終わり（main.js）：何になっているかで、姿・ボタン・印を出す・隠す
    owari(dt) {
      const k = now(); if (msgT > 0 && (msgT -= dt) <= 0) msg.hidden = true;
      if (k !== was) { was = k; const c = document.body.classList; c.toggle("tobi", k === "tobi"); c.toggle("uma", k === "uma"); bar.hidden = k !== "tobi" && k !== "uma"; toBtn.hidden = k !== "tobi"; if (E.Audio) E.Audio.hayasa = 0; msg.hidden = true; K.kata = 0; K.near(0);
        for (const b of document.querySelectorAll("#naruMode [data-naru]")) b.hidden = b.dataset.naru === (k || "hito"); } // 今なっているものは出さない（見物のときの「歩く」は、となりの #modeBtn にある）
      if (k !== "tobi") E.NaruTobi.kakusu(); if (k !== "uma") E.NaruUma.yameru(); else if (hakobare()) E.NaruUma.yameru();
      if (bar.hidden) { shirushi.hidden = true; return; }
      const o = k === "tobi" ? E.NaruTobi : E.NaruUma; text(miBtn, "見る所：" + o.MI[o.mi] + key("C"));
      if (k !== "tobi") { shirushi.hidden = true; return; }
      const to = E.NaruTobi.to, q = E.NaruTobi.koho; text(toBtn, (to >= 2 ? "飛び立つ" : to === 1 ? "やめる" : "とまる") + key("Space")); toBtn.classList.toggle("usui", !to && !q); toBtn.classList.toggle("on", to === 2);
      // とまる所の印（小さな下向きの三角）
      let on = !!q && !busy(); if (on) { P.set(q.x, q.y + 0.25, q.z).project(K.camera); on = P.z < 1 && Math.abs(P.x) < 1 && Math.abs(P.y) < 1; }
      shirushi.hidden = !on; if (on) shirushi.style.transform = `translate(${((P.x + 1) / 2) * innerWidth}px, ${((1 - P.y) / 2) * innerHeight}px)`;
    },
    get _iro() { const k = now(); return k === "tobi" ? E.NaruTobi._iro : k === "uma" ? E.NaruUma._iro : { kind: k }; }, // 確かめ用
  };
})();
