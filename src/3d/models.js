// Blender で作った部品（.glb。4.7）を読み、町に置ける形にする。
// 画面は file:/// で開くので .glb を直接は読めない。tools/blender/build.mjs が .glb を1つずつ文字（base64）にして src/assets/models/<名前>.js（window.EDO_MODELS）に入れ、ここで読む。
// 部品の .js は、場面にある物の分だけ読む（下の NEED。全部を読むと 13MB をこえるため。4.7-08）。このファイルが読み込まれるときに、要る分の <script> を書き足す。
// .glb の読み取りは、Blender の書き出し（tools/blender/edo.py）が作る形だけを扱う小さなもの（物の位置・回転・大きさ、POSITION・NORMAL・TEXCOORD_0・三角形の並び）。
// 書き出しの約束（設計書 design/blender.md「読み込む側との約束」）：
//   hashira_*・tsuka_*：柱・束。原点は上の端。置く所の地面の高さ（ground(x, z) − 0.1）まで縦に伸ばす
//   kiso_*：礎石など地面に置く物。原点は地面の高さ。置く所の地面（四隅の低いほう）へ動かす
//   dodai_*：基壇・石垣・石段など下を地面まで伸ばす台。原点は上の端、形は原点より下。足もとの四隅の地面の低いほう −0.15 まで縦に伸ばす（地面が高いときは縮めない）
//   材質は名前で、今の平塗り（PALETTE と同じ名前ならその色、ほかは .glb の色）に差しかえる
(function () {
  const E = window.EDO3D;
  const SRC = () => window.EDO_MODELS || {};
  const tmpl = new Map(); // 名前 → 読んだ形（THREE.Group。使うときは複製する）。読めなかったものは null

  // ---------- 場面に要る部品だけ読む ----------
  // 施設の種類（facilities の kind）・層 → 部品の名前。部品の .js は src/assets/models/<名前>.js（build.mjs が作る）
  const NEED = {
    hanazono: ["honjin_mon", "komono"], tera: ["sanmon", "tera_hondo", "tera_shoro", "komono"], honjin: ["honjin_mon", "honjin_genkan", "komono"], jinja: ["torii", "jinja_shaden", "komono"],
    torii: ["torii", "komono"], mitsuke: ["mitsuke_doi", "boji"], kosatsu: ["kosatsu"], ido: ["ido"], rojikido: ["rojikido"], kido: ["kido"], jishinban: ["jishinban"],
    kakejaya: ["kakejaya"], hinaichi: ["hinaichi"], iori: ["iori", "hei", "komono"], jizo: ["jizo"], boji: ["boji"], dohyo: ["komono"], keijo: ["keijo", "hei"], kobashi: ["kobashi"],
    watashiba: ["watashiba"], kawakaisho: ["kawakaisho"], okido: ["okido"], ushigoya: ["ushigoya", "gyusha", "hei"],
    yugyoji: ["sanmon", "tera_shoro", "komono", "hei"], // 遊行寺（yugyoji.js）
    taisha: ["tera_shoro", "komono", "hei"], tokinokane: ["tera_shoro"], // 三嶋大社・時の鐘（mishima.js）
    yashiki: ["yashiki_mon", "yashiki_bansho", "yashiki_nagaya", "yashiki_genkan", "yashiki_goten", "honjin_mon", "komono", "hei"], // 大名の上屋敷（yashiki.js。8.6-01）
    yashikimon: ["yashiki_mon", "yashiki_bansho", "yashiki_nagaya", "honjin_mon", "komono"], omotenagaya: ["yashiki_nagaya"], okugoten: ["yashiki_goten", "yashiki_genkan"], tsujiban: ["jishinban"], hikifune: ["fune_choki"], // 切絵図の敷地（shikichi.js。6.5-04）
    waki: ["waki_genkan", "waki_mon", "komono", "hei"], // 脇本陣（kind は honjin、term が脇本陣。waki.js）
    tenshu: ["tenshu", "tsukeyagura"], yagura: ["yagura", "yagura_hira"], shiromon: ["shiromon_korai", "shiromon_yagura", "komono"], masugata: ["shirogaki"],
  };
  function needed(D) {
    const s = new Set(), add = (a) => a && a.forEach((n) => s.add(n));
    for (const f of D?.facilities?.features || []) { const p = f.properties; add(NEED[p.kind === "honjin" && (p.term === "脇本陣" || p.form === "waki") ? "waki" : p.kind]); }
    if (D?.marks?.features?.length) add(["hokora"]);
    if (D?.fences?.features?.length) add(["hei"]);
    if (D?.bridges?.features?.length) add(["hashi"]);
    if ((D?.yosui?.features || []).length || (D?.gogan?.features || []).length || (D?.nori?.features || []).length || D?.scene?.kachi?.length || (D?.castle?.features || []).some((f) => f.properties.kind === "moat")) add(["mizu"]);
    if (!D?.scene || D.scene.boats) add(["fune_choki", "fune_nitari", "fune_yane"]);
    // 家と木（5.1-05。2026-12-02）：町の家は部材の一そろい ie_kit を並べる（3d/ie_kit.js）。木は目のまわりだけ Blender の木にする（3d/ki.js）
    if (D?.buildings?.features?.length) add(["ie_kit"]);
    if ((D?.buildings?.features || []).some((f) => f.properties.buke)) add(["honjin_genkan"]); // 城下の武家屋敷の主屋の玄関（本陣の玄関を小さくして使う。machiya.js の buke。5.1-05-03）
    if (!location.hash.includes(",nohito")) add(["hito_otoko", "hito_onna", "hito_dogu", "dobutsu"]); // 人の部品（7.6。近くの人だけ Blender の形。people.js）。URL の末尾に ,nohito で読まない（見比べ・重さを測る用）
    add(["ki_kouyou", "ki_niwamatsu", "ki_yanagi"]);                                                   // 川ばたの柳・桜・松（season.js）、境内・庭の木（shuku.js）
    if (D?.kaido?.features?.length) add(["ki_matsu", "ki_sugi", "ki_take", "ichirizuka", "noka"]);     // 道中の松並木・林・一里塚・農家（kaido.js）
    if ((D?.facilities?.features || []).some((f) => f.properties.kind === "honjin" && !(f.properties.term === "脇本陣" || f.properties.form === "waki"))) add(["honjin_omoya"]);
    if (D?.scene?.ferries?.length) add(["fune_watashi", "fune_umabune"]);
    return [...s];
  }
  // 読み込みのとき（view3d.html の中で、場面のデータのあと）に、要る部品の <script> を書き足す（document.write は、このファイルのすぐ後ろに入る）
  if (document.readyState === "loading" && !location.hash.includes(",noglb")) {
    const IDX = window.EDO_MODEL_INDEX || {};
    for (const n of needed(window.EDO_DATA)) if (IDX[n]) document.write('<script src="assets/models/' + n + '.js"><' + "/script>");
  }

  // ---------- .glb の読み取り ----------
  // 色：.glb の色は光の量（リニア）なので、画面の色（sRGB）の 0xRRGGBB に戻す
  const toSrgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const hexOf = (f) => f.slice(0, 3).reduce((h, c) => h * 256 + Math.round(Math.min(1, Math.max(0, toSrgb(c))) * 255), 0);

  // 今の図形で質感の画像を貼っている材質（瓦・板屋根・漆喰・黒漆喰・石垣）は、画像の平均の色が同じ明るさで出る色にする。
  // 画像の色は画面の色（sRGB）として読まれて暗めに出るが、無地の色の数値はそのまま光の量（リニア）として扱われ、同じ数値でも一段明るく出る
  // （はじめは PALETTE の数値のままで、Blender の部品の屋根が今の図形より薄く、石垣は白っぽく見えた。2026-11-22 ユーザーの指摘）。
  // 画像の平均の色（EDO_TEX の avg。画像がなければ PALETTE の色）を、画面の色から光の量に直した数値にする
  const TEXED = { kawara: "T001", ita: "T002", plaster: "T003", black: "T004", stone: "T009" };
  const toLin = (c) => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  const texedHex = (n) => { const avg = window.EDO_TEX?.[TEXED[n]]?.avg, p = E.Machiya.parts.PALETTE[n] ?? 0x808080, rgb = avg || [(p >> 16) & 255, (p >> 8) & 255, p & 255];
    return rgb.reduce((h, v) => h * 256 + Math.round(toLin(v / 255) * 255), 0); };
  function parse(name) {
    const s = SRC()[name]; if (!s) return null;
    // 文字（base64）を数の並びに戻す（Uint8Array.from に関数を渡す書き方は 1MB で 0.7 秒かかったので、ループで写す）
    const str = atob(s.b64), bin = new Uint8Array(str.length); for (let i = 0; i < str.length; i++) bin[i] = str.charCodeAt(i);
    const dv = new DataView(bin.buffer);
    if (dv.getUint32(0, true) !== 0x46546c67) throw new Error("glb ではない：" + name);
    const jl = dv.getUint32(12, true), J = JSON.parse(new TextDecoder().decode(bin.subarray(20, 20 + jl)));
    const b0 = 20 + jl + 8; // 2つ目の塊（形のデータ）の始まり
    const N = { 5126: Float32Array, 5125: Uint32Array, 5123: Uint16Array, 5121: Uint8Array }, C = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
    const read = (i) => { const a = J.accessors[i], v = J.bufferViews[a.bufferView], T = N[a.componentType], n = C[a.type], off = b0 + (v.byteOffset || 0) + (a.byteOffset || 0);
      if (!T || a.sparse) throw new Error("読めない形のデータ：" + name);
      const es = T.BYTES_PER_ELEMENT, st = v.byteStride || n * es;
      if (st === n * es) return new THREE.BufferAttribute(new T(bin.buffer.slice(off, off + a.count * st)), n); // 詰めて並んだもの（ふつうはこちら）
      const out = new T(a.count * n), tmp = new Uint8Array(es), tv = new T(tmp.buffer); // 間をあけて並んだもの
      for (let k = 0; k < a.count; k++) for (let j = 0; j < n; j++) { tmp.set(bin.subarray(off + k * st + j * es, off + k * st + (j + 1) * es)); out[k * n + j] = tv[0]; }
      return new THREE.BufferAttribute(out, n); };
    const { PALETTE, lambert } = E.Machiya.parts;
    const mats = (J.materials || []).map((m) => lambert(TEXED[m.name] ? texedHex(m.name) : PALETTE[m.name] ?? hexOf(m.pbrMetallicRoughness?.baseColorFactor || [0.5, 0.5, 0.5]), /^leaf/.test(m.name || "") ? { name: m.name } : {})); // 葉（leaf…）は名前を残す：Godot が葉の描き方にする（6.5-03）
    const node = (i) => { const n = J.nodes[i], o = new THREE.Group(); o.name = n.name || "";
      if (n.translation) o.position.fromArray(n.translation); if (n.rotation) o.quaternion.fromArray(n.rotation); if (n.scale) o.scale.fromArray(n.scale);
      if (n.matrix) new THREE.Matrix4().fromArray(n.matrix).decompose(o.position, o.quaternion, o.scale);
      if (n.mesh !== undefined) for (const p of J.meshes[n.mesh].primitives) {
        if (p.mode !== undefined && p.mode !== 4) continue; // 三角形のみ
        const g = new THREE.BufferGeometry(); g.setAttribute("position", read(p.attributes.POSITION));
        if (p.attributes.NORMAL !== undefined) g.setAttribute("normal", read(p.attributes.NORMAL));
        if (p.attributes.TEXCOORD_0 !== undefined) g.setAttribute("uv", read(p.attributes.TEXCOORD_0));
        if (p.indices !== undefined) g.setIndex(read(p.indices));
        g.computeBoundingBox(); const me = new THREE.Mesh(g, mats[p.material] || lambert(0x808080)); me.userData.mat = J.materials?.[p.material]?.name; o.add(me); // 材質の名前（build の o.mats で差しかえる）
      }
      for (const c of n.children || []) o.add(node(c));
      return o; };
    const root = new THREE.Group(); root.name = name;
    for (const i of J.scenes[J.scene || 0].nodes) root.add(node(i));
    return root;
  }
  const template = (name) => { if (!tmpl.has(name)) { let t = null; try { t = parse(name); } catch (e) { console.warn("部品が読めない", name, e); } tmpl.set(name, t); } return tmpl.get(name); };

  // 物の範囲（物の原点から見た、形の x・y・z の最小と最大）
  const boundsOf = (o) => { const b = new THREE.Box3(); for (const m of o.children) if (m.isMesh) b.union(m.geometry.boundingBox); return b; };
  const corners = (b) => [[b.min.x, b.min.z], [b.max.x, b.min.z], [b.max.x, b.max.z], [b.min.x, b.max.z]];
  const pick = (name, list) => list && list.some((v) => (v.endsWith("*") ? name.startsWith(v.slice(0, -1)) : name === v));

  // 部品 name を、地面 ground(x, z)（部品の原点からの高さの差。部品の座標で）に合わせて作る。読めなければ null。
  // o.only・o.drop：使う物・外す物の名前の並び（末尾の * は前方一致）。o.lift(物の名前)：その物を上げる高さ（掛茶屋の床など。上げてから地面に合わせる）
  // o.mats：材質の名前 → 差しかえる材質（用水・護岸の石を、今の図形と同じ石の質感の画像つきにするなど）
  function build(name, ground = () => 0, o = {}) {
    const t = template(name); if (!t) return null;
    const g = new THREE.Group(); g.name = name;
    for (const src of t.children) {
      if (o.only && !pick(src.name, o.only)) continue; if (pick(src.name, o.drop)) continue;
      const c = src.clone(); g.add(c);
      if (o.mats) for (const m of c.children) if (m.isMesh && o.mats[m.userData.mat]) m.material = o.mats[m.userData.mat];
      const b = boundsOf(c), x = c.position.x, z = c.position.z, n = c.name, dy = o.lift ? o.lift(n) || 0 : 0;
      c.position.y += dy;
      const gAt = (a, bb) => ground(x + a * c.scale.x, z + bb * c.scale.z);
      if (n.startsWith("hashira_") || n.startsWith("tsuka_")) { // 柱・束：上の端は動かさず、下の端を地面の 0.1m 下まで伸ばす
        const bot = ground(x, z) - 0.1, len = -b.min.y; if (len > 0.01 && c.position.y - bot > 0.05) c.scale.y = (c.position.y - bot) / len;
      } else if (n.startsWith("kiso_")) { // 礎石：四隅の地面の低いほうへ（浮かないように）
        c.position.y += Math.min(...corners(b).map(([a, bb]) => gAt(a, bb)));
      } else if (n.startsWith("dodai_")) { // 台：上の端は動かさず、下を四隅の地面の低いほう −0.15 まで伸ばす
        const bot = Math.min(...corners(b).map(([a, bb]) => gAt(a, bb))) - 0.15, len = -b.min.y;
        if (len > 0.01) c.scale.y = Math.max(1, (c.position.y - bot) / len);
      }
    }
    return g;
  }

  // 部品を、親の座標の (x, y, z) に向き ry（と傾き rx・rz。橋板を反りに沿わせる・用水の石組みを坂に沿わせるときなど。回す順は ry・rx・rz）・大きさ (sx, sy, sz) で置く。
  // o.ground(x, z)：親の座標での地面の高さ（親の原点からの差）。o.pivot：部品の中のこの点を (x, y, z) に合わせる（部品の中の1つの物だけを好きな所に置くとき）
  function place(name, o = {}) {
    let x = o.x || 0, y = o.y || 0, z = o.z || 0;
    const ry = o.ry || 0, rx = o.rx || 0, rz = o.rz || 0, sx = o.sx || o.s || 1, sy = o.sy || o.s || 1, sz = o.sz || o.s || 1, cs = Math.cos(ry), sn = Math.sin(ry), G = o.ground || (() => 0);
    if (o.pivot) { const [px, py, pz] = o.pivot, a = px * sx, b = pz * sz; x -= a * cs + b * sn; y -= py * sy; z -= -a * sn + b * cs; }
    const gl = (lx, lz) => { const a = lx * sx, b = lz * sz; return (G(x + a * cs + b * sn, z - a * sn + b * cs) - y) / sy; };
    const g = build(name, gl, o); if (!g) throw new Error("部品がない：" + name);
    g.position.set(x, y, z); g.rotation.set(rx, ry, rz, "YXZ"); g.scale.set(sx, sy, sz);
    return g;
  }

  E.Models = {
    has: (...names) => names.every((n) => !!SRC()[n]),
    build, place,
    // 差しかえの印：far（今の図形の組。遠くから見る形）に、近くの形を作る関数 near（far の座標で、部品を置いた組を返す。中で place を使う）をつける。
    // names：使う部品（どれかが読めなければ印をつけず、今の図形のまま）。d：近くの形にする距離（目から m）。town.js が見つけて切りかえる
    swap(far, names, near, d = 120) {
      if (location.hash.includes(",noglb") || !this.has(...names)) return far;
      far.userData.near = near; far.userData.swapD = d; far.userData.model = names[0]; return far;
    },
    // 置く物の関数の並び fs を、k 個ずつまとめた仕事（組を返す関数）の並びにする（近くの形を作る関数がこれを返すと、town.js が1コマに少しずつ作る）
    chunks(fs, k = 8) { const out = []; for (let i = 0; i < fs.length; i += k) { const part = fs.slice(i, i + k); out.push(() => { const g = new THREE.Group(); for (const f of part) g.add(f()); return g; }); } return out; },
    // 長さ L を区切りの長さ（1m など）に近い数で割った数と、1つの長さ
    split(L, step = 1) { const n = Math.max(1, Math.round(L / step)); return [n, L / n]; },
    // 線 a→b（[x, z]）に、長さの向きが x の 0..step m の区切りの部品 name を並べて out に入れる。部品の +z は線の左（a→b の向きで左）を向く。
    // y(p, q)：区切り（p→q）を置く高さ。o：place に渡すほか（only・ground など）。o.yAt(点)：あれば区切りの始めをその高さに置き、終わりの高さへ傾ける（坂に沿わせる。y は使わない）
    along(out, name, a, b, y, o = {}, step = 1) {
      const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.05) return out; const [n, l] = this.split(L, step), ry = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
      for (let i = 0; i < n; i++) { const p = [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], q = [a[0] + ((b[0] - a[0]) * (i + 1)) / n, a[1] + ((b[1] - a[1]) * (i + 1)) / n];
        if (o.yAt) { const y0 = o.yAt(p), y1 = o.yAt(q), rz = Math.atan2(y1 - y0, l); out.add(place(name, { ...o, x: p[0], z: p[1], y: y0, ry, rz, sx: (Math.hypot(l, y1 - y0) + 0.02) / step })); continue; }
        out.add(place(name, { ...o, x: p[0], z: p[1], y: y(p, q), ry, sx: (l + 0.02) / step })); }
      return out;
    },
    needed,
    // 部品 name の中の物を、名前 → [{ geo（形。共用）, mat（材質）, m（部品の中の置き方の行列） }] にして返す（家の部材 ie_kit・木のように、同じ形を何千も置く物を、複製せずに並べるため）。読めなければ null
    pieces(name) {
      const t = template(name); if (!t) return null; t.updateMatrixWorld(true); const out = new Map();
      for (const c of t.children) { const list = []; c.traverse((o) => { if (o.isMesh) list.push({ geo: o.geometry, mat: o.material, m: o.matrixWorld.clone(), name: o.userData.mat }); }); out.set(c.name, list); }
      return out;
    },
    // 読み込んだ部品を全部、先に読み取っておく（初めて近づいたときに読み取ると、大きな部品で 0.1〜0.3 秒止まるため。町の組み立ての最後 E.Town.prime で呼ぶ）
    warm() { const t0 = performance.now(); for (const n of Object.keys(SRC())) template(n); return Math.round(performance.now() - t0); },
  };
})();
