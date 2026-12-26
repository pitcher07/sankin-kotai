// 座標変換と標高の取得。
// 3D空間は日本橋（場面のときは場面のデータの origin）を原点に、x＝東、z＝南（Three.js の右手系で北が -z）、y＝上、単位はメートル。
(function () {
  const E = (window.EDO3D = window.EDO3D || {});
  const D = window.EDO_DATA;
  const O = D.scene?.origin || [139.774669, 35.684022]; // 日本橋（tools/ と同じ原点）。宿場・道中の場面は tools/build_scene.mjs が決めた原点
  const KX = 111320 * Math.cos((O[1] * Math.PI) / 180), KY = 110940;

  // 絵の板（canvas）の赤の濃さが th より大きい所を 1 とした升目にして返し、板は捨てる（7.5-01。色の 4 つの値のまま持っていると、メモリーを 4 倍使う）
  E.canvasBits = (cv, th) => { const n = cv.width * cv.height, d = cv.getContext("2d").getImageData(0, 0, cv.width, cv.height).data, out = new Uint8Array(n); for (let i = 0; i < n; i++) out[i] = d[i * 4] > th ? 1 : 0; cv.width = cv.height = 0; return out; };

  E.toLocal = (lng, lat) => [(lng - O[0]) * KX, -(lat - O[1]) * KY];
  E.toLngLat = (x, z) => [x / KX + O[0], -z / KY + O[1]];

  // 標高（terrain.json は Webメルカトルの画素並び）。双一次補間
  const T = D.terrain;
  const Z2 = 2 ** T.zoom * 256;
  const mx = (lng) => ((lng + 180) / 360) * Z2;
  const my = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * Z2; };
  const X0 = mx(T.west), Y0 = my(T.north);
  // 堀・川の画素（水面の高さ）は、まわりの陸地の高さで埋めておく。
  // そのままだと岸の近くの陸地が補間で水面へ向かって下がり、建物が浮いたり地面が坂になったりするため。
  // 川底は ground.js で水域の形に合わせて掘り下げる
  const V = Float32Array.from(T.values), WL = T.waterLevel * 10, wet = V.map((v) => (v <= WL ? 1 : 0));
  for (let pass = 0, left = 1; pass < 200 && left; pass++) {
    left = 0; const next = V.slice();
    for (let r = 0; r < T.rows; r++) for (let c = 0; c < T.cols; c++) {
      const k = r * T.cols + c; if (!wet[k]) continue;
      let sum = 0, n = 0;
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= T.cols || rr >= T.rows) continue; const kk = rr * T.cols + cc; if (!wet[kk]) { sum += V[kk]; n++; } }
      if (n) next[k] = sum / n; else left++;
    }
    for (let k = 0; k < V.length; k++) if (wet[k] && next[k] !== V[k]) { V[k] = next[k]; wet[k] = 2; }
    for (let k = 0; k < V.length; k++) if (wet[k] === 2) wet[k] = 0;
  }
  // さらに5×5の平均で2回ならす。日本橋周辺は平らな低地だが、現代の地表には道路や再開発による1〜2mのくぼみが残るため。
  // 場面のデータは作るときにならしてあるので、terrain.smooth の回数（坂や山の形を残すため少なめ）
  for (let it = 0; it < (T.smooth ?? 2); it++) {
    const src = V.slice();
    for (let r = 0; r < T.rows; r++) for (let c = 0; c < T.cols; c++) {
      let sum = 0, n = 0;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) { const cc = c + dc, rr = r + dr; if (cc < 0 || rr < 0 || cc >= T.cols || rr >= T.rows) continue; sum += src[rr * T.cols + cc]; n++; }
      V[r * T.cols + c] = sum / n;
    }
  }
  const cell = (c, r) => V[Math.max(0, Math.min(T.rows - 1, r)) * T.cols + Math.max(0, Math.min(T.cols - 1, c))] / 10;
  E.elevAt = (lng, lat) => {
    const fx = mx(lng) - X0 - 0.5, fy = my(lat) - Y0 - 0.5, c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
    return cell(c, r) * (1 - u) * (1 - v) + cell(c + 1, r) * u * (1 - v) + cell(c, r + 1) * (1 - u) * v + cell(c + 1, r + 1) * u * v;
  };
  // 地図の外の地形（scene.outer_terrain。箱根の山の場面。9.2-04。2026-12-15）：地図の外は、地図の端の高さ（いちばん近い画素）から、
  // 外へ 60m かけて粗い標高（ズーム13）へ移す。地図の中はそのまま。地図の外の地面（outskirts.js）がこの高さで描かれる
  const OT = D.scene?.outer_terrain;
  if (OT) { const OZ2 = 2 ** OT.zoom * 256, omx = (lng) => ((lng + 180) / 360) * OZ2, omy = (lat) => { const r = (lat * Math.PI) / 180; return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * OZ2; };
    const OX0 = omx(OT.west), OY0 = omy(OT.north), oc = (c, r) => OT.values[Math.max(0, Math.min(OT.rows - 1, r)) * OT.cols + Math.max(0, Math.min(OT.cols - 1, c))] / 10;
    const outerAt = (lng, lat) => { const fx = omx(lng) - OX0 - 0.5, fy = omy(lat) - OY0 - 0.5, c = Math.floor(fx), r = Math.floor(fy), u = fx - c, v = fy - r;
      return oc(c, r) * (1 - u) * (1 - v) + oc(c + 1, r) * u * (1 - v) + oc(c, r + 1) * (1 - u) * v + oc(c + 1, r + 1) * u * v; };
    const inner = E.elevAt, PXM = (40075016 * Math.cos((O[1] * Math.PI) / 180)) / Z2; // 地図の画素の大きさ（m）
    E.elevAt = (lng, lat) => { const fx = mx(lng) - X0, fy = my(lat) - Y0, out = Math.max(-fx, fx - T.cols, -fy, fy - T.rows, 0) * PXM; if (out <= 0) return inner(lng, lat);
      const w = Math.min(1, out / 60), s = w * w * (3 - 2 * w); return inner(lng, lat) * (1 - s) + outerAt(lng, lat) * s; }; }
  E.elevLocal = (x, z) => { const [lng, lat] = E.toLngLat(x, z); return E.elevAt(lng, lat); };

  // 地形の範囲（ローカル座標）
  const [x0, z0] = E.toLocal(T.west, T.north), [x1, z1] = E.toLocal(T.east, T.south);
  E.bounds = { minX: x0, maxX: x1, minZ: z0, maxZ: z1 };
  E.WATER_LEVEL = T.waterLevel;
})();

