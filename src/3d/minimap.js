// 画面右上の小さな地図（3.1）。北が上。まわり約260m を表示し、現在地と向きを朱の矢印で示す。
// 町の地図（区画・道・堀川・橋）は最初に1度だけ描いておき、毎回はその一部を切り出して写す。
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  const PPM = window.EDO_DEV?.light ? 0.8 : 1.2;    // 下地の細かさ（1mあたりの画素）。スマホ・タブレットでは粗く（7.5-01）
  const VIEW = 260;   // 表示する範囲（m）
  let base = null, cv = null, ctx = null, last = 0, nameEl = null;

  // 下地：切絵図の色づかいにならい、道は白、町人地は薄墨、堀・川は藍、橋は茶
  function drawBase() {
    const B = E.bounds, W = B.maxX - B.minX, H = B.maxZ - B.minZ;
    const c = document.createElement("canvas"); c.width = Math.ceil(W * PPM); c.height = Math.ceil(H * PPM);
    const g = c.getContext("2d"), px = (v) => { const [x, z] = E.toLocal(...v); return [(x - B.minX) * PPM, (z - B.minZ) * PPM]; };
    const poly = (coords) => { g.beginPath(); for (const ring of coords) ring.forEach((v, i) => { const [x, y] = px(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.fill("evenodd"); };
    const each = (fc, fn) => { for (const f of fc.features) (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.type === "MultiPolygon" ? f.geometry.coordinates : [f.geometry.coordinates]).forEach((c2) => fn(c2, f)); };
    g.fillStyle = "#e9dfc8"; g.fillRect(0, 0, c.width, c.height);
    E.Kaido?.paintMap(g, PPM); // 道中の場面：土地利用を淡く
    g.fillStyle = "#c9bea4"; each(D.blocks, poly);
    E.Kaido?.paintMizu(g, PPM); // 池・沼・城の堀
    g.fillStyle = "#5f86a6"; each(D.water_full, poly);
    g.lineCap = "round"; g.lineJoin = "round";
    for (const f of D.roads.features) {
      g.strokeStyle = f.properties.grade === "main" ? "#fbf6ea" : "#f1e9d6"; g.lineWidth = Math.max(1.5, f.properties.width_m * PPM);
      g.beginPath(); f.geometry.coordinates.forEach((v, i) => { const [x, y] = px(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke();
    }
    g.strokeStyle = "#8a6a48"; g.lineWidth = 4;
    for (const f of D.bridges.features) { g.beginPath(); f.geometry.coordinates.forEach((v, i) => { const [x, y] = px(v); i ? g.lineTo(x, y) : g.moveTo(x, y); }); g.stroke(); }
    return c;
  }

  E.Minimap = {
    PPM,
    init(canvas) {
      cv = canvas; ctx = cv.getContext("2d"); base = drawBase(); nameEl = document.querySelector("#mapName span");
    },
    base() { return base || (base = drawBase()); }, // 見て回る（explore.js）の大きな地図の下地
    // 現在地 (x, z) と向き yaw（北＝-z を 0 とし、時計回り）を写す。1秒に10回まで
    update(x, z, heading, label) {
      if (!ctx) return;
      const now = performance.now(); if (now - last < 100) return; last = now;
      const B = E.bounds, S = cv.width, half = (VIEW / 2) * PPM, sx = (x - B.minX) * PPM - half, sy = (z - B.minZ) * PPM - half;
      ctx.fillStyle = "#e9dfc8"; ctx.fillRect(0, 0, S, S);
      ctx.drawImage(base, sx, sy, half * 2, half * 2, 0, 0, S, S);
      // 現在地の矢印
      ctx.save(); ctx.translate(S / 2, S / 2); ctx.rotate(heading);
      ctx.fillStyle = "#a8322d"; ctx.strokeStyle = "#fff8ec"; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3.5); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.restore();
      // 方位と町名（町名は丸の外の札に。view3d.html の #mapName）
      ctx.fillStyle = "#2b2620"; ctx.font = "600 12px 'Yu Mincho', serif"; ctx.textAlign = "center"; ctx.fillText("北", S / 2, 13);
      if (nameEl && nameEl.textContent !== (label || "")) nameEl.textContent = label || "";
    },
  };
})();
