// 境内・屋敷のわきの急な斜面（崖）の草と藪（4.2-04）。高台の寺社や屋敷のまわりは、山の地形をけずって平らにしてあるので、縁の外が急な斜面になる。
//   paint：急な斜面の地面を草の色に塗る（切絵図の町の場面。土の色のままだと、むき出しの崖に見えた。道中・宿場の場面は、もとから野の色）
//   build：敷地のまわり RING m の急な斜面に、藪（低い葉の塊）と低い木を植える。家・塀・道・ほかの敷地・水のある所には植えない。
//     江戸の町（寺・屋敷が崖にすき間なく並ぶ所）だけ。道中・宿場の場面（野山の中の寺社）には植えない（草の山に藪だけが点々と見えて変だった。2026-11-25 ユーザーの指摘）
// 草・藪・木の場所は創作（江戸の崖は、竹や雑木の茂る斜面が多かった、という一般の知識から）。石垣は shuku.js の塀（wallBase）
(function () {
  const E = window.EDO3D, D = window.EDO_DATA, B = E.bounds;
  const W = Math.ceil(B.maxX - B.minX), H = Math.ceil(B.maxZ - B.minZ), RING = 11, SITE = { tera: [30, 40], jinja: [14, 30], honjin: [24, 40], iori: [16, 18] };
  const slope = (x, z) => Math.hypot(E.elevLocal(x + 1.2, z) - E.elevLocal(x - 1.2, z), E.elevLocal(x, z + 1.2) - E.elevLocal(x, z - 1.2)) / 2.4; // 1 で 45 度
  const sites = () => (D.facilities?.features || []).filter((f) => SITE[f.properties.kind]).map((f) => { const p = f.properties, [cx, cz] = E.toLocal(...f.geometry.coordinates), rot = -(p.bearing || 0) * Math.PI / 180, cs = Math.cos(rot), sn = Math.sin(rot), [w0, d0] = SITE[p.kind];
    return { p, w: p.w || w0, d: p.d || d0, L: p.setback_m || 0, at: (x, z) => [cx + x * cs + z * sn, cz - x * sn + z * cs] }; });

  // ふさがっている所（1m の升目）：道・家・塀・敷地・ほかの施設・水
  let mask = null;
  function occupied() {
    if (mask) return mask;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H; const c = cv.getContext("2d", { willReadFrequently: true });
    const px = (ll) => { const [x, z] = E.toLocal(...ll); return [x - B.minX, z - B.minZ]; };
    const line = (cs, w) => { c.lineWidth = w; c.beginPath(); cs.forEach((ll, i) => { const [x, y] = px(ll); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.stroke(); };
    const poly = (g) => { for (const pg of g.type === "Polygon" ? [g.coordinates] : g.coordinates) { c.beginPath(); for (const ring of pg) { ring.forEach((ll, i) => { const [x, y] = px(ll); i ? c.lineTo(x, y) : c.moveTo(x, y); }); c.closePath(); } c.fill("evenodd"); c.lineWidth = 1.6; c.stroke(); } };
    c.fillStyle = c.strokeStyle = "#fff"; c.lineCap = c.lineJoin = "round";
    for (const f of D.roads?.features || []) line(f.geometry.coordinates, (f.properties.width_m || 4) + 1.6);
    for (const f of D.buildings?.features || []) poly(f.geometry);
    for (const f of D.fences?.features || []) if (f.geometry.type === "LineString") line(f.geometry.coordinates, 1.6);
    for (const f of D.water_full?.features || []) poly(f.geometry);
    for (const f of D.kaido?.features || []) if (f.properties.kind === "noka") { const [x, y] = px(f.geometry.coordinates); c.beginPath(); c.arc(x, y, 9, 0, 7); c.fill(); }
    for (const f of D.facilities?.features || []) if (!SITE[f.properties.kind] && f.geometry.type === "Point") { const [x, y] = px(f.geometry.coordinates); c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill(); }
    for (const s of sites()) { const q = (pts) => { c.beginPath(); pts.forEach(([x, z], i) => { const [a, b] = s.at(x, z); i ? c.lineTo(a - B.minX, b - B.minZ) : c.moveTo(a - B.minX, b - B.minZ); }); c.closePath(); c.fill(); };
      const m = 0.9; q([[-s.w / 2 - m, -m], [s.w / 2 + m, -m], [s.w / 2 + m, s.d + m], [-s.w / 2 - m, s.d + m]]); q([[-2.8, -s.L - 2], [2.8, -s.L - 2], [2.8, 0], [-2.8, 0]]); } // 敷地と参道
    const a = c.getImageData(0, 0, W, H).data;
    return (mask = (x, z) => { const i = Math.floor(x - B.minX), j = Math.floor(z - B.minZ); return i < 0 || j < 0 || i >= W || j >= H || a[(j * W + i) * 4 + 3] > 60; });
  }

  // 急な斜面の地面を草の色に（ground.js が区画を塗ったあとに呼ぶ）。道の上には塗らない
  function paint(ctx, ppm) {
    const occ = occupied(), S = 2, at = (x, z) => [(x - B.minX) * ppm, (z - B.minZ) * ppm]; ctx.save();
    for (let z = B.minZ + S; z < B.maxZ - S; z += S) for (let x = B.minX + S; x < B.maxX - S; x += S) {
      const k = slope(x, z); if (k < 0.27 || occ(x, z)) continue;
      const [u, v] = at(x + Math.sin(x * 12.9 + z * 7.7) * 0.6, z + Math.cos(x * 5.3 - z * 9.1) * 0.6);
      ctx.fillStyle = (Math.floor(x / S) * 7 + Math.floor(z / S) * 13) % 3 ? "rgba(140,148,92,0.75)" : "rgba(124,136,80,0.75)"; ctx.globalAlpha = Math.min(1, (k - 0.2) * 5);
      ctx.beginPath(); ctx.arc(u, v, 1.75 * ppm, 0, 7); ctx.fill(); }
    ctx.restore();
  }

  const COL = { haru: 0x45613a, natsu: 0x3c5a30, aki: 0x5f6234, hina: 0x455e3a, shogatsu: 0x4a5a38, fuyu: 0x4a5a3a };
  const chunks = [];
  function build(scene) {
    if (D.scene?.banks === "natural") return this.count; // 野山の場面には植えない
    const occ = occupied(), seen = new Set(), bush = [], tree = []; let sd = 20411; const rnd = () => ((sd = (sd * 1103515245 + 12345) % 2147483648) / 2147483648);
    for (const s of sites()) for (let lx = -s.w / 2 - RING; lx <= s.w / 2 + RING; lx += 2.1) for (let lz = -RING; lz <= s.d + RING; lz += 2.1) {
      if (Math.abs(lx) < s.w / 2 && lz > 0 && lz < s.d) continue;
      const [x, z] = s.at(lx + (rnd() - 0.5) * 1.2, lz + (rnd() - 0.5) * 1.2), key = Math.round(x / 1.5) * 100003 + Math.round(z / 1.5); if (seen.has(key)) continue;
      const k = slope(x, z); if (k < 0.45 || occ(x, z) || occ(x + 0.9, z) || occ(x - 0.9, z) || occ(x, z + 0.9) || occ(x, z - 0.9) || E.isWaterAt?.(x, z)) continue;
      if (rnd() > Math.min(0.85, 0.4 + (k - 0.45))) continue; seen.add(key);
      if (k > 0.5 && rnd() < 0.1 && ![[2.2, 0], [-2.2, 0], [0, 2.2], [0, -2.2]].some(([a, b]) => occ(x + a, z + b))) { tree.push([x, z, 0.75 + rnd() * 0.4, rnd() * 6]); E.Kaido?.blockCircles?.push([x, z, 0.3]); }
      else { const c = 0.75 + rnd() * 0.65; bush.push([x, z, c, rnd() * 6]); }
    }
    if (!bush.length && !tree.length) return { bush: 0, tree: 0 };
    const root = new THREE.Group(); root.name = "崖の藪";
    // 藪：高さの違う葉の塊2つ（1つの形にまとめる）
    const merge2 = (a, b) => { const g = new THREE.BufferGeometry(); for (const k of ["position", "normal"]) { const u = a.attributes[k].array, v = b.attributes[k].array, w = new Float32Array(u.length + v.length); w.set(u); w.set(v, u.length); g.setAttribute(k, new THREE.BufferAttribute(w, 3)); } return g; };
    const geoB = merge2(new THREE.IcosahedronGeometry(1, 0).scale(1.25, 0.8, 1.1).translate(-0.35, 0.3, 0), new THREE.IcosahedronGeometry(0.8, 0).scale(1.1, 1.0, 1.15).translate(0.75, 0.25, 0.3)), geoT = new THREE.CylinderGeometry(0.12, 0.2, 3, 5, 1, true).translate(0, 1.3, 0),
      geoC = new THREE.IcosahedronGeometry(1.5, 0).scale(1.1, 0.95, 1.1).translate(0.1, 3.4, 0);
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), Yv = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Sv = new THREE.Vector3();
    const put = (list, geo, mat, leaf) => { const by = new Map(); for (const v of list) { const key = Math.floor(v[0] / 260) + "," + Math.floor(v[1] / 260); (by.get(key) || by.set(key, []).get(key)).push(v); }
      for (const l of by.values()) { const g = geo.clone(), im = new THREE.InstancedMesh(g, mat, l.length), box = new THREE.Box3();
        l.forEach(([x, z, s, r], i) => { V.set(x, E.elevLocal(x, z) - 0.15 * s, z); im.setMatrixAt(i, M.compose(V, Q.setFromAxisAngle(Yv, r), Sv.setScalar(s))); box.expandByPoint(V); });
        g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += 6; im.receiveShadow = true; im.userData.leaf = leaf; root.add(im); chunks.push(im); } };
    const lam = (c) => new THREE.MeshLambertMaterial({ color: c });
    const leafM = Object.assign(lam(0xffffff), { name: "葉" }); // 名前「葉」：Godot の写実の葉の印（6.5-03）
    put(bush, geoB, leafM, true); put(tree, geoC, leafM, true); put(tree, geoT, lam(0x5a4a3a), false);
    scene.add(root); this.root = root; this.count = { bush: bush.length, tree: tree.length }; this.setSeason(E.Season?.current || "haru"); return this.count;
  }
  E.Gake = { paint, build, count: { bush: 0, tree: 0 },
    setSeason(s) { const c = new THREE.Color(); for (const im of chunks) if (im.userData.leaf) { for (let i = 0; i < im.count; i++) im.setColorAt(i, c.set(COL[s] ?? COL.haru).offsetHSL(((i * 3) % 5 - 2) * 0.008, 0, ((i * 7) % 5 - 2) * 0.03)); if (im.instanceColor) im.instanceColor.needsUpdate = true; } },
    // 毎コマ：遠い塊（300m より先）は描かない
    update(camera) { for (const im of chunks) { const s = im.geometry.boundingSphere; im.visible = s.center.distanceTo(camera.position) - s.radius < 300; } } };
})();
