// 用語解説（3.7）。見ている物（歩くときは画面の中央、見物のときはマウスの先）が何かを調べ、
// 用語辞書（data/edo/glossary.json ← research/用語候補.md）の説明を画面に出す。
// 町は材質ごとに1つの形にまとめて描いているので、形からは「どの建物か」が分からない。
// そこで、目の位置から見る向きへ少しずつ進み、その点にあるものを町のデータ（建物・施設・人・塀・橋・木）から探す。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const TERMS = new Map((D.glossary?.terms || []).map((t) => [t.term, t]));
  const CELL = 8, grid = new Map(); // 町のデータを 8m 升目に分けておく
  const gk = (x, z) => Math.floor(x / CELL) * 100003 + Math.floor(z / CELL);
  const addItem = (it, xs, zs) => { // 物が広がる範囲の升目すべてに入れる
    for (let i = Math.floor(Math.min(...xs) / CELL); i <= Math.floor(Math.max(...xs) / CELL); i++)
      for (let j = Math.floor(Math.min(...zs) / CELL); j <= Math.floor(Math.max(...zs) / CELL); j++) { const k = i * 100003 + j; (grid.get(k) || grid.set(k, []).get(k)).push(it); }
  };
  const pip = (p, q) => { let c = false; for (let i = 0, j = q.length - 1; i < q.length; j = i++) { const a = q[i], b = q[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
  const segD = (p, a, b) => { const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]); };

  // 建物の種類 → 用語
  const buildingTerm = (p) => {
    if (p.shop_name && TERMS.has(p.shop_name)) return { term: p.shop_name, sub: "表店" };
    if (p.term && TERMS.has(p.term)) return { term: p.term, name: p.shop_name }; // 名物の店（大森の麦わら細工・和中散など。shuku.meibutsu）
    if (p.trade === "問屋場") return { term: "問屋場", name: p.shop_name };
    if (p.trade === "旅籠") return { term: "旅籠", name: p.shop_name };
    if (p.trade === "茶屋") return { term: "茶屋", name: p.shop_name }; // 名の分かっている茶屋（川崎宿の万年屋など。shuku.sites の shop）。Godot の名物の店（tools/meibutsu.gd。8.13）が名で探す
    if (p.kind === "nagaya") return { term: "裏長屋", sub: "九尺二間" };
    if (p.kind === "dozo") return { term: "土蔵", sub: p.facing === "water" ? "河岸" : null };
    if (p.facade === "nurigome") return { term: "土蔵造り（塗籠）" };
    if (p.facade === "koshi") return { term: "格子", sub: "町家" };
    return { term: "見世", sub: p.stories === "zushi2" ? "厨子二階" : "表店", shop: p.shop_name };
  };
  const HEIGHT = { "1": 3.3, zushi2: 4.9, "2": 6.0 };
  // 屋根の棟：[床からの高さ, 正面から棟までの奥行]（machiya.js・ie_kit.js の作り方と同じ。前は壁の高さ＋1.8m で、茅葺きの急な屋根より 2m 以上低かった。Godot の鳶が屋根をよける・とまるのに使う。7.9-05）
  const mune = (p, F, Dp) => {
    if (p.kind === "nagaya") return [2.5 + 0.38 * Dp / 2 + 0.2, Dp / 2];
    if (p.kind === "dozo") return [5.4 + 0.55 * Dp / 2 + 0.45, Dp / 2];
    if (p.buke) return [3.6 + (p.roof === "kaya" ? 0.75 : 0.45) * Dp / 2 + 0.3, Dp / 2];
    const d = Math.min(Dp, Math.max(6, Math.min(9, Dp * 0.6))), nuri = p.facade === "nurigome"; // 主屋の奥行（それより奥は低い下屋）
    return [(HEIGHT[p.stories] || 3.3) + (nuri ? 0.5 : p.roof === "kaya" ? 0.85 : 0.42) * d / 2 + (nuri ? 0.5 : 0.3), d / 2];
  };

  function build() {
    for (const f of D.buildings.features) {
      const q = f.geometry.coordinates[0].slice(0, 4).map((c) => E.toLocal(...c)), p = f.properties;
      const h = q.map((c) => E.elevLocal(...c)), yuka = Math.max(h[0], h[1], Math.max(...h) - 0.6); // 床の高さ（town.js の placeMatrixOf と同じ）
      const [mh, md] = mune(p, Math.hypot(q[1][0] - q[0][0], q[1][1] - q[0][1]), Math.hypot(q[3][0] - q[0][0], q[3][1] - q[0][1]));
      addItem({ type: "bld", q, top: yuka - h[0] + mh, mune: md, y: h[0], info: buildingTerm(p) }, q.map((v) => v[0]), q.map((v) => v[1]));
    }
    const FAC = { kido: ["木戸", 3.6, 9], jishinban: ["自身番", 3.5, 2], hinaichi: ["雛市", 3, 1.6], ido: ["井戸", 2.4, 0.8], rojikido: ["路地木戸", 2.5, 1.1], kosatsu: ["高札場", 5.5, 3.2] };
    for (const f of D.facilities.features) {
      const k = f.properties.kind, d0 = FAC[k] || E.Facilities.gloss[k]?.(f.properties); if (!d0) continue; // 宿場の部品（shuku.js）は [用語, 高さ, 半径, 中心の奥へのずれ, 名前, 横（道から見て左）へのずれ]
      // 1つの施設から何か所も札を出すときは、その配列の配列（遊行寺の本堂・門など。2026-11-28）
      for (const d of Array.isArray(d0[0]) ? d0 : [d0]) {
      let [x, z] = E.toLocal(...f.geometry.coordinates); const r = k === "kido" ? (f.properties.span_m || 9) / 2 : d[2];
      if (d[3] || d[5]) { const rot = -(f.properties.bearing || 0) * Math.PI / 180, dz = d[3] || 0, dx = d[5] || 0; x += dz * Math.sin(rot) + dx * Math.cos(rot); z += dz * Math.cos(rot) - dx * Math.sin(rot); }
      if (k === "kido" || k === "rojikido") { // 木戸は通りを横切る線（向きは bearing。置き方は town.js と同じ）
        const rot = -(f.properties.bearing || 0) * Math.PI / 180, w = k === "kido" ? r : (f.properties.span_m || 1.8) / 2 + 0.2;
        const a2 = [x - w * Math.cos(rot), z + w * Math.sin(rot)], b2 = [x + w * Math.cos(rot), z - w * Math.sin(rot)];
        addItem({ type: "line", a: a2, b: b2, top: d[1], y: E.elevLocal(x, z), info: { term: d[0] } }, [a2[0], b2[0]], [a2[1], b2[1]]); continue;
      }
      // fuda（札の文。渡し場の川高札）があれば、名前と札の文をカードに出す
      const fuda = f.properties.fuda ? f.properties.fuda.map((c) => c.replace(/^[s　]+/, "")).join(" ") : null;
      addItem({ type: "fac", x, z, r, kind: k, top: d[1] + (f.properties.hinomi ? 6 : 0), y: E.elevLocal(x, z), info: { term: d[0], sub: f.properties.hinomi ? "火の見梯子" : null, name: d[4] || (fuda ? f.properties.name : null), text: fuda ? "札の文：" + fuda : null } }, [x - r, x + r], [z - r, z + r]);
      }
    }
    for (const f of D.marks.features) { const [x, z] = E.toLocal(...f.geometry.coordinates); addItem({ type: "fac", x, z, r: 1.5, top: 2.4, y: E.elevLocal(x, z), info: { term: "稲荷" } }, [x - 2, x + 2], [z - 3, z + 2]); }
    for (const f of D.fences?.features || []) {
      const c = f.geometry.coordinates.map((v) => E.toLocal(...v));
      const neri = f.properties.kind === "neribei"; // 練塀（武家屋敷・寺の塀）
      if (f.properties.kind === "kabuki") { const [x, z] = c[0]; addItem({ type: "line", a: c[0], b: c.at(-1), top: 2.9, y: E.elevLocal(x, z), info: { term: "冠木門" } }, [c[0][0], c.at(-1)[0]], [c[0][1], c.at(-1)[1]]); continue; } // 冠木門（城下の武家屋敷。2026-11-27）
      for (let i = 0; i < c.length - 1; i++) addItem({ type: "line", a: c[i], b: c[i + 1], top: neri ? 2.6 : 1.9, y: E.elevLocal(...c[i]), info: { term: neri ? "練塀" : "板塀" } }, [c[i][0], c[i + 1][0]], [c[i][1], c[i + 1][1]]);
    }
    for (const d of E.bridgeDecks || []) { // d.term・d.name：池の太鼓橋（castle.js）
      const n = Math.ceil(d.L / 6), name = D.bridges.features.find((f) => f.properties.name && Math.hypot(E.toLocal(...f.geometry.coordinates[0])[0] - d.A[0], E.toLocal(...f.geometry.coordinates[0])[1] - d.A[1]) < d.L)?.properties.name;
      for (let i = 0; i <= n; i++) { const x = d.A[0] + d.ux * d.L * (i / n), z = d.A[1] + d.uz * d.L * (i / n);
        addItem({ type: "fac", x, z, r: d.w / 2 + 0.5, top: 1.5, y: d.yAt(i / n), bridge: true, info: { term: d.term || (name === "日本橋" ? "日本橋" : "橋"), name: d.name || name } }, [x - d.w, x + d.w], [z - d.w, z + d.w]); }
    }
    for (const g of E.Kaido?.glossaryItems || []) addItem(g.it, g.xs, g.zs); // 道中の物（松並木・一里塚・農家）
    for (const t of E.Season?.treeSpots || []) addItem({ type: "fac", x: t.x, z: t.z, r: 1.6 * t.s, top: 6 * t.s, y: E.elevLocal(t.x, t.z), info: { term: t.kind === "yanagi" ? "柳" : t.kind === "sakura" ? "桜" : "松" } }, [t.x - 2, t.x + 2], [t.z - 2, t.z + 2]);
  }

  // 点 (x, y, z) にある物
  function at(x, y, z) {
    const person = E.People?.pick(x, y, z); if (person) return person;
    const boat = E.Boats?.pick(x, y, z); if (boat) return boat;
    for (const it of grid.get(gk(x, z)) || []) {
      if (y < it.y - 0.5 || y > it.y + it.top || (it.when && !it.when())) continue; // when：季節で出す物（仮橋。kachi.js）
      if (it.type === "bld" && pip([x, z], it.q)) return it.info;
      if (it.type === "fac" && Math.hypot(x - it.x, z - it.z) < it.r) return it.info;
      if (it.type === "line" && segD([x, z], it.a, it.b) < 0.3) return it.info;
    }
    return null;
  }
  // 目 o から向き d へ進み、最初に当たった物（地面より下に出たら終わり）
  function pick(o, d, maxT) {
    for (let t = 0.6; t < maxT; t += t < 15 ? 0.25 : t * 0.02) {
      const x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      const hit = at(x, y, z); if (hit) return hit;
      // 水の上は水面まで進む（舟を拾えるように）。水面か、水ぎわの石垣に当たったら「河岸」
      const wet = E.isWaterAt(x, z);
      if (wet ? y < E.WATER_LEVEL - 0.6 : y < E.Walk.groundY(x, z) - 0.05) return wet || E.isWaterAt(x - d.x, z - d.z) ? { term: "河岸" } : null;
    }
    return null;
  }

  let card = null, enabled = true, last = 0, lastKey = "";

  // 用語辞書の一覧（左のメニューの「用語辞書」ボタン）。分類ごとに並べ、絞り込みもできる
  function openList(panel) {
    const list = panel.querySelector(".list"), detail = panel.querySelector(".detail"), q = panel.querySelector("input");
    const show = (t) => { detail.innerHTML = ""; const h = document.createElement("h3"); h.textContent = t.term; const y = document.createElement("div"); y.className = "yomi"; y.textContent = `${t.yomi || ""}　〔${t.cat || ""}〕`;
      const p = document.createElement("p"); p.textContent = t.desc || "（説明はまだありません）"; detail.append(h, y, p); };
    const render = () => {
      const key = q.value.trim(); list.innerHTML = "";
      const groups = new Map();
      for (const t of TERMS.values()) { if (key && !(t.term + (t.yomi || "") + (t.desc || "")).includes(key)) continue; (groups.get(t.cat || "その他") || groups.set(t.cat || "その他", []).get(t.cat || "その他")).push(t); }
      for (const [cat, ts] of [...groups.entries()].sort()) {
        const h = document.createElement("div"); h.className = "cat"; h.textContent = cat; list.append(h);
        for (const t of ts.sort((a, b) => (a.yomi || a.term).localeCompare(b.yomi || b.term, "ja"))) {
          const b = document.createElement("button"); b.textContent = t.term; b.addEventListener("click", () => { list.querySelectorAll("button").forEach((x) => x.classList.remove("on")); b.classList.add("on"); show(t); }); list.append(b);
        }
      }
    };
    q.oninput = render; render(); panel.hidden = false;
    if (document.pointerLockElement) document.exitPointerLock(); // 歩いている最中でも、マウスで一覧を操作できるように
    if (!E.Touch?.on) q.focus(); // 指の画面では、字を打つ盤が勝手に出ないように
  }
  E.Glossary = {
    init(el, panel) {
      card = el; build();
      if (panel) { panel.querySelector(".close").addEventListener("click", () => { panel.hidden = true; });
        window.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) panel.hidden = true; }); this.panel = panel; }
    },
    // 指でたたいた所の物（touch.js）。何もなければ札を消す
    tap(o, d) { last = 0; lastKey = ""; if (card) card.hidden = true; this.update(o, d, false); },
    hide() { lastKey = ""; if (card) card.hidden = true; },
    openList() { if (this.panel) openList(this.panel); },
    // Godot へ書き出す（tools/godot/export_yogo.js。6.6-07）：升目に入れた物を1つずつ（同じ物は1回）。when（季節で出す物）は返さず、印 kachi を付ける
    _godot() { const seen = new Set(), out = []; for (const l of grid.values()) for (const it of l) { if (seen.has(it)) continue; seen.add(it); out.push(it); } return out; },
    // 鳶（naru_tobi.js）：(x, z) の升目に入っている物と、升目の大きさ
    items: (x, z) => grid.get(gk(x, z)), CELL,
    set enabled(v) { enabled = v; if (!v) card.hidden = true; },
    get enabled() { return enabled; },
    // 1秒に8回まで。o＝目の位置、d＝見る向き（単位ベクトル）
    update(o, d, walking) {
      if (!card || !enabled) return;
      const now = performance.now(); if (now - last < 125) return; last = now;
      const hit = pick(o, d, walking === true ? 14 : walking || 400), /* 数を渡せば、その遠さまで（鳶） */ t = hit && TERMS.get(hit.term);
      const key = t ? t.term + (hit.name || "") : "";
      if (key === lastKey) return; lastKey = key;
      if (!t) { card.hidden = true; return; }
      const sub = hit.sub && TERMS.get(hit.sub);
      card.querySelector(".term").textContent = hit.name && hit.name !== t.term ? `${hit.name}（${t.term}）` : t.term;
      card.querySelector(".yomi").textContent = t.yomi || "";
      card.querySelector(".desc").textContent = t.desc || "";
      // 宿場ごとの一言（その宿の旅籠の軒数・本陣の名など。場面のデータ scene.shuku.notes）
      const note = D.scene?.shuku?.notes?.[t.term];
      card.querySelector(".sub").textContent = hit.text || (sub ? `${sub.term}：${sub.desc}` : note || "");
      card.hidden = false;
    },
  };
})();
