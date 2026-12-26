// 見て回る（4.6-02。2026-11-22 ユーザーの要望「町全体を俯瞰で見つつ、町の中を見て回る道具」）。
// ・右上の小さな地図を押す（または M キー）：場面全体の地図を、小さな地図の所から広げて大きく出す（8.10-03。前は「地図（M）」の押しボタン）。押した所へ、斜め上からの視点で飛ぶ。Shift を押しながらなら、そこに立って歩き出す
// ・H：操作の説明を出す・消す。F3：重さの数を出す・消す（8.10-04。いつもは出さない。確かめ用の ,lite・,tri・,stats のときは出す）
// ・俯瞰（歩いていないとき）：W・A・S・D／矢印で視点を前後左右に動かす（見ている向きのまま、地面と平行に）。Shift で速く、E・Q で上・下
//   スマホ・タブレットでは、左下の丸と「上へ」「下へ」で同じ動きをする（touch.js から setStick・setUp。2026-12-26）
// 地図の下地は、右上の小さな地図（minimap.js）と同じもの（区画・堀川・道・橋）を使う
(function () {
  const E = window.EDO3D;
  let camera, controls, onWalk, aruku = false, box, cv, ctx, base, scale = 1, ox = 0, oy = 0;
  const keys = new Set(), yubi = { f: 0, r: 0, u: 0, fast: false }; // yubi：指の丸の倒し具合（前・右。長さは 1 まで）と、上へ（1）・下へ（-1）
  const KEYMAP = { KeyW: "f", ArrowUp: "f", KeyS: "b", ArrowDown: "b", KeyA: "l", ArrowLeft: "l", KeyD: "r", ArrowRight: "r", KeyE: "u", KeyQ: "d" }; // 上へ・下へは、鳶・Godot 版と同じ向き（7.9-04。前は逆だった）

  // 印 p のそばで、ほかと重ならない札の置き場所 [x, y, 幅, 高さ] をさがす（Godot の chizu.gd の _okidokoro と同じ順）。なければ null
  function place([px, py], [w, h], used, W, H) {
    for (let i = 0; i < 12; i++) { const g = i * 16;
      for (const [dx, dy] of [[9, -h / 2 - g], [9, -h / 2 + g], [-9 - w, -h / 2 - g], [-9 - w, -h / 2 + g], [-w / 2, -9 - h - g], [-w / 2, 9 + g], [9 + g, -9 - h - g * 0.5], [-9 - w - g, 9 + g * 0.5]]) {
        const x = px + dx, y = py + dy; if (x < 2 || y < 2 || x + w > W - 2 || y + h > H - 2) continue;
        if (!used.some((u) => x < u[0] + u[2] && x + w > u[0] && y < u[1] + u[3] && y + h > u[1])) return [x, y, w, h];
      } }
    return null;
  }

  function draw() {
    const B = E.bounds, W = parseFloat(cv.style.width), H = parseFloat(cv.style.height);
    ctx.setTransform(cv.width / W, 0, 0, cv.height / H, 0, 0); // 細かい画面でも字がぼけないように、画面の細かさで描く
    ctx.fillStyle = "#e9dfc8"; ctx.fillRect(0, 0, W, H);
    scale = Math.min(W / base.width, H / base.height); ox = (W - base.width * scale) / 2; oy = (H - base.height * scale) / 2;
    ctx.drawImage(base, ox, oy, base.width * scale, base.height * scale);
    const PPM = E.Minimap.PPM, at = (vx, vz) => [ox + (vx - B.minX) * PPM * scale, oy + (vz - B.minZ) * PPM * scale];
    // 視点のボタンの所（場面の views）に小さな印と名。名は、ほかの名・印と重ならない所をさがして置き、印から離れたら細い線でつなぐ（7.5-03。前は重なって読めない町があった）
    ctx.font = '13px "Yu Gothic UI", "Hiragino Sans", sans-serif'; ctx.textAlign = "left"; ctx.textBaseline = "alphabetic";
    const vs = (window.EDO_DATA?.scene?.views || []).filter((v) => v.to).map((v) => ({ t: v.label, p: at(...E.toLocal(...v.to)) }));
    const used = vs.map((v) => [v.p[0] - 5, v.p[1] - 5, 10, 10]);
    for (const v of vs) { const r = place(v.p, [Math.ceil(ctx.measureText(v.t).width) + 8, 18], used, W, H); v.r = r; if (r) used.push(r); }
    ctx.lineWidth = 1;
    for (const { p, r } of vs) if (r) { const ex = Math.max(r[0], Math.min(r[0] + r[2], p[0])), ey = Math.max(r[1], Math.min(r[1] + r[3], p[1]));
      if (Math.hypot(ex - p[0], ey - p[1]) > 12) { ctx.strokeStyle = "rgba(43,38,32,0.7)"; ctx.beginPath(); ctx.moveTo(...p); ctx.lineTo(ex, ey); ctx.stroke(); } }
    for (const { t, p, r } of vs) { ctx.fillStyle = "#3a5a7a"; ctx.strokeStyle = "#fffaf0"; ctx.beginPath(); ctx.arc(...p, 4.5, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      if (r) { ctx.fillStyle = "rgba(255,250,240,0.92)"; ctx.fillRect(...r); ctx.fillStyle = "#2b2620"; ctx.fillText(t, r[0] + 4, r[1] + 13.5); } }
    // 今いる所（見ている所）と、見ている向き
    const p = E.Walk.active ? camera.position : controls.target, [x, y] = at(p.x, p.z);
    const d = new THREE.Vector3(); camera.getWorldDirection(d); const a = Math.atan2(d.x, -d.z);
    ctx.save(); ctx.translate(x, y); ctx.rotate(a); ctx.fillStyle = "#b03a2e"; ctx.beginPath(); ctx.moveTo(0, -12); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7); ctx.closePath(); ctx.lineWidth = 3; ctx.strokeStyle = "#fffaf0"; ctx.stroke(); ctx.fill(); ctx.restore();
  }
  function pick(e) {
    const r = cv.getBoundingClientRect(), mx = ((e.clientX - r.left) / r.width) * parseFloat(cv.style.width), my = ((e.clientY - r.top) / r.height) * parseFloat(cv.style.height), B = E.bounds, PPM = E.Minimap.PPM;
    const x = (mx - ox) / scale / PPM + B.minX, z = (my - oy) / scale / PPM + B.minZ;
    if (x < B.minX || x > B.maxX || z < B.minZ || z > B.maxZ) return;
    box.hidden = true; if (E.Walk.active && E.Walk.kind === "tobi" && !e.shiftKey && !(E.Touch?.on && aruku)) { E.Glossary.hide(); tobuTo(x, z); return; } // 鳶のときは、鳶のまま、押した所の手前の空へ
    if ((e.shiftKey || (E.Touch?.on && aruku)) && onWalk([x, z]) !== false) return; // そばに立てる所がなければ、飛ぶ
    flyTo(x, z);
  }
  const mukou = () => { const d = new THREE.Vector3(); camera.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-6) d.set(0, 0, -1); return d.normalize(); };
  // 鳶になって、(x, z) の 70m 手前・高さ 45m の空から、そこを見る（向きは今のまま。d で向きを決める）
  function tobuTo(x, z, d = mukou()) { E.Walk.tobu([x - d.x * 70, E.elevLocal(x, z) + 45, z - d.z * 70], Math.atan2(-d.x, -d.z), -0.5); }
  function flyTo(x, z) {
    E.Glossary.hide(); // 歩いていたときの札を残さない
    // 斜め上から：今の見る向きを保って、押した所を 70m 手前・高さ 45m から見る
    E.Walk.exit();
    const d = new THREE.Vector3(); camera.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-6) d.set(0, 0, -1); d.normalize();
    const gy = E.elevLocal(x, z);
    controls.target.set(x, gy, z); camera.position.set(x - d.x * 70, gy + 45, z - d.z * 70); controls.update();
    document.querySelectorAll("[data-view]").forEach((b) => b.classList.remove("on"));
  }
  E.Explore = {
    setStick(f, r, fast) { yubi.f = f; yubi.r = r; yubi.fast = fast; },
    setUp(u) { yubi.u = u; },
    tobuTo, flyTo, // 歩くのをやめて、その所を斜め上から見る（指の「見物に戻る」。touch.js）
    init(cam, ctl, walkAt) {
      camera = cam; controls = ctl; onWalk = walkAt;
      box = document.getElementById("bigmap"); cv = box.querySelector("canvas"); ctx = cv.getContext("2d");
      const mini = document.getElementById("minimap");
      // 指のとき：Shift のかわりに、飛ぶか歩くかを地図の上で選ぶ。歩いている途中で開いたら「歩く」から
      const setAruku = (v) => { aruku = v; box.querySelectorAll("[data-map]").forEach((b) => b.classList.toggle("on", (b.dataset.map === "aruku") === v)); };
      box.querySelectorAll("[data-map]").forEach((b) => b.addEventListener("click", () => setAruku(b.dataset.map === "aruku")));
      const open = () => { base = E.Minimap.base(); const s = Math.min((window.innerWidth * 0.94 - 14) / base.width, (window.innerHeight * 0.96 - (!E.Touch?.on ? 78 : window.EDO_DEV.small && !window.EDO_DEV.tate ? 62 : 108)) / base.height), w = Math.round(base.width * s), h = Math.round(base.height * s), dpr = Math.min(2, window.devicePixelRatio || 1); // 画面の縦と横の両方に収まるいちばん大きな形（前は、横に長い町でも縦の長さに合わせていて小さかった。7.5-03）
        cv.style.width = w + "px"; cv.style.height = h + "px"; cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr); box.querySelector("b").textContent = window.EDO_DATA?.scene?.title || "江戸の町"; box.hidden = false; setAruku(E.Walk.foot); draw();
        if (document.pointerLockElement) document.exitPointerLock(); // 歩いていて見回しているときは、マウスを放して地図を押せるように
        // 右上の小さな地図の所から、広げながらまん中へ（0.2 秒）
        const m = mini.getBoundingClientRect(), b = box.getBoundingClientRect(), dx = m.left + m.width / 2 - (b.left + b.width / 2), dy = m.top + m.height / 2 - (b.top + b.height / 2), k = m.width / Math.max(b.width, b.height);
        box.animate([{ transform: `translate(-50%, -50%) translate(${dx}px, ${dy}px) scale(${k})`, opacity: 0.3 }, { transform: "translate(-50%, -50%)", opacity: 1 }], { duration: 200, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" }); };
      mini.addEventListener("click", open);
      // 操作の説明（H）と重さの数（F3）
      const help = document.getElementById("opHelp"), stats = document.getElementById("stats");
      if (/,(lite|tri|stats)\b/.test(location.hash)) stats.hidden = false;
      if (location.hash.includes(",help")) help.hidden = false; // 確かめ用：URL の末尾に ,help で操作の説明を開いた画面を撮る
      document.getElementById("opHelpBtn").addEventListener("click", (e) => { e.preventDefault(); help.hidden = !help.hidden; });
      box.querySelector(".close").addEventListener("click", () => { box.hidden = true; });
      cv.addEventListener("click", pick);
      const onKey = (e) => {
        if (e.target.tagName === "INPUT") return;
        if (e.type === "keydown" && e.code === "KeyM") { box.hidden ? open() : (box.hidden = true); return; }
        if (e.type === "keydown" && e.code === "KeyH") { help.hidden = !help.hidden; return; }
        if (e.type === "keydown" && e.code === "F3") { e.preventDefault(); stats.hidden = !stats.hidden; return; }
        if (e.type === "keydown" && e.code === "Escape" && !box.hidden) { box.hidden = true; return; }
        if (E.Walk.active || !box.hidden) { keys.clear(); return; }
        if (e.code in KEYMAP) { (e.type === "keydown" ? keys.add : keys.delete).call(keys, KEYMAP[e.code]); e.preventDefault(); }
        if (e.key === "Shift") (e.type === "keydown" ? keys.add : keys.delete).call(keys, "fast");
      };
      window.addEventListener("keydown", onKey); window.addEventListener("keyup", onKey);
      window.addEventListener("blur", () => keys.clear());
      if (location.hash.includes(",map")) setTimeout(open, 500); // 確かめ用：URL の末尾に ,map で地図を開いた画面を撮る
    },
    // 俯瞰のとき毎コマ：押しているキーの向きへ、視点（カメラと見ている所）をいっしょに動かす。速さは高さに合わせる（低いと遅く、高いと速く）
    update(dt) {
      if (E.Walk.active || !(keys.size || yubi.f || yubi.r || yubi.u)) return;
      const d = new THREE.Vector3(); camera.getWorldDirection(d); d.y = 0; if (d.lengthSq() < 1e-6) return; d.normalize();
      const r = new THREE.Vector3(-d.z, 0, d.x), h = Math.max(5, camera.position.y - E.elevLocal(camera.position.x, camera.position.z));
      const sp = Math.min(400, 8 + h * 1.2) * (keys.has("fast") || yubi.fast ? 3 : 1) * dt, m = new THREE.Vector3();
      if (keys.has("f")) m.add(d); if (keys.has("b")) m.sub(d); if (keys.has("r")) m.add(r); if (keys.has("l")) m.sub(r);
      m.addScaledVector(d, yubi.f).addScaledVector(r, yubi.r); m.multiplyScalar(sp / Math.max(1, m.length())); // 斜めでも速さは同じ。丸を少し倒したときは、ゆっくり
      if (keys.has("u")) m.y += sp * 0.6; if (keys.has("d")) m.y -= sp * 0.6; m.y += sp * 0.6 * yubi.u;
      if (m.y > 0 && h > 1200) m.y = 0; // これより高いと、霞で町が見えない
      const B = E.bounds, t = controls.target;
      const nx = Math.max(B.minX, Math.min(B.maxX, t.x + m.x)), nz = Math.max(B.minZ, Math.min(B.maxZ, t.z + m.z)); m.x = nx - t.x; m.z = nz - t.z;
      if (camera.position.y + m.y < E.elevLocal(camera.position.x, camera.position.z) + 3) m.y = 0;
      camera.position.add(m); t.add(m); t.y = E.elevLocal(t.x, t.z);
    },
  };
})();
