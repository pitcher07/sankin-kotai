// 天気（見物）：晴れ・くもり・雨・大雨・霧・雪（雪は冬だけ）。2026-12-13 に Godot 版（参勤交代シミュレーション/tools/tenki.gd。WBS 8.14）と同じ決まりで足した。
// 天気は 4 つの量（くもり kumo・雨 ame・霧 kiri・雪 yuki。0〜1）にして、時刻の見本（timeofday.js の光・空・霞・色味）に掛ける（mod）。
// そのほか、ここで当てるもの（apply）：霞の遠さ（three の霧と、浮世絵の後処理の霞 style.js）、影（厚い雲・霧の日は落とさない）、降る雨（見ている所のまわり）・降る雪（season.js）、
//   地面のぬれと水たまり（ground.js の地面の材質が U を読む）、川の濁り（水面の材質。waterMat）、人通り・傘や蓑の人・鳥（people.js の setRain）、遠くの山の霞（backdrop.js の setVeil）、雨の音（audio.js）。
// Godot の足軽の旅（天気のくじ・時とともに移る天気・雨具の支度のお役目）はブラウザにはない（ブラウザは見物だけ）。決め方と史料・創作の別は design/gameplay.md の「天気」の節。
(function () {
  const E = (window.EDO3D = window.EDO3D || {});
  const ORDER = ["hare", "kumori", "ame", "ooame", "kiri", "yuki"];
  const NAMES = { hare: "晴れ", kumori: "くもり", ame: "雨", ooame: "大雨", kiri: "霧", yuki: "雪" };
  // 種類ごとの量 [くもり, 雨, 霧, 雪]（tenki.gd と同じ）
  const P = { hare: [0, 0, 0, 0], kumori: [0.8, 0, 0, 0], ame: [1, 0.5, 0, 0], ooame: [1, 1, 0, 0], kiri: [0.35, 0, 1, 0], yuki: [0.9, 0, 0, 1] };
  const C = (r, g, b) => (window.THREE ? new THREE.Color(r, g, b) : null);
  // 地面・水面の材質が読む値（どの材質も同じものを指すので、ここを書きかえると全部に効く）
  const U = { tenkiWet: { value: 0 }, tenkiPuddle: { value: 0 }, tenkiNigori: { value: 0 }, tenkiMud: { value: C(0.62, 0.52, 0.36) } };

  const lum = (c) => c.r * 0.3 + c.g * 0.55 + c.b * 0.15;
  const gray = (c, t) => { const l = lum(c); return c.clone().lerp(new THREE.Color(l, l, l), t); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  let kind = "hare", lastSeason = "", rain = null, base = null;

  // 降る雨：見ている所のまわり 48m 四方・高さ 22m に、縦のすじ（長さ 0.7m）を毎秒 9〜10m で降らせる。粒の動きは描くときに計算する（毎コマ位置を書きかえない）
  function buildRain(scene) {
    const N = 12000, pos = new Float32Array(N * 2 * 3), end = new Float32Array(N * 2), idx = new Float32Array(N * 2), r = Math.random;
    for (let i = 0; i < N; i++) { const x = (r() - 0.5) * 48, y = r() * 22, z = (r() - 0.5) * 48, k = i / N;
      for (let e = 0; e < 2; e++) { const j = i * 2 + e; pos[j * 3] = x; pos[j * 3 + 1] = y; pos[j * 3 + 2] = z; end[j] = e; idx[j] = k; } }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1)); geo.setAttribute("aIdx", new THREE.BufferAttribute(idx, 1));
    const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
      uniforms: { time: { value: 0 }, center: { value: new THREE.Vector3() }, ratio: { value: 1 }, col: { value: new THREE.Color(0.8, 0.82, 0.86) }, alpha: { value: 0.4 } },
      vertexShader: `
        attribute float aEnd, aIdx; uniform float time, ratio; uniform vec3 center; varying float vEnd, vFade;
        void main() {
          vEnd = aEnd; vFade = 0.0;
          if (aIdx > ratio) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; } // 小雨は粒を減らす
          float sp = 8.5 + 1.5 * fract(aIdx * 97.13); // 毎秒 8.5〜10m
          float y = mod(position.y - time * sp, 22.0);
          float x = center.x + mod(position.x - center.x + 24.0, 48.0) - 24.0, z = center.z + mod(position.z - center.z + 24.0, 48.0) - 24.0;
          vec3 d = normalize(vec3(0.08, -1.0, 0.03)); // わずかに斜め（tenki.gd と同じ向き）
          vec3 w = vec3(x, center.y - 8.0 + y, z) - d * 0.7 * aEnd; // 上の端は 0.7m 上
          float hd = length(w.xz - cameraPosition.xz); vFade = 1.0 - smoothstep(14.0, 24.0, hd); // 箱の端は薄く（四角い壁に見えないよう）
          gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 col; uniform float alpha; varying float vEnd, vFade;
        void main() { float v = smoothstep(0.0, 0.35, vEnd) * smoothstep(1.0, 0.65, vEnd); gl_FragColor = linearToOutputTexel(vec4(col, alpha * (0.35 + 0.65 * v) * vFade)); }` });
    const ls = new THREE.LineSegments(geo, mat); ls.frustumCulled = false; ls.visible = false; ls.name = "降る雨";
    ls.userData.normalMat = new THREE.LineBasicMaterial({ visible: false }); // 輪郭線用の面の向きの描画（style.js）には入れない（雪と同じ）
    scene.add(ls); return ls;
  }

  E.Tenki = {
    ORDER, NAMES, U,
    get kind() { return kind; },
    // 今の量：{ kumo, ame, kiri, yuki, wet（地面のぬれ）, puddle（水たまり）, nigori（川の濁り） }。見物なので、ぬれ・濁りは降っていればすぐ最後まで（Godot の見物と同じ）
    amounts() { const p = P[kind] || P.hare, wet = p[1] > 0 ? 1 : 0;
      return { kumo: p[0], ame: p[1], kiri: p[2], yuki: p[3], wet, puddle: clamp((wet - 0.35) / 0.65, 0, 1), nigori: kind === "ooame" ? 1 : kind === "ame" ? 0.35 : 0 }; },
    // 季節に合う天気の一覧（冬は雨のかわりに雪）
    choices(sn) { return sn === "fuyu" ? ["hare", "kumori", "yuki", "kiri"] : ["hare", "kumori", "ame", "ooame", "kiri"]; },
    set(k) { if (ORDER.includes(k)) kind = k; },
    // 季節が替わったとき：冬に入ったら雪（晴れ・雨のとき）、冬から出たら雪をやめる（tenki.gd の on_season と同じ）
    onSeason(sn) { if (sn === lastSeason) return; lastSeason = sn;
      if (sn === "fuyu") { if (["hare", "ame", "ooame"].includes(kind)) kind = "yuki"; } else if (kind === "yuki") kind = "hare"; },
    // 時刻の見本 k に天気を掛ける（main.js の setTime から。k は TimeOfDay.at の結果。夜の灯りの強さは掛ける前の空の光 skyI0 で決める）
    mod(k) {
      const w = this.amounts(), o = w.kumo, am = w.ame, fg = w.kiri; k.skyI0 = k.skyI;
      if (o <= 0.001 && fg <= 0.001) return k;
      const day = clamp((k.skyI - 0.22) / 0.28, 0, 1); // 昼ほど 1（夜は空からの光を足さない）
      k.sunI *= (1 - 0.85 * o) * (1 - 0.5 * fg);
      k.skyI *= 1 + (0.35 * o - 0.3 * am + 0.2 * fg) * day;
      k.sun = gray(k.sun, 0.6 * o);
      // 空：くもりは灰色に（地平の色の明るさ）、雨・霧は霞の色へ寄せて、遠くが空に溶けるように
      const g = lum(k.low) * (0.92 - 0.12 * am) * (1 - 0.22 * am), gc = new THREE.Color(g, g, g * 1.03);
      k.top = k.top.clone().lerp(gc, 0.85 * o); k.low = k.low.clone().lerp(gc.clone().multiplyScalar(1.04), 0.75 * o);
      k.haze = gray(k.haze, 0.65 * o).multiplyScalar(1 - 0.12 * am);
      if (fg > 0) { const hw = Math.min(1, lum(k.haze) * 1.12 + 0.04); k.haze.lerp(new THREE.Color(hw, hw, hw * 0.98), 0.7 * fg); } // 朝霧：白っぽい霞
      const mix = Math.max(0.55 * am, 0.85 * fg);
      k.top.lerp(k.haze, mix); k.low.lerp(k.haze, Math.min(1, mix * 1.2));
      // 浮世絵の全体の色味（ブラウザだけ）：くもり・雨は色を落として少し暗く
      k.tint = gray(k.tint, 0.45 * o).multiplyScalar(1 - 0.1 * o - 0.08 * am);
      k.start = lerp(k.start, 0.55, Math.max(o * 0.5, fg)); // 空の藍のぼかしを低い所から（雲の空は一文字ぼかしが薄い）
      return k;
    },
    // 人通りの倍（小雨 0.7・大雨 0.4）
    hitoMult() { return 1 - 0.6 * this.amounts().ame; },
    // 遠くの山にかける霞（0〜1）
    veil() { const w = this.amounts(); return clamp(0.3 * w.kumo + (w.ame > 0.01 ? (0.6 + 0.4 * w.ame) * Math.min(1, w.ame * 4) : 0) + w.kiri + 0.5 * w.yuki, 0, 1); },
    // 影を落とすか（厚い雲・霧の日は落とさない）
    get kage() { const w = this.amounts(); return w.kumo < 0.75 && w.kiri < 0.75; },
    init(scene) { rain = buildRain(scene); },
    // 天気を当てる（main.js の setTime から。k は mod を掛けたもの。g = { scene, sun, styleMode }）
    apply(k, g) {
      const w = this.amounts();
      // 霞の遠さ：three の霧と、浮世絵の後処理の霞（style.js）
      const f = g.scene.fog; if (!base) base = { near: f.near, far: f.far, hz: E.Style.hazeRange.clone() };
      const shrink = (b, e) => { b *= 1 - 0.45 * w.kumo; e *= 1 - 0.3 * w.kumo; b = lerp(b, 30, w.ame); e = lerp(e, 420, w.ame); b = lerp(b, 70, w.yuki * 0.6); e = lerp(e, 700, w.yuki * 0.6); b = lerp(b, 4, w.kiri); e = lerp(e, 150, w.kiri); return [b, Math.max(e, b + 20)]; };
      [f.near, f.far] = shrink(base.near, base.far);
      const [hb, he] = shrink(base.hz.x, base.hz.y); E.Style.setHaze(hb, he, Math.max(w.kiri, w.ame * 0.8, w.kumo * 0.3, w.yuki * 0.5));
      // 影
      g.sun.castShadow = g.styleMode !== "ukiyoe" && this.kage;
      // 地面のぬれ・水たまり・川の濁り
      U.tenkiWet.value = w.wet; U.tenkiPuddle.value = w.puddle; U.tenkiNigori.value = w.nigori;
      // 降る雨：量で粒の数、明るさは空の光で（夜は暗く）
      if (rain) { rain.visible = w.ame > 0.02; const m = rain.material.uniforms;
        m.ratio.value = clamp(w.ame, 0.05, 1); m.col.value.setRGB(0.8, 0.82, 0.86).multiplyScalar(clamp(k.skyI / 0.5, 0.16, 1)); m.alpha.value = 0.34 + 0.16 * w.ame; }
      E.Season?.setSnowfall?.(w.yuki > 0.02); // 降る雪は「雪」のときだけ（積もる雪は季節で決まる）
      E.People?.setRain?.(w.ame > 0.02, this.hitoMult());
      E.Backdrop?.setVeil?.(this.veil());
    },
    // 毎コマ：雨の箱を見ている所へ
    update(dt, cam) { if (!rain || !rain.visible) return; const m = rain.material.uniforms; m.time.value += dt; m.center.value.copy(cam); },
    // 水面の材質に濁りをつける（ground.js・sawa.js が作るときに呼ぶ）。浮世絵・輪郭の見た目に差しかえた材質にも引き継ぐ（style.js は customProgramCacheKey を見る）
    waterMat(m) {
      const prev = m.onBeforeCompile;
      m.onBeforeCompile = (sh, r) => { prev?.(sh, r); Object.assign(sh.uniforms, U);
        sh.fragmentShader = "uniform float tenkiNigori; uniform vec3 tenkiMud;\n" + sh.fragmentShader.replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb = mix(diffuseColor.rgb, tenkiMud, 0.75 * tenkiNigori);"); };
      m.customProgramCacheKey = () => "water-tenki"; return m;
    },
    // 地面の材質のシェーダーに足す（ground.js の onBeforeCompile から。vWorld が要る）：ぬれると暗く少し色濃く、ぬれが進むと草地でない所にまだらの水たまり
    groundChunk: `
      if (tenkiWet > 0.0) {
        vec3 dc = diffuseColor.rgb;
        float soil = 1.0 - smoothstep(0.0, 0.04, dc.g - max(dc.r, dc.b)); // 草地（緑の勝つ色）は水たまりにしない
        dc *= mix(1.0, 0.64, tenkiWet);
        float l = dot(dc, vec3(0.3, 0.55, 0.15)); dc = max(vec3(0.0), mix(vec3(l), dc, 1.0 + 0.18 * tenkiWet));
        float n = tenkiNoise(vWorld.xz * 0.32) * 0.65 + tenkiNoise(vWorld.xz * 1.4 + 7.3) * 0.35;
        float pm = tenkiPuddle * soil * smoothstep(0.6, 0.68, n);
        dc = mix(dc, dc * 0.5 + vec3(0.045, 0.048, 0.055), pm);
        diffuseColor.rgb = dc;
      }`,
    groundHead: `uniform float tenkiWet, tenkiPuddle;
      float tenkiHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      float tenkiNoise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(tenkiHash(i), tenkiHash(i + vec2(1, 0)), f.x), mix(tenkiHash(i + vec2(0, 1)), tenkiHash(i + vec2(1, 1)), f.x), f.y); }
`,
  };
})();
