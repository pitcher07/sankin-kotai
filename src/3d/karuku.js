// スマホ・タブレットで軽く描く（7.5-01）。PC では何もしない（device.js の light のときだけ）
// ・絵の細かさ（1 点をいくつの点で描くか）を、毎秒の枚数を見て自分で加減する：はじめは 1.5。
//   遅い（毎秒 24 枚より少ない）と 1 段粗く、速い（毎秒 50 枚より多い）と 1 段細かく（2 まで）する
//   粗くしても速くならないとき（描く点の多さではなく、計算の量で遅いとき）は、もとの細かさに戻して、それより粗くしない
// ・絵が止まったとき（スマホがメモリーを取り返したとき）は、読み込み直す札を出す
(function () {
  const E = window.EDO3D, LIGHT = !!window.EDO_DEV?.light;
  const STEPS = [0.75, 1, 1.25, 1.5, 2], SPAN = 2.5; // 細かさの段と、1 回に数える秒数
  let renderer, onSize, i = 3, n = 0, t = 0, slow = 0, fast = 0, floor = 0, top = STEPS.length - 1, trial = null;
  const cap = () => window.devicePixelRatio || 1;
  const put = (k) => { i = k; renderer.setPixelRatio(Math.min(STEPS[i], cap())); onSize(); };

  E.Karuku = {
    light: LIGHT,
    first: () => Math.min(location.hash.includes(",lq") ? 1 : LIGHT ? STEPS[3] : 2, cap()), // はじめの細かさ
    init(r, resize) {
      renderer = r; onSize = resize; if (location.hash.includes(",lq")) i = 1;
      while (i > 0 && STEPS[i - 1] >= cap()) i--;
      while (top > 0 && STEPS[top - 1] >= cap()) top--; // 画面そのものの細かさより上にはしない
      r.domElement.addEventListener("webglcontextlost", (e) => { e.preventDefault();
        const d = document.createElement("div"); d.id = "tomatta"; d.innerHTML = "<p>絵が止まりました。スマホのメモリーが足りなくなったようです。</p><button>読み込み直す</button>";
        d.querySelector("button").addEventListener("click", () => location.reload()); document.body.append(d); });
    },
    get state() { return { ratio: STEPS[i], floor: STEPS[floor], top: STEPS[top] }; }, // 確かめ用
    // 毎コマ。busy：町を読み込んでいるあいだ（家を作る手間で遅くなるので、毎秒 12 枚より少ないときだけ遅いと数え、細かくはしない）
    tick(dt, busy) {
      if (!LIGHT || location.hash.includes(",lq")) return;
      if (document.hidden || dt > 4) { n = 0; t = 0; return; } // ほかの画面を見ていたとき
      n++; t += dt; if (t < SPAN || n < 3) return;
      const fps = n / t; n = 0; t = 0;
      if (trial !== null) { const ok = fps > trial * 1.12; trial = null; if (!ok) { floor = top = i + 1; put(floor); slow = 0; return; } }
      slow = fps < (busy ? 12 : 24) ? slow + 1 : 0; fast = fps > 50 && !busy ? fast + 1 : 0;
      if (slow >= 2 && i > floor) { slow = 0; top = Math.max(i - 1, 0); trial = fps; put(i - 1); }
      else if (fast >= 3 && i < top) { fast = 0; put(i + 1); }
    },
  };
})();
