// 質感素材（images/台帳.md の T001〜）を読み込み、実寸で繰り返して貼れるテクスチャにする。
// 元データは src/assets/textures.js（tools/process_textures.mjs が作る）。画像がなければ色だけで描く。
(function () {
  const E = (window.EDO3D = window.EDO3D || {});
  const TEX = window.EDO_TEX || {};
  const img = {}, cache = new Map();
  const ready = Promise.all(Object.entries(TEX).map(([id, t]) => new Promise((res) => {
    const im = new Image(); im.onload = im.onerror = res; im.src = t.uri; img[id] = im;
  })));
  const has = (id) => !!(img[id] && img[id].complete && img[id].naturalWidth);

  E.Tex = {
    ready,
    has,
    image: (id) => (has(id) ? img[id] : null),
    tile: (id) => TEX[id]?.tile ?? 1,
    // 平均色（sRGB 0〜255）。細部を掛け合わせるときの明るさの基準
    avg: (id) => TEX[id]?.avg ?? [128, 128, 128],
    // UVをメートルで持つ形に貼るテクスチャ（1枚＝tile m）。key を変えると別の繰り返し設定で作れる
    tex(id, { repeatX, repeatY, key = "" } = {}) {
      if (!has(id)) return null;
      const k = id + ":" + key;
      if (!cache.has(k)) {
        const t = new THREE.Texture(img[id]); t.needsUpdate = true;
        t.wrapS = t.wrapT = THREE.RepeatWrapping; t.encoding = THREE.sRGBEncoding; t.anisotropy = 8;
        t.repeat.set(repeatX ?? 1 / this.tile(id), repeatY ?? 1 / this.tile(id));
        cache.set(k, t);
      }
      return cache.get(k);
    },
  };

  // 形のUVを「メートル」にする（面の向きに応じて、横方向と上方向の座標をそのまま使う）
  E.meterUV = function (geo) {
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const p = geo.attributes.position, n = geo.attributes.normal;
    let uv = geo.attributes.uv;
    if (!uv) { uv = new THREE.Float32BufferAttribute(new Float32Array(p.count * 2), 2); geo.setAttribute("uv", uv); }
    for (let i = 0; i < p.count; i++) {
      const ax = Math.abs(n.getX(i)), ay = Math.abs(n.getY(i)), az = Math.abs(n.getZ(i));
      if (ax >= ay && ax >= az) uv.setXY(i, p.getZ(i), p.getY(i));
      else if (ay >= az) uv.setXY(i, p.getX(i), p.getZ(i));
      else uv.setXY(i, p.getX(i), p.getY(i));
    }
    uv.needsUpdate = true;
    return geo;
  };
})();
