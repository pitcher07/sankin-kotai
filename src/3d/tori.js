// 沼や田に立つ鳥（10.1-04。2026-12-30）。道中の物（kaido の層）の tori（bird：tsuru＝鶴・sagi＝白鷺、pose：0＝首を上げる・1＝餌を探して首を下げる）を、まとめて描く。
// 鶴は広重の保永堂版「原 朝之富士」（沼地に鶴が2羽）にちなむ。夏はいない。数・場所・形は創作。まとめ方・季節は kaido.js のしかけを使う
(function () {
  const E = window.EDO3D, D = window.EDO_DATA;
  if (!(D.kaido?.features || []).some((f) => f.properties.kind === "tori")) return;
  const merge = (l) => THREE.BufferGeometryUtils.mergeBufferGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)), false), V = (...a) => new THREE.Vector3(...a);
  // 2点の間の細い筒（首・脚・くちばし）
  const tube = (a, b, r0, r1, n = 5) => { const d = b.clone().sub(a), g = new THREE.CylinderGeometry(r1, r0, d.length(), n); g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize())); const m = a.clone().add(b).multiplyScalar(0.5); return g.translate(m.x, m.y, m.z); };
  const ball = (x, y, z, rx, ry, rz) => new THREE.SphereGeometry(1, 8, 6).scale(rx, ry, rz).translate(x, y, z);
  // 前が +z。立った高さ：鶴 約 1.35m・白鷺 約 0.9m
  const NECK = [[V(0, 0.92, 0.26), V(0, 1.12, 0.36), V(0, 1.3, 0.33), V(0, 1.42, 0.38)], [V(0, 0.88, 0.28), V(0, 0.84, 0.5), V(0, 0.6, 0.62), V(0, 0.34, 0.68)]];
  const bird = (pose, k) => { const N = NECK[pose], h = N[3], W = [], B = [], R = [], down = pose === 1;
    W.push(ball(0, 0.84, 0, 0.15, 0.15, 0.32), tube(N[0], N[1], 0.075, 0.05), ball(h.x, h.y, h.z, 0.045, 0.045, 0.065));
    (k === "tsuru" ? B : W).push(tube(N[1], N[2], 0.05, 0.036), tube(N[2], h, 0.036, 0.034)); // 鶴は首が黒い
    if (k === "tsuru") { B.push(ball(0, 0.82, -0.32, 0.11, 0.12, 0.17), ball(0, 0.7, -0.42, 0.06, 0.1, 0.08)); R.push(ball(h.x, h.y + 0.04, h.z - 0.005, 0.03, 0.02, 0.04)); }
    else W.push(ball(0, 0.8, -0.34, 0.06, 0.05, 0.14));
    B.push(tube(V(h.x, h.y - (down ? 0.02 : 0), h.z + 0.05), V(h.x, h.y - (down ? 0.16 : 0.03), h.z + (down ? 0.09 : 0.2)), 0.016, 0.004, 4)); // くちばし
    for (const s of [-1, 1]) B.push(tube(V(s * 0.06, 0, s * 0.03), V(s * 0.05, 0.38, -0.03), 0.013, 0.013, 4), tube(V(s * 0.05, 0.38, -0.03), V(s * 0.05, 0.72, 0.0), 0.013, 0.02, 4));
    return { W: merge(W), B: merge(B), R: R.length ? merge(R) : null }; };
  E.Tori = { build({ instC, lam, add, glossaryItems, LEAF }) {
    const all = (c, natsu = true) => Object.fromEntries(["haru", "natsu", "aki", "hina", "shogatsu", "fuyu"].map((s) => [s, s === "natsu" && !natsu ? null : c]));
    Object.assign(LEAF, { tsuruW: all(0xf3efe4, false), tsuruB: all(0x34302e, false), tsuruR: all(0xb8402e, false), sagiW: all(0xf7f4ea), sagiB: all(0x4a453e) });
    const fs = D.kaido.features.filter((f) => f.properties.kind === "tori").map((f) => ({ ...f.properties, p: E.toLocal(...f.geometry.coordinates) }));
    const Y = (f) => { const pond = (D.ponds?.features || []).find((q) => inPoly(f.p, q.geometry.coordinates[0].map((c) => E.toLocal(...c)))); return pond ? pond.properties.level - 0.12 : (E.groundMeshY || E.elevLocal)(f.p[0], f.p[1]) - 0.01; };
    const inPoly = (p, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const a = P[i], b = P[j]; if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]) c = !c; } return c; };
    for (const k of ["tsuru", "sagi"]) for (const pose of [0, 1]) { const L = fs.filter((f) => f.bird === k && (f.pose || 0) === pose); if (!L.length) continue;
      const s = k === "sagi" ? 0.68 : 1, mats = L.map((f) => new THREE.Matrix4().makeTranslation(f.p[0], Y(f), f.p[1]).multiply(new THREE.Matrix4().makeRotationY(f.rot || 0)).multiply(new THREE.Matrix4().makeScale(s, s, s))), G = bird(pose, k);
      for (const c of ["W", "B", "R"]) if (G[c]) add(k + c, instC(G[c], lam(0xffffff), mats, [G[c], null]));
      for (const f of L) glossaryItems.push({ it: { type: "fac", x: f.p[0], z: f.p[1], r: 1.2, top: 1.5, y: Y(f), info: { term: k === "tsuru" ? "鶴" : "白鷺", sub: f.name || "" } }, xs: [f.p[0] - 1.2, f.p[0] + 1.2], zs: [f.p[1] - 1.2, f.p[1] + 1.2] }); }
  } };
})();
