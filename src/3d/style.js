// 見た目の切り替え：模型／輪郭／浮世絵。
// 「輪郭」「浮世絵」は、材質を陰影の段がはっきりしたもの（トゥーン）に替え、
// 画面全体の奥行と面の向きから輪郭線を検出して墨色で描く（後処理）。
// 「浮世絵」はさらに、和紙の質感・空の一文字ぼかし・遠景の霞・色調を加える。
(function () {
  const E = window.EDO3D;
  let renderer, scene, camera, mode = "model";
  let colorRT, normalRT, quad, post;
  // 絵の細かさを下げるとき（karuku.js）は、画面の板はそのままで、中で描く絵だけを小さくして引き伸ばす。画面の板の大きさを変えると、GPU の順番待ちが終わるまで 2〜3 秒止まることがあった（7.9-07）
  let koma = 1, outRT = null, nobasu = null; // koma：画面の板に対する、描く絵の大きさ（1 以下） outRT：色づけを終えた小さな絵 nobasu：引き伸ばして写す材質
  // 町を 1 コマに 1 回だけ描き、輪郭線も雪も奥行きだけから出す（スマホは 7.5-01、PC は 7.9-07 から）。前は面の向きも描いていた（2 回描く）。くらべる用に、URL の末尾の ,nido で前の描き方になる
  let ikkai = !/,nido\b/.test(location.hash);
  const normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide }); // 面の裏側も向きを記録する（軒裏などに余分な線が出ないように）

  // ---------- 材質の差し替え（Lambert ⇔ Toon） ----------
  const gradient = (() => { // 陰影を3段に
    const t = new THREE.DataTexture(new Uint8Array([120, 120, 120, 255, 190, 190, 190, 255, 255, 255, 255, 255]), 3, 1, THREE.RGBAFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t;
  })();
  const toonOf = new Map();
  function swapMaterials(toon, root = scene) {
    root.traverse((o) => {
      if (!o.isMesh) return;
      if (toon && o.material.isMeshLambertMaterial) {
        const m = o.material;
        if (!toonOf.has(m)) toonOf.set(m, Object.assign(new THREE.MeshToonMaterial({ color: m.color, map: m.map, gradientMap: gradient, transparent: m.transparent,
          opacity: m.opacity, side: m.side, alphaTest: m.alphaTest, vertexColors: m.vertexColors }), { userData: { lambert: m }, name: m.name })); // 名前も写す（「葉」は Godot の写実の葉の印。6.5-03）
        const t = toonOf.get(m); if (m.customProgramCacheKey !== THREE.Material.prototype.customProgramCacheKey) { t.onBeforeCompile = m.onBeforeCompile; t.customProgramCacheKey = m.customProgramCacheKey; } // 地面の土の質感など、シェーダーの追加分も引き継ぐ
        o.material = toonOf.get(m);
      } else if (!toon && o.material.isMeshToonMaterial && o.material.userData.lambert) {
        o.material = o.material.userData.lambert;
      }
    });
  }

  // ---------- 後処理のシェーダー ----------
  const FRAG = `
    uniform sampler2D tColor, tNormal, tDepth;
    uniform vec2 resolution, nres; // 画面の大きさと、面の向きの画像の大きさ（半分）
    uniform float near, far, washi, lineOn;
    uniform vec3 ink, paper, ai;
    uniform vec3 skyTop, skyLow, hazeCol, tint; uniform float skyStart; uniform vec2 hazeRange; uniform float hazeK; // hazeK：天気の霞の濃さ（0〜1。tenki.js。1 で遠くは霞の色だけ） hazeRange：霞のかかり始めと濃くなりきる距離（m） // 時刻で変わる空・霞・全体の色（timeofday.js）
    uniform float sonomama; // 1 なら、色を変えずにそのまま写す（見た目「模型」）
    uniform float okuyuki; uniform vec2 tanH; // okuyuki：1 なら、面の向きを奥行きから出す（スマホ・タブレット） tanH：画面の端までの広がり（視野の半分の tan。横・縦）
    uniform float snow; uniform mat3 viewToWorld; // 雪の積もり具合（冬）と、面の向きを世界の向きに直す行列
    varying vec2 vUv;
    float linDepth(vec2 uv) { float z = texture2D(tDepth, uv).x * 2.0 - 1.0; return 2.0 * near * far / (far + near - z * (far - near)); }
    float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
    float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
      return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
    vec3 eyeAt(vec2 uv) { float z = linDepth(uv); return vec3((uv * 2.0 - 1.0) * tanH * z, -z); }
    // 奥行きから面の向き：左右・上下の 2 点先と比べる。瓦の筋などの細かい凸凹は、両どなりをならして消す。物の縁をまたぐ所は、奥行きの差が小さいほうだけで見る
    vec3 narasu(vec3 a, vec3 b, float z) { return max(abs(a.z), abs(b.z)) < z * 0.06 ? a + b : abs(a.z) < abs(b.z) ? a : b; }
    vec3 menFromDepth(vec2 uv, vec2 px) { px *= 2.0; vec3 p = eyeAt(uv), l = p - eyeAt(uv - vec2(px.x, 0.0)), r = eyeAt(uv + vec2(px.x, 0.0)) - p, b = p - eyeAt(uv - vec2(0.0, px.y)), t = eyeAt(uv + vec2(0.0, px.y)) - p;
      return normalize(cross(narasu(l, r, -p.z), narasu(b, t, -p.z))); }
    vec3 toSRGB(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
    void main() {
      vec4 c4 = texture2D(tColor, vUv); vec3 col = toSRGB(c4.rgb);
      if (sonomama > 0.5) { gl_FragColor = vec4(col, 1.0); return; }
      bool farBg = c4.a < 0.75; // 遠くの山（backdrop.js。透明度の値 0.5 を目じるしにする）：霞は部品の中で混ぜてあるので、ここではかけない
      float d = linDepth(vUv), raw = texture2D(tDepth, vUv).x;
      // 空＝何も描かれていない所（奥行は消したときの 1.0 のまま）。遠くの山は奥行を書かないので、目じるし（farBg）で空と分ける。
      // 前は raw > 0.99999 で空としていて、カメラから約 2.5〜2.7km より遠い地面（描く端の 3km まで）も空と見なし、空の色（画面の上ほど藍）に塗っていた。
      // 空から見下ろす視点では、遠い地面が画面の上の端に来るので、地平の上に濃い藍の帯が浮いて見えた（2026-11-29。神奈川宿の俯瞰）
      bool sky = raw > 0.9999999 && !farBg;
      // 輪郭線：周囲8画素との奥行の差（相対）と、面の向きの差
      float edge = 0.0;
      if (lineOn > 0.5 && okuyuki > 0.5) {
        // 1/奥行き は、平らな面の上ではまっすぐに変わる。向かい合う 2 つの隣への変わり方が違えば、そこは面の折れ目か物の縁
        vec2 px = 1.0 / resolution; float i0 = 1.0 / d, ang = 2.0 * tanH.y * px.y; // ang：1 点の幅（見る角）
        for (int k = 0; k < 4; k++) {
          vec2 o = (k == 0 ? vec2(1.0, 0.0) : k == 1 ? vec2(0.0, 1.0) : k == 2 ? vec2(1.0, 1.0) : vec2(1.0, -1.0)) * px;
          float da = linDepth(vUv + o), db = linDepth(vUv - o), dd = max(abs(da - d), abs(db - d)) / max(d, 0.5);
          float w = i0 * ang * (k < 2 ? 1.0 : 1.41), ore = abs(atan((1.0 / da - i0) / w) - atan((i0 - 1.0 / db) / w)); // 両どなりの面の傾きの差（角度）。面の向きで見るときと同じ 45〜63 度で線にする
          edge = max(edge, max(smoothstep(0.05, 0.12, dd), smoothstep(0.8, 1.1, ore)));
        }
        edge *= 1.0 - smoothstep(180.0, 650.0, d);
      } else if (lineOn > 0.5) {
        vec2 px = 1.0 / resolution;
        vec3 n0 = texture2D(tNormal, vUv).rgb;
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) {
          if (i == 0 && j == 0) continue;
          vec2 o = vec2(float(i), float(j)) * px;
          float dd = abs(linDepth(vUv + o) - d) / max(d, 0.5);
          float dn = 1.0 - dot(normalize(texture2D(tNormal, vUv + vec2(float(i), float(j)) / nres).rgb * 2.0 - 1.0), normalize(n0 * 2.0 - 1.0));
          edge = max(edge, max(smoothstep(0.05, 0.12, dd), smoothstep(0.3, 0.55, dn)));
        }
        edge *= 1.0 - smoothstep(180.0, 650.0, d); // 遠くは線を消す（線だらけにならないように）
      }
      if (washi > 0.5) {
        // 色調：彩度を少し落とし、和紙の色に寄せる
        float l = dot(col, vec3(0.299, 0.587, 0.114));
        col = mix(vec3(l), col, 0.8);
        col = mix(col, col * paper * 1.08, 0.35);
        // 雪：上を向いた面（地面・屋根）ほど白く。面の向きは輪郭線用に描いた面の向きの画像から
        if (snow > 0.0 && !sky) { vec3 nw = normalize(viewToWorld * (okuyuki > 0.5 ? menFromDepth(vUv, 1.0 / resolution) : texture2D(tNormal, vUv).rgb * 2.0 - 1.0));
          col = mix(col, vec3(0.93, 0.94, 0.96), snow * smoothstep(0.5, 0.85, nw.y)); }
        col *= tint; // 朝夕は暖かく、夜は暗く青く
        // 遠景の霞（下から上へ、帯状にゆらぐ）
        float band = 0.5 + 0.5 * noise(vec2(vUv.x * 3.0, vUv.y * 9.0));
        float haze = smoothstep(hazeRange.x, hazeRange.y, d) * mix(0.45 + 0.35 * band, 1.0, hazeK); // 濃さの上限は約0.8（霧・雨の日は 1 まで。tenki.js）
        col = mix(col, hazeCol, sky || farBg ? 0.0 : haze);
        // 空：上端に藍の一文字ぼかし
        if (sky) col = mix(skyLow, skyTop, smoothstep(skyStart, 0.99, vUv.y) * 0.9); // 一文字ぼかし（夕方は朱から藍へ）
      }
      edge *= 1.0 - (sky || farBg ? 0.0 : smoothstep(hazeRange.x, hazeRange.y, d)) * hazeK; // 霧・雨の日は、霞に溶けた遠くの輪郭線も消す（色だけ消えて線が残っていた。晴れの日は hazeK が 0 なので前と同じ）
      col = mix(col, ink, edge * 0.5); // 輪郭は控えめに（強いと絵っぽくなりすぎる）
      if (washi > 0.5) { // 和紙の繊維と粒
        vec2 p = gl_FragCoord.xy;
        float fiber = noise(p * vec2(0.08, 0.5)) * 0.5 + noise(p * 0.9) * 0.5;
        col *= 0.93 + 0.07 * fiber;
        col *= 1.0 - 0.18 * pow(length(vUv - 0.5) * 1.3, 2.5); // 周辺を少し暗く
      }
      gl_FragColor = vec4(col, 1.0);
    }`;
  const VERT = "varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";

  function makeTargets() {
    const w = Math.max(1, Math.round(renderer.domElement.width * koma)), h = Math.max(1, Math.round(renderer.domElement.height * koma));
    colorRT?.dispose(); normalRT?.dispose(); outRT?.dispose(); outRT = koma < 1 ? new THREE.WebGLRenderTarget(w, h, { depthBuffer: false }) : null;
    colorRT = new THREE.WebGLRenderTarget(w, h, { depthTexture: new THREE.DepthTexture(w, h, ikkai ? THREE.UnsignedIntType : undefined), samples: renderer.getPixelRatio() * koma >= 1.25 ? 2 : 4 }); // 画面の点が細かいときは、ふちのならしは 2 で足りる
    normalRT = new THREE.WebGLRenderTarget(ikkai ? 1 : w, ikkai ? 1 : h);
    if (post) { post.uniforms.tColor.value = colorRT.texture; post.uniforms.tDepth.value = colorRT.depthTexture; post.uniforms.tNormal.value = normalRT.texture; post.uniforms.resolution.value.set(w, h); post.uniforms.nres.value.set(w, h); post.uniforms.okuyuki.value = ikkai ? 1 : 0; }
  }

  // 仕上げ：描いた絵に線と色づけをして画面へ出す（細かさを下げているときは、小さな絵に仕上げてから引き伸ばす）
  function shiage(S) {
    renderer.setRenderTarget(outRT); renderer.render(S.quadScene, S.quadCam); S.overlay(colorRT.depthTexture);
    if (!outRT) return;
    nobasu.uniforms.map.value = outRT.texture; quad.material = nobasu; renderer.setRenderTarget(null); renderer.render(S.quadScene, S.quadCam); quad.material = post;
  }

  E.Style = {
    MODES: { model: "模型", line: "輪郭", ukiyoe: "浮世絵" },
    init(r, s, c) {
      renderer = r; scene = s; camera = c;
      post = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, depthTest: false, depthWrite: false, uniforms: {
        tColor: { value: null }, tNormal: { value: null }, tDepth: { value: null }, resolution: { value: new THREE.Vector2() }, nres: { value: new THREE.Vector2() },
        okuyuki: { value: ikkai ? 1 : 0 }, sonomama: { value: 0 }, tanH: { value: new THREE.Vector2(1, 1) }, near: { value: c.near }, far: { value: c.far }, washi: { value: 0 }, lineOn: { value: 1 },
        ink: { value: new THREE.Color(0x3a332b) }, paper: { value: new THREE.Color(0xefe4c9) }, ai: { value: new THREE.Color(0x34557a) },
        skyTop: { value: new THREE.Color(0x34557a) }, skyLow: { value: new THREE.Color(0xefe4c9) }, hazeCol: { value: new THREE.Color(0xefe4c9) }, tint: { value: new THREE.Color(1, 1, 1) }, skyStart: { value: 0.74 }, snow: { value: 0 }, hazeRange: { value: window.EDO_DATA?.scene ? new THREE.Vector2(600, 2600) : new THREE.Vector2(250, 1100) }, /* 道中の場面は野山を遠くまで見せる */ viewToWorld: { value: new THREE.Matrix3() }, hazeK: { value: 0 },
      } });
      nobasu = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: "uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = vec4(texture2D(map, vUv).rgb, 1.0); }", depthTest: false, depthWrite: false, uniforms: { map: { value: null } } });
      quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), post); quad.frustumCulled = false;
      this.quadScene = new THREE.Scene(); this.quadScene.add(quad); this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      makeTargets();
    },
    resize() { if (post) makeTargets(); },
    get koma() { return koma; }, set koma(v) { v = Math.min(1, v); if (v !== koma) { koma = v; if (post) makeTargets(); } },
    get size() { return [colorRT.width, colorRT.height]; }, // 描く絵の大きさ（確かめ用）
    get ikkai() { return ikkai; }, set ikkai(v) { if (v !== ikkai) { ikkai = v; if (post) makeTargets(); } },
    setMode(m) {
      mode = m; swapMaterials(m !== "model");
      post.uniforms.washi.value = m === "ukiyoe" ? 1 : 0;
      // 浮世絵には地面に落ちる影がほとんど描かれないので、浮世絵の見た目では影を落とさない
      const shadows = m !== "ukiyoe" && (E.Tenki ? E.Tenki.kage : true); // 厚い雲・霧の日も落とさない（tenki.js）
      scene.traverse((o) => { if (o.isDirectionalLight) o.castShadow = shadows; if (o.isMesh) o.material.needsUpdate = true; });
    },
    get mode() { return mode; },
    // 空・霞・全体の色を時刻に合わせる（{ skyTop, skyLow, haze, tint, skyStart }。色は THREE.Color）
    // 色づけのあとに足し描きする（夜の灯り。lights.js）。建物の陰は奥行の画像 depth で隠す
    overlay(depth) {
      if (!E.Lights || !E.Lights.prepare(depth, colorRT.width, colorRT.height, camera)) return;
      const ac = renderer.autoClear; renderer.autoClear = false; renderer.render(E.Lights.scene, camera); renderer.autoClear = ac;
    },
    setSnow(v) { if (post) post.uniforms.snow.value = v; },
    // 天気の霞（tenki.js）：かかり始め・濃くなりきる距離（m）と濃さ。hazeRange は天気をかける前の値（はじめに読む）
    get hazeRange() { return post.uniforms.hazeRange.value; },
    setHaze(b, e, k) { if (!post) return; post.uniforms.hazeRange.value.set(b, e); post.uniforms.hazeK.value = k; },
    setSky(k) { if (!post) return; const u = post.uniforms; u.skyTop.value.copy(k.skyTop); u.skyLow.value.copy(k.skyLow); u.hazeCol.value.copy(k.haze); u.tint.value.copy(k.tint); u.skyStart.value = k.skyStart; },
    // あとから足した物（歩く人の周りで作り込む建物など）の材質を、今の見た目に合わせる
    adopt(obj) { if (mode !== "model") swapMaterials(true, obj); },
    // 描き方の下ごしらえ（シェーダー）を、読み込みの札が出ているうちに全部済ませる（main.js が最初の 1 枚の前に呼ぶ。7.9-07）。
    // 要るようになった瞬間（はじめて鳶・馬になる・細かさを下げる・夜の灯りをともす）に作ると、GPU の順番待ちで 1〜2 秒止まることがあった
    jumbi() {
      const kesu = E.NaruKata.jumbi(), rt = renderer.getRenderTarget();
      renderer.setRenderTarget(colorRT); renderer.compile(scene, camera); renderer.compile(this.quadScene, this.quadCam); if (E.Lights) renderer.compile(E.Lights.scene, camera); // 板に描くとき
      renderer.setRenderTarget(null); renderer.compile(this.quadScene, this.quadCam); if (E.Lights) renderer.compile(E.Lights.scene, camera); // 画面にじかに描くとき（色の扱いが違うので別に作られる）
      quad.material = nobasu; renderer.compile(this.quadScene, this.quadCam); quad.material = post;
      E.NaruTobi.jumbi(renderer); renderer.setRenderTarget(rt); kesu();
    },
    render() {
      const model = mode === "model"; post.uniforms.sonomama.value = model ? 1 : 0; // 「模型」も、いったん絵の板に描いてから写す（画面の板には、ふちのならしを付けていない。main.js）
      post.uniforms.near.value = camera.near; post.uniforms.far.value = camera.far; // 歩くときは near を変えるので毎回合わせる
      post.uniforms.viewToWorld.value.setFromMatrix4(camera.matrixWorld);
      if (ikkai || model) { const th = Math.tan((camera.fov * Math.PI) / 360); post.uniforms.tanH.value.set(th * camera.aspect, th);
        renderer.setRenderTarget(colorRT); renderer.render(scene, camera); shiage(this); return; }
      const bg = scene.background, fog = scene.fog;
      renderer.setRenderTarget(colorRT); renderer.render(scene, camera);
      // 面の向きの描画。物ごとに材質を面の向きの材質へ差し替えて、1回で描く。userData.normalMat を持つ物（一部を捨てて描く地面・区画ごとに隠す町の簡略版など）はその材質で。
      // 前は「全部を面の向きの材質で描く」指定のあと、userData.normalMat を持つ物を1つずつ別に描いていた。町・地面を塊に分けたら（4.6-06）その物が数百になり、1つずつ描く手間が重くなった
      const swapped = []; scene.traverseVisible((o) => { if (o.material && (o.isMesh || o.isPoints || o.isLine)) { swapped.push(o, o.material); o.material = o.userData.normalMat || normalMat; } });
      scene.background = null; scene.fog = null;
      const l2 = camera.layers.isEnabled(2); camera.layers.disable(2); // 遠くの林（kaido.js で層 2）は輪郭線を描かない（650m より先は線が消えるので要らない）
      // 輪郭線は 650m より先で消えるので、面の向きの描画は 700m より先を描かない（4.6-06。描く回数と三角形がほぼ半分になる）。
      // ただし雪のときは、遠くの屋根も面の向きで白くするので全部描く
      const far0 = camera.far, cut = post.uniforms.snow.value === 0 && camera.far > 700;
      if (cut) { camera.far = 700; camera.updateProjectionMatrix(); }
      renderer.setRenderTarget(normalRT); renderer.render(scene, camera);
      if (cut) { camera.far = far0; camera.updateProjectionMatrix(); }
      if (l2) camera.layers.enable(2);
      for (let i = 0; i < swapped.length; i += 2) swapped[i].material = swapped[i + 1];
      scene.background = bg; scene.fog = fog;
      shiage(this);
    },
  };
})();
