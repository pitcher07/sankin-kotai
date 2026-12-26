// 音（3.4 の A：その場で合成する音 ＋ 3.10：録音の素材と話し声）。
// ・雑踏のざわめき：近くの人の数に合わせて大きく、夜は静かに
// ・話し声：何人分かの「声らしい音」（声の高さの揺れる音を、母音の響きに通して音節に区切る）を重ねる。言葉には聞こえない遠くの話し声
// ・夜回りの拍子木・犬の声（2026-12-13。Godot の oto.gd〈8.9-02〉と同じ決まり）：通りの向こうで鳴っている音として、録音を加工した「中くらいの遠さ」と「遠く」の 2 通り
//   （tools/godot/make_sounds.mjs が作る）を遠さに合わせて混ぜ、左右の向きをつける。3.10 で録音をそのまま近くで鳴らしたら効果音のように聞こえたので、そのときは外していた
// ・雨（2026-12-13。tenki.js）：細かい雨の地の音としずくの粒。雨の日は雑踏・話し声を弱め、烏・虫・犬は鳴かない
// 録音の素材は src/assets/sounds.js（出どころは sounds/台帳.md）
// ・風：いつも小さく、冬と夜は少し強く
// ・川の水音：堀・川に近いほど大きく
// ・足音：足軽が1歩進むごとに。土の道は低く鈍く、橋の上は板を踏む乾いた音
// ・時の鐘：時刻を変えて刻（明け六つ・暮れ六つなど）が変わったら、捨て鐘3つのあと刻の数だけ撞く
// ・烏の声（昼）、虫の声（夏・秋の夜）
// ブラウザは、画面を一度クリックするまで音を出せないので、「音」ボタンか最初のクリックで始める。
(function () {
  const E = window.EDO3D;
  let ac = null, master = null, on = false;
  let crowd = null, wind = null, river = null, insects = null;
  let lastKoku = null, crowTimer = 4, voices = null, talkers = [], rainBed = null;
  // 夜の音（夜回り・犬）：夜回りが歩く場面は町（宿場・江戸の町）だけ
  const KIND = window.EDO_SCENE ? ((window.SCENE_INDEX || []).find((v) => v.key === window.EDO_SCENE) || {}).kind : "江戸の町", MACHI = ["宿場", "江戸", "江戸の町"].includes(KIND);
  let yomawari = null, yomawariT = 25 + Math.random() * 35, inuT = 15 + Math.random() * 30;
  const SND = {}; // 録音の素材（読み込んだ音）

  // 録音の素材を読み込む（data URI → 音のデータ）
  function loadSamples() {
    for (const [k, uri] of Object.entries(window.EDO_SND || {})) {
      const bin = atob(uri.split(",")[1]), buf = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) buf[i] = bin.charCodeAt(i);
      ac.decodeAudioData(buf.buffer).then((b) => { SND[k] = b; }).catch(() => {});
    }
  }
  function sample(k, when, gain = 1, rate = 1) {
    if (!SND[k]) return false;
    const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = SND[k]; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g); g.connect(master); s.start(when); return true;
  }

  // ---------- 話し声 ----------
  // 日本語の母音の響き（第1・第2の帯域, Hz）
  const VOWEL = [[800, 1200], [300, 2300], [350, 1300], [500, 1900], [500, 900]];
  function talker() {
    const o = ac.createOscillator(), f1 = ac.createBiquadFilter(), f2 = ac.createBiquadFilter(), g = ac.createGain(), pan = ac.createStereoPanner ? ac.createStereoPanner() : null;
    o.type = "sawtooth"; f1.type = f2.type = "bandpass"; f1.Q.value = 5; f2.Q.value = 7; g.gain.value = 0;
    o.connect(f1); o.connect(f2); f1.connect(g); f2.connect(g);
    if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; g.connect(pan); pan.connect(voices); } else g.connect(voices);
    o.start();
    const woman = Math.random() < 0.45;
    return { o, f1, f2, g, pitch: woman ? 200 + Math.random() * 60 : 105 + Math.random() * 40, loud: 0.3 + Math.random() * 0.7, next: ac.currentTime + Math.random() * 3 };
  }
  // ひと続きの言葉（4〜14音節）を前もって組んでおく。音節ごとに母音を変え、音量を区切り、声の高さは終わりに向かって下げる
  function phrase(t) {
    let at = Math.max(t.next, ac.currentTime + 0.05); const n = 4 + Math.floor(Math.random() * 11), p0 = t.pitch * (0.95 + Math.random() * 0.15);
    for (let i = 0; i < n; i++) {
      const d = 0.11 + Math.random() * 0.09, v = VOWEL[Math.floor(Math.random() * 5)], amp = t.loud * (0.6 + Math.random() * 0.4) * (i === n - 1 ? 0.6 : 1);
      t.o.frequency.setTargetAtTime(p0 * (1 - 0.25 * (i / n)) * (1 + (Math.random() - 0.5) * 0.08), at, 0.03);
      t.f1.frequency.setTargetAtTime(v[0], at, 0.02); t.f2.frequency.setTargetAtTime(v[1], at, 0.02);
      t.g.gain.setTargetAtTime(amp, at, 0.015); t.g.gain.setTargetAtTime(Math.random() < 0.3 ? 0 : amp * 0.25, at + d * 0.7, 0.02); // 子音の切れ目
      at += d;
    }
    t.g.gain.setTargetAtTime(0, at, 0.04);
    t.next = at + 0.4 + Math.random() * (Math.random() < 0.3 ? 4 : 1.2); // 息つぎ・相手の番
  }

  // 雑音（ピンクノイズに近いもの）を延々と鳴らす音源
  function noiseSource() {
    const len = ac.sampleRate * 4, buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0;
    for (let i = 0; i < len; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0527; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.15; }
    const s = ac.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s;
  }
  // 雑音 → フィルター → 音量 の1系統（音量は gain.gain で動かす）
  function bed(type, freq, q) {
    const src = noiseSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    f.type = type; f.frequency.value = freq; f.Q.value = q; g.gain.value = 0;
    src.connect(f); f.connect(g); g.connect(master); return { f, g };
  }
  const ramp = (param, v, t = 0.4) => param.setTargetAtTime(v, ac.currentTime, t);

  // 遠くの音を 1 つ鳴らす（when 秒に）。d：遠さ(m)・az：向き（北から時計回り）・yaw：見ている向き（同じ決まり）・gain：20m で聞こえる大きさ。遠いほど「遠く」の録音を多く、遠さに反比例して小さく（20m より近くでは大きくしない）
  function farSnd(name, d, az, yaw, gain, pitch, when) {
    const w = Math.max(0, Math.min(1, (d - 25) / 110)), g = gain * Math.min(1, 20 / Math.max(d, 1)), pan = Math.sin(az - yaw) * 0.8;
    for (const [v, k] of [["naka", Math.sqrt(1 - w)], ["tooku", Math.sqrt(w)]]) { const b = SND[name + "_" + v]; if (!b || k < 0.03) continue;
      const s = ac.createBufferSource(), gn = ac.createGain(); s.buffer = b; s.playbackRate.value = pitch; gn.gain.value = g * k; s.connect(gn);
      if (ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = pan; gn.connect(p); p.connect(master); } else gn.connect(master);
      s.start(when); }
  }
  // 拍子木を「チョン、チョン」
  function chon(d, az, yaw, hush) { const t = ac.currentTime + 0.05, p = 0.97 + Math.random() * 0.06, g = 0.42 * hush;
    farSnd("hyoshigi", d, az, yaw, g, p, t); farSnd("hyoshigi", d, az + 0.01, yaw, g * 0.95, p, t + 0.38 + Math.random() * 0.08); }
  // 犬が 2〜5 声（wait 秒あとから）。angry：夜回りに吠えたてる（吠えたてる録音で）
  function inuBout(d, az, yaw, angry, wait) {
    let t = ac.currentTime + 0.05 + wait; const pitch = 0.86 + Math.random() * 0.26;
    if (angry && SND.inu_2_naka) { farSnd("inu_2", d, az, yaw, 0.4, pitch, t); return; }
    const n = 2 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) { farSnd("inu_1", d, az, yaw, 0.5 * (0.85 + Math.random() * 0.15), pitch * (0.98 + Math.random() * 0.04), t); t += 0.5 + Math.random() * 0.6; }
  }
  // 夜の音の様子（update から 1 秒に 4 回）
  function yoru(dt, night, ame, hush, yaw) {
    // 夜回り（町だけ。夜が深いとき）：110〜150m 先から近づき、一番近くても 20〜65m で真横を過ぎ、また遠ざかる（一回り 2 分ほど）。5.5〜8 秒ごとに打つ。次は 2〜5 分あと
    if (!yomawari) { if (MACHI && night > 0.6 && SND.hyoshigi_naka && (yomawariT -= dt) < 0) {
        const dmin = 20 + Math.random() * 45, dst = 110 + Math.random() * 40, v = 1.8, half = Math.sqrt(dst * dst - dmin * dmin) / v;
        yomawari = { t: -half, half, dmin, v, az0: Math.random() * Math.PI * 2, dir: Math.random() < 0.5 ? 1 : -1, next: 0 }; } }
    else { const y = yomawari; y.t += dt; y.next -= dt;
      if (y.t > y.half || night < 0.4) { yomawari = null; yomawariT = 120 + Math.random() * 180; }
      else if (y.next <= 0) { y.next = 5.5 + Math.random() * 2.5; const along = y.v * y.t, d = Math.hypot(y.dmin, along), az = y.az0 + y.dir * Math.atan2(along, y.dmin);
        chon(d, az, yaw, hush); if (SND.inu_1_naka && d < 50 && ame < 0.3 && Math.random() < 0.25) inuBout(d + 15 + Math.random() * 30, az + (Math.random() - 0.5) * 1.2, yaw, true, 1.2); } }
    // 犬：夜に遠く（60〜250m）で 2〜5 声。町は 35〜110 秒おき、道中は 70〜180 秒おき。3 回に 1 回ほど別の犬が答える。昼は町でまれに（2.5〜6 分おき）。雨の日は鳴かない
    if (!SND.inu_1_naka) return;
    if (ame > 0.3) { inuT = Math.max(inuT, 20); return; }
    const day = night < 0.3; if (day && !MACHI) return;
    if ((inuT -= dt) < 0) { inuT = day ? 150 + Math.random() * 210 : MACHI ? 35 + Math.random() * 75 : 70 + Math.random() * 110;
      const d = 60 + Math.random() * (day ? 120 : 190), az = Math.random() * Math.PI * 2; inuBout(d, az, yaw, false, 0);
      if (Math.random() < 0.35) inuBout(d + 30 + Math.random() * 80, az + Math.PI * (0.4 + Math.random() * 1.2), yaw, false, 1.5 + Math.random() * 2); }
  }
  // 雨：細かい雨の地の音（800〜6000Hz の雑音）と、しずくの粒（2〜5kHz の短い音を 1 秒に約 70）を 8 秒で繰り返す（make_sounds.mjs の ame.wav と同じ作り方）
  function makeRain() {
    const src = noiseSource(), hp = ac.createBiquadFilter(), lp = ac.createBiquadFilter(), g = ac.createGain(); hp.type = "highpass"; hp.frequency.value = 800; lp.type = "lowpass"; lp.frequency.value = 6000; g.gain.value = 0;
    src.connect(hp); hp.connect(lp); lp.connect(g);
    const n = ac.sampleRate * 8, buf = ac.createBuffer(1, n, ac.sampleRate), d = buf.getChannelData(0);
    for (let k = 0; k < 8 * 70; k++) { const at = Math.floor(Math.random() * (n - 400)), a = 0.15 + Math.random() * 0.5, L = 60 + Math.floor(Math.random() * 120) * 2;
      for (let j = 0; j < L; j++) d[at + j] += (Math.random() * 2 - 1) * a * Math.exp(-j / (L * 0.25)); }
    const ds = ac.createBufferSource(), bp = ac.createBiquadFilter(), dg = ac.createGain(); ds.buffer = buf; ds.loop = true; bp.type = "bandpass"; bp.frequency.value = 3200; bp.Q.value = 1.2; dg.gain.value = 0.35;
    ds.connect(bp); bp.connect(dg); dg.connect(g); ds.start(); g.connect(master); return { g };
  }
  // 鐘：録音の鐘（少し低くして大きな鐘に）に、合成した長い余韻を重ねる。録音がなければ合成だけ
  function bell(when) {
    const rec = sample("bell", when, 0.9, 0.8);
    const parts = [[110, 1.0, 9], [221, 0.55, 7], [297, 0.35, 5], [412, 0.25, 4], [563, 0.12, 3]];
    for (const [f, a, dec] of parts) {
      const o = ac.createOscillator(), g = ac.createGain(); o.frequency.value = f * (1 + (Math.random() - 0.5) * 0.004);
      g.gain.setValueAtTime(0, when); g.gain.linearRampToValueAtTime(a * (rec ? 0.15 : 0.35), when + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, when + dec);
      o.connect(g); g.connect(master); o.start(when); o.stop(when + dec + 0.1);
    }
  }
  // 烏：のこぎり波を、声の響き（帯域）に通し、音の高さを下げながら「カァ」
  function crow() {
    const t = ac.currentTime, n = 1 + Math.floor(Math.random() * 3);
    for (let k = 0; k < n; k++) {
      const s = t + k * 0.55, o = ac.createOscillator(), f = ac.createBiquadFilter(), g = ac.createGain();
      o.type = "sawtooth"; o.frequency.setValueAtTime(620, s); o.frequency.exponentialRampToValueAtTime(420, s + 0.35);
      f.type = "bandpass"; f.frequency.value = 1300; f.Q.value = 4;
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.05, s + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, s + 0.4);
      o.connect(f); f.connect(g); g.connect(master); o.start(s); o.stop(s + 0.45);
    }
  }
  // 足音：短い雑音の打音。土は低く柔らかく、橋板は高めで乾いた響き
  function step(wood) {
    const t = ac.currentTime, len = Math.floor(ac.sampleRate * 0.12), buf = ac.createBuffer(1, len, ac.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * (wood ? 0.12 : 0.25)));
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
    s.buffer = buf; f.type = wood ? "bandpass" : "lowpass"; f.frequency.value = wood ? 900 : 380; f.Q.value = wood ? 5 : 0.7;
    g.gain.value = (wood ? 0.5 : 0.35) * (0.8 + Math.random() * 0.4);
    s.connect(f); f.connect(g); g.connect(master); s.start(t);
  }

  // ひづめ・羽ばたき（7.9-04。見物で馬・鳶になるとき）：Godot 版の音（tools/godot/make_sounds.mjs）と同じ式で、はじめて使うときに作る
  // ひづめ：地面を打つ低い「ドッ」に、ひづめの中の空所が鳴る「ポッ」。橋板は、板の鳴りを長めに。羽ばたき「バサッ」：打ちおろし（低く強い）と、打ち上げ（高く弱い）の空気の音
  const NARU = {};
  const obi = (f, Q) => { let a1, a2, b, x1 = 0, x2 = 0, y1 = 0, y2 = 0; const set = (v) => { const w = 2 * Math.PI * Math.min(v, ac.sampleRate * 0.49) / ac.sampleRate, al = Math.sin(w) / (2 * Q), a0 = 1 + al; b = al / a0; a1 = (-2 * Math.cos(w)) / a0; a2 = (1 - al) / a0; };
    set(f); const run = (x) => { const y = b * x - b * x2 - a1 * y1 - a2 * y2; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; }; run.set = set; return run; };
  function tsukuru(sec, peak, end, fn) { const SR = ac.sampleRate, n = Math.floor(SR * sec), buf = ac.createBuffer(1, n, SR), x = buf.getChannelData(0); let pk = 0; for (let i = 0; i < n; i++) { x[i] = fn(i / SR, Math.random() * 2 - 1, i, SR); pk = Math.max(pk, Math.abs(x[i])); } for (let i = 0; i < n; i++) x[i] *= (peak / pk) * Math.min(1, (n - i) / (SR * end)); return buf; }
  const makeHizume = (wood, v) => { const f0 = (wood ? 215 : 150) * (0.94 + v * 0.04), pok = obi((wood ? 760 : 620) * (0.92 + v * 0.055), wood ? 6 : 4), suna = obi(2400, 0.8), e = Math.exp; let ph = 0;
    return tsukuru(wood ? 0.22 : 0.15, 0.6, 0.01, (t, n, i, SR) => { ph += (f0 * (0.62 + 0.38 * e(-t / 0.02))) / SR; return Math.min(1, t / 0.0015) * (Math.sin(2 * Math.PI * ph) * e(-t / (wood ? 0.040 : 0.026)) * 0.55 + pok(n * e(-t / 0.006)) * (wood ? 2.6 : 2.0) + (wood ? Math.sin(2 * Math.PI * f0 * 2.76 * t) * e(-t / 0.022) * 0.22 : suna(n) * e(-t / 0.030) * 0.10)); }); };
  const makeHabataki = (v) => { const lo = obi(420 * (0.92 + v * 0.08), 0.9), hi = obi(1700 * (0.94 + v * 0.06), 0.8);
    return tsukuru(0.34, 0.5, 0.02, (t, n, i) => { const a = t < 0.045 ? Math.pow(t / 0.045, 1.6) : Math.exp(-(t - 0.045) / 0.040), b = 0.40 * Math.exp(-(((t - 0.205) / 0.036) ** 2)); if (i % 32 === 0) lo.set((420 + 380 * Math.min(1, a)) * (0.92 + v * 0.08));
      return lo(n) * a * 1.5 + hi(n) * (a * 0.55 + b) * (0.72 + 0.28 * Math.sin(2 * Math.PI * (58 + v * 5) * t)); }); };
  function naraNaru(k, n, make, gain, rate) { const L = NARU[k] || (NARU[k] = Array.from({ length: n }, (_, v) => make(v))), s = ac.createBufferSource(), g = ac.createGain(); s.buffer = L[Math.floor(Math.random() * n)]; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g); g.connect(master); s.start(); }

  // ページが隠れたら（別のタブ・アプリに切り替えたら）音を止め、戻ったら再開する
  document.addEventListener("visibilitychange", () => { if (!ac || !on) return; if (document.hidden) ac.suspend(); else ac.resume(); });

  E.Audio = {
    get on() { return on; },
    // 音を始める／止める（クリックの中で呼ぶ）
    toggle() {
      if (!ac) {
        ac = new (window.AudioContext || window.webkitAudioContext)();
        master = ac.createGain(); master.gain.value = 0.8; master.connect(ac.destination);
        crowd = bed("bandpass", 650, 0.6); wind = bed("lowpass", 420, 0.5); river = bed("highpass", 1800, 0.4);
        // 話し声：8人分を、こもらせて（遠くの声）まとめる
        const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 2400; voices = ac.createGain(); voices.gain.value = 0; voices.connect(lp); lp.connect(master);
        for (let i = 0; i < 8; i++) talkers.push(talker());
        loadSamples();
        // 虫：高い音を細かく震わせる（鈴虫のように）
        const o = ac.createOscillator(), am = ac.createOscillator(), amg = ac.createGain(), g = ac.createGain();
        o.frequency.value = 4100; am.frequency.value = 28; amg.gain.value = 0.5; g.gain.value = 0;
        am.connect(amg); const base = ac.createGain(); base.gain.value = 0.5; amg.connect(base.gain); o.connect(base); base.connect(g); g.connect(master); o.start(); am.start();
        insects = { g };
        rainBed = makeRain();
      }
      on = !on;
      if (on) ac.resume(); else ac.suspend();
      return on;
    },
    // 毎コマ：まわりの様子に合わせて音量を変える
    // s = { people: 近くの人の数, water: 水までの距離(m), night: 0〜1, season, day: 昼か, ame: 雨の量 0〜1（tenki.js）, yaw: 見ている向き（北から時計回り） }
    update(dt, s) {
      if (!on || !ac) return;
      const ame = s.ame || 0, hush = 1 - 0.6 * Math.min(1, ame * 2); // 雨の日は町の音を弱める
      ramp(crowd.g.gain, Math.min(0.3, s.people / 90) * (1 - s.night * 0.85) * hush);                    // 雑踏（足音・衣ずれ）
      ramp(voices.gain, Math.min(0.22, s.people / 120) * (1 - s.night * 0.8) * hush, 0.8);               // 話し声
      const speak = Math.min(talkers.length, Math.round(s.people / 6));                                   // 人が多いほど、話す人を増やす
      talkers.forEach((t, i) => { if (i < speak && t.next < ac.currentTime + 0.5) phrase(t); });
      const hy = this.hayasa || 0; ramp(wind.g.gain, 0.05 + (s.season === "fuyu" ? 0.08 : 0) + s.night * 0.04 + hy * 0.22, hy ? 0.4 : 1.5); // 風（鳶・馬で速く動くほど、耳もとの風を強く）
      wind.f.frequency.setTargetAtTime(350 + Math.sin(ac.currentTime * 0.3) * 120 + hy * 380, ac.currentTime, hy ? 0.4 : 1);
      ramp(river.g.gain, Math.max(0, 1 - s.water / 30) * 0.12);                                            // 川の水音
      ramp(insects.g.gain, ((s.season === "natsu" || s.season === "aki") ? s.night * 0.025 : 0) * (1 - Math.min(1, ame * 2)), 1); // 虫（雨の夜は鳴かない）
      ramp(rainBed.g.gain, ame > 0.02 ? (0.05 + 0.13 * ame) * 1.6 : 0, 2);                                // 雨（小雨・大雨）
      if (s.day && ame < 0.02 && (crowTimer -= dt) < 0) { crowTimer = 8 + Math.random() * 20; crow(); }  // 烏（雨の日は鳴かない）
      yoru(dt, s.night, ame, hush, s.yaw || 0);                                                           // 夜回り・犬
    },
    // 足軽が1歩進んだ
    footstep(wood) { if (on && ac) step(wood); },
    hayasa: 0, // 鳶・馬の速さ（0〜1。風の音に使う）
    hizume(wood, gain, rate) { if (on && ac) naraNaru(wood ? "ita" : "tsuchi", 4, (v) => makeHizume(wood, v), gain, rate); }, // 馬のひづめが着いた
    habataki(gain, rate) { if (on && ac) naraNaru("ha", 3, makeHabataki, gain, rate); }, // 鳶が翼を打ちおろした
    // 刻が変わったら時の鐘（捨て鐘3つ＋刻の数）
    koku(name, count) {
      if (!on || !ac || name === lastKoku) { lastKoku = name; return; }
      lastKoku = name;
      let t = ac.currentTime + 0.2;
      for (let i = 0; i < 3; i++) { bell(t); t += 2.2; }   // 捨て鐘
      t += 1.5;
      for (let i = 0; i < count; i++) { bell(t); t += 3.0; }
    },
  };
})();
