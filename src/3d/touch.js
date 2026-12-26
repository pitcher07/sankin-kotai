// 指での操作（スマホ・タブレット。7.5-01。設計は design/koukai.md の「スマホ・タブレットの操作」）
// ・歩く：左下の丸（スティック）を、行きたい向きへ倒す。丸の外まで倒すと走る。左下のあたりなら、丸から少し外れた所を押しても、そこに丸が来る
// ・見回す：ほかの所を 1 本指でなぞる。歩きながらでも（2 本の指を別々に数える）
// ・見物：左下の丸を倒した向きへ飛ぶ（大きく倒すと速く）、右下の「上へ」「下へ」を押しているあいだ上がる・下がる（PC の W・A・S・D・Shift・Q・E と同じ動き。explore.js。2026-12-26）
//   ほかの所を 1 本指で回す、2 本指でつまむと近づく・離れる、2 本指でずらすと動く（OrbitControls）。物を軽くたたくと用語の札
// ・左上の「歩く」「見物に戻る」で切りかえる。歩き始めるのは、今見ている所のそばの道
// 指で触っていないとき（PC）は、何も出さず、何もしない（device.js の on）
(function () {
  const E = window.EDO3D, DEV = window.EDO_DEV, $ = (s) => document.querySelector(s);
  const DEAD = 0.2, RUN_ON = 1.2, RUN_OFF = 1.0; // 倒し具合（丸の半径を 1 として）：これより小さいと止まったまま・走り始める・歩きに戻る
  let dom, stick, knob, modeBtn, api, R = 56;
  let st = null, lk = null, usedStick = false, usedLook = false, was = null; // st：スティックの指 lk：見回す指
  let tap = null, fingers = 0, modeBox; const used = {}; // used：鳶・馬で、丸と見回しを使ったか（一言を消すため）

  const home = () => { stick.style.left = stick.style.bottom = stick.style.top = ""; knob.style.transform = ""; stick.classList.remove("run", "on"); };
  // 丸を押したことにする所。見物では、ほかの所を回す・たたくのに使うので、丸の所だけ
  const inStick = (x, y) => { const r = stick.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2, d = Math.hypot(x - cx, y - cy);
    return !E.Walk.active ? d < R * 1.2 : d < R * 1.35 || (x < window.innerWidth * 0.42 && y > window.innerHeight * 0.58); };

  const go = (f, r, run) => (E.Walk.active ? E.Walk : E.Explore).setStick(f, r, run); // 歩くか、飛ぶか
  // 丸を押した指の動きは、画面（canvas）へ渡さない。見物では、渡すと同じ指で画面も回ってしまう
  function first(e) {
    if (e.pointerType === "mouse") return;
    if (e.type === "pointerdown" ? !E.Walk.active && !st && e.target === dom && inStick(e.clientX, e.clientY) : st?.id === e.pointerId && !E.Walk.active) {
      e.stopPropagation(); (e.type === "pointerdown" ? grab : e.type === "pointermove" ? lean : drop)(e); }
  }

  function down(e) {
    if (e.pointerType === "mouse") return;
    fingers++; tap = fingers === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null;
    if (!E.Walk.active) return;
    if (!st && inStick(e.clientX, e.clientY)) grab(e);
    else if (!lk) lk = { id: e.pointerId, x: e.clientX, y: e.clientY };
    try { dom.setPointerCapture(e.pointerId); } catch { /* 離れたあとなら、そのままでよい */ }
  }
  function grab(e) { // 押した所に丸を持ってくる（画面の端からはみ出さない所まで）
    const m = R + 8, x = Math.max(m, e.clientX), y = Math.min(window.innerHeight - m, e.clientY), r = stick.getBoundingClientRect();
    const near = Math.hypot(e.clientX - (r.left + r.width / 2), e.clientY - (r.top + r.height / 2)) < R; // 丸の中を押したときは動かさない
    st = { id: e.pointerId, x: near ? r.left + r.width / 2 : x, y: near ? r.top + r.height / 2 : y, run: false };
    stick.style.left = st.x - r.width / 2 + "px"; stick.style.top = st.y - r.height / 2 + "px"; stick.style.bottom = "auto"; stick.classList.add("on"); lean(e);
    try { dom.setPointerCapture(e.pointerId); } catch { /* 離れたあとなら、そのままでよい */ }
  }
  function lean(e) {
    const dx = e.clientX - st.x, dy = e.clientY - st.y, d = Math.hypot(dx, dy), m = d / R, k = d ? Math.min(1, m) * R / d : 0;
    st.run = m > (st.run ? RUN_OFF : RUN_ON);
    knob.style.transform = `translate(${dx * k}px, ${dy * k}px)`; stick.classList.toggle("run", st.run);
    if (m < DEAD) { go(0, 0, false); return; }
    if (!E.Walk.active) E.Glossary.hide();
    const p = Math.min(1, 0.45 + (m - DEAD) / 0.5); // 少し倒すとゆっくり、半分を越えたらふつうの足どり
    go(-dy / d * p, dx / d * p, st.run); if (E.Walk.active) tsukatta("stick");
  }
  function moveTo(e) {
    if (e.pointerType === "mouse") return;
    if (tap && tap.id === e.pointerId && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 9) { tap = null; if (!E.Walk.active) E.Glossary.hide(); }
    if (st?.id === e.pointerId) lean(e);
    else if (lk?.id === e.pointerId) {
      const k = 2.3 / Math.min(window.innerWidth, window.innerHeight); // 画面の短い側いっぱいになぞると、130 度ほど回る
      E.Walk.look((e.clientX - lk.x) * k, (e.clientY - lk.y) * k); lk.x = e.clientX; lk.y = e.clientY;
      tsukatta("look"); E.Walk.setLooking(true);
    }
  }
  function up(e) {
    if (e.pointerType === "mouse") return;
    fingers = Math.max(0, fingers - 1);
    if (st?.id === e.pointerId) drop();
    if (lk?.id === e.pointerId) { lk = null; E.Walk.setLooking(false); }
    if (tap && tap.id === e.pointerId && e.type === "pointerup" && performance.now() - tap.t < 400 && !E.Walk.active) api.tapAt(tap.x, tap.y);
    if (tap?.id === e.pointerId) tap = null;
  }
  function drop() { st = null; E.Walk.setStick(0, 0, false); E.Explore.setStick(0, 0, false); home(); }
  const setUp = (u) => { E.Explore.setUp(E.Walk.active ? 0 : u); E.Walk.setUp(u); }; // 見物か、鳶か
  const release = () => { lk = tap = null; fingers = 0; drop(); setUp(0); E.Walk.setLooking(false); };
  // 丸・見回しを使った：なっているもの（歩く・鳶・馬）ごとに覚えて、両方使ったら一言を消す
  function tsukatta(k) { const n = E.Walk.kind; if (n === "hito") { if (k === "stick" ? usedStick : usedLook) return; if (k === "stick") usedStick = true; else usedLook = true; } else { if (used[n + k]) return; used[n + k] = true; } E.Walk.updateHud(true); }

  E.Touch = {
    get on() { return DEV.on; },
    get _state() { return { stick: st && { ...st }, look: !!lk, fingers }; }, // 確かめ用
    // 歩くときの一言（walk.js の updateHud から）。両方を 1 度ずつ使ったら、もう出さない
    hint() { const n = E.Walk.kind; if (n !== "hito") return used[n + "stick"] && used[n + "look"] ? "" : n === "tobi" ? "左下の丸を倒すと飛ぶ（大きく倒すと速く）。ほかの所をなぞると向きが変わる" : "左下の丸を倒すと走る（大きく倒すと駆ける）。左右に倒すと曲がる";
      return usedStick && usedLook ? "" : usedStick ? "ほかの所をなぞると、見回せます" : usedLook ? "左下の丸を倒すと、歩きます" : "左下の丸を倒すと歩く（大きく倒すと走る）。ほかの所をなぞると見回す"; },
    // api：{ tapAt(x, y)：見物で物をたたいた, walk()：歩き始める, leave()：見物に戻る }
    init(canvas, a) {
      dom = canvas; api = a; stick = $("#stick"); knob = stick.querySelector(".knob"); modeBtn = $("#modeBtn"); modeBox = $("#naruMode");
      dom.addEventListener("pointerdown", down); dom.addEventListener("pointermove", moveTo);
      for (const k of ["pointerup", "pointercancel"]) dom.addEventListener(k, up);
      for (const k of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) dom.parentElement.addEventListener(k, first, true);
      // 上へ・下へ（見物）：押しているあいだ動く
      for (const b of document.querySelectorAll("#joge button")) {
        const off = () => { b.classList.remove("on"); setUp(0); };
        b.addEventListener("pointerdown", (e) => { e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch { /* 離れたあとなら、そのままでよい */ } b.classList.add("on"); E.Glossary.hide(); setUp(+b.dataset.joge); });
        for (const k of ["pointerup", "pointercancel", "lostpointercapture"]) b.addEventListener(k, off);
        b.addEventListener("contextmenu", (e) => e.preventDefault());
      }
      dom.addEventListener("contextmenu", (e) => { if (DEV.on) e.preventDefault(); }); // 長く押しても、一覧を出さない
      window.addEventListener("blur", release); document.addEventListener("visibilitychange", () => { if (document.hidden) release(); });
      window.addEventListener("resize", () => { R = stick.offsetWidth ? stick.offsetWidth * 0.46 : R; if (st || lk) release(); }); // 向きを変えたら、指を離したことにする
      modeBtn.addEventListener("click", () => { E.Walk.active ? api.leave() : api.walk(); });
      new ResizeObserver(() => { modeBox.style.marginLeft = modeBtn.offsetWidth ? modeBtn.offsetWidth + 6 + "px" : ""; }).observe(modeBtn); // 鳶・馬のボタンは、そのとなりに（板をたたんで出たとき・言葉が変わったときも）
      // 画面いっぱいに（できる機械だけ。iPhone はできないので出さない）
      const full = $("#fullBtn"); full.addEventListener("click", () => { document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}); });
      document.addEventListener("fullscreenchange", () => { full.classList.toggle("on", !!document.fullscreenElement); });
      const cred = $("#creditMini"); cred.addEventListener("click", () => document.body.classList.toggle("credOpen"));
      const pc = { help: $("#opHelp").innerHTML, link: $("#opHelpBtn").textContent, map: $("#bigmap .head span").textContent, close: $("#bigmap .close").textContent };
      DEV.onChange((on) => { // 指とマウスで、説明の言葉をかえる
        full.hidden = !(on && document.fullscreenEnabled);
        $("#opHelp").innerHTML = on ? "<b>見物</b>：左下の丸を倒すと、その向きへ飛ぶ（丸の外まで倒すと速く）。右下の「上へ」「下へ」を押しているあいだ、上がる・下がる。ほかの所を 1 本指でなぞると回る。2 本指でつまむと近づく・離れる、2 本指でずらすと動く。物を軽くたたくと、用語の説明が出る<br><b>地図</b>：右上の地図を押す。押した所へ飛ぶか、そこを歩くかは、地図の上で選ぶ<br><b>歩く</b>：左上の「歩く」を押す。左下の丸を行きたい向きへ倒すと歩く。丸の外まで倒すと走る。ほかの所をなぞると見回す<br><b>鳶・馬</b>：左上の「鳶」「馬」を押す。鳶は、左下の丸を倒した向きへ飛び、「上へ」「下へ」で上がる・下がる。屋根や木に近づいて印が出たら「とまる」、もう一度押すと飛び立つ。馬は、左下の丸を上に倒すと走り、丸の外まで倒すと駆け、左右に倒すと曲がる。「見る所」で、うしろから・目の高さなどを替える<br><b>町の出口・渡し場</b>：札が出たら、赤い所を押して進む" : pc.help;
        $("#opHelpBtn").textContent = on ? "操作の説明" : pc.link;
        $("#bigmap .head span").textContent = on ? "" : pc.map; $("#bigmap .close").textContent = on ? "閉じる" : pc.close;
        if (E.controls) E.controls.screenSpacePanning = !on; // 2 本指でずらすと、地面にそって動く（PC の右ドラッグは前のまま）
        if (!on) release(); if (E.Walk.active) E.Walk.updateHud(true); });
    },
    // 毎コマ：歩いているかどうかが変わったとき
    update(walking) {
      if (walking === was) return; was = walking;
      if (st) release(); lk = null; tap = null; setUp(0);
      modeBtn.textContent = walking ? "見物に戻る" : "歩く";
      R = stick.offsetWidth ? stick.offsetWidth * 0.46 : R;
    },
  };
})();