// まとめて描く形（InstancedMesh）を、CH m 四方の塊ごとに分けたもの（4.6-06）。塊ごとに、その塊の物を全部囲む球を持たせて、画面の外の塊を描かない。
// three.js（r147）は、まとめて描く形が画面に入るかを元の形の位置（原点のまわり）で調べるので、そのままでは使えず、どれも frustumCulled = false で、いつも全部を描いていた。
// 使い方は InstancedMesh と同じ（setMatrixAt・setColorAt・count・instanceMatrix.needsUpdate・instanceColor.needsUpdate・castShadow・receiveShadow）。
// 塊への振り分けは、はじめに渡す行列 mats の位置で決める（あとで setMatrixAt で動かしても塊は変わらない。動かない物・その場で大きさを変える物に使う）
// opts：{ CH（塊の大きさ m。既定 300）, maxDist（見る人からこの距離 m より遠い塊は描かない。草・鉢など小さな物。既定なし） }。遠さは毎コマ E.InstancedChunks.update(camera) で調べる（main.js）
(function () {
  const E = window.EDO3D;
  class InstancedChunks extends THREE.Group {
    constructor(geo, mat, mats, opts = {}) {
      super();
      const CH = opts.CH || 300; this.maxDist = opts.maxDist || 0; if (this.maxDist) LIST.push(this);
      if (!geo.boundingSphere) geo.computeBoundingSphere();
      const r0 = geo.boundingSphere.radius + geo.boundingSphere.center.length(), v = new THREE.Vector3(), s = new THREE.Vector3(), q = new THREE.Quaternion();
      const by = new Map(); this.where = [];
      mats.forEach((m, i) => { v.setFromMatrixPosition(m); const k = Math.floor(v.x / CH) + "," + Math.floor(v.z / CH); (by.get(k) || by.set(k, []).get(k)).push(i); });
      this.parts = [...by.values()].map((idx) => {
        const box = new THREE.Box3(); let rmax = 0;
        for (const i of idx) { mats[i].decompose(v, q, s); box.expandByPoint(v); rmax = Math.max(rmax, r0 * Math.max(s.x, s.y, s.z)); }
        const g = new THREE.BufferGeometry(); g.index = geo.index; g.attributes = geo.attributes; g.groups = geo.groups; // 中身は元の形と共用、囲む球だけ塊のもの
        g.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); g.boundingSphere.radius += rmax;
        const im = new THREE.InstancedMesh(g, mat, idx.length);
        idx.forEach((i, k) => { im.setMatrixAt(k, mats[i]); this.where[i] = [im, k]; });
        im.castShadow = this._cast; im.receiveShadow = this._recv; this.add(im); return im;
      });
      this.material = undefined; // 材質は塊の形が持つ（style.js の差し替えは中の形ごと）
    }
    get count() { return this.where.length; }
    setMatrixAt(i, m) { const [im, k] = this.where[i]; im.setMatrixAt(k, m); }
    setColorAt(i, c) { const [im, k] = this.where[i]; im.setColorAt(k, c); }
    get instanceMatrix() { const p = this.parts; return { set needsUpdate(b) { p.forEach((im) => { im.instanceMatrix.needsUpdate = b; }); } }; }
    get instanceColor() { const p = this.parts; return p.some((im) => im.instanceColor) ? { set needsUpdate(b) { p.forEach((im) => { if (im.instanceColor) im.instanceColor.needsUpdate = b; }); } } : null; }
    set castShadow(b) { this._cast = b; (this.parts || []).forEach((im) => { im.castShadow = b; }); } get castShadow() { return this._cast; }
    set receiveShadow(b) { this._recv = b; (this.parts || []).forEach((im) => { im.receiveShadow = b; }); } get receiveShadow() { return this._recv; }
  }
  const LIST = [], P = new THREE.Vector3();
  // 遠い塊を隠す（maxDist を持つものだけ）。塊の球の縁までの距離で
  InstancedChunks.update = (cam) => { for (const o of LIST) { if (!o.visible) continue; for (const im of o.parts) { const s = im.geometry.boundingSphere; im.visible = P.copy(s.center).distanceTo(cam.position) - s.radius < o.maxDist; } } };
  E.InstancedChunks = InstancedChunks;
  // 動かない物の位置の計算を止める（4.6-06）。three.js はふつう、毎コマ・描くたびに、全部の物の位置の行列を組み立て直す（物が数千あると重い。時間の 1割ほど）。
  // 一度だけ計算して、あとは計算しない（その物と中の物ぜんぶ）。あとで動かすときは、その物の updateMatrix() と matrixWorldNeedsUpdate = true を自分で呼ぶ
  E.freeze = (o) => { o.traverse((c) => { c.updateMatrix(); c.matrixAutoUpdate = false; c.matrixWorldNeedsUpdate = true; }); return o; };
})();
