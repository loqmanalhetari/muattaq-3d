/*
 * Sablemoor Cold Brew — a one-page project in live 3D (tickets/SC-09.md, docs/scenes-build.md).
 *
 * One pinned stage; the scroll drives the bottles, not the page. Four acts over
 * 6.4 screens of scroll, a light of the room each, and a footer after them:
 *
 *   act 1  0.0–2.4  three bottles on a ring. Black stands in front and turns once; then
 *                   the ring turns a third and Oat Latte comes forward, its colour floods
 *                   the room; then Vanilla Cream
 *   act 2  2.4–3.6  Black in detail on coffee, a lamp behind the glass: it turns with the
 *                   scroll and three lines come up at three places on it
 *   act 3  3.6–5.65 «SLOW.» on the wall. A glass is slid in along the counter, ice falls
 *                   into it, the cap flies off, Black pours and the level climbs, the ice
 *                   floats; then Oat Latte pours the light into the dark
 *   act 4  5.65–6.4 the three and the glass stand on the counter; the line, the button
 *
 * The background is a place: a bar. A plastered wall with a shelf of bottles out of focus,
 * a counter of dark wet stone, the light of a window with blinds lying across both. It is
 * drawn inside the WebGL scene (two planes, one shader), not in the markup: three.js lets
 * glass refract only what was drawn into the same scene, and here the bar has to be seen
 * through the bottle. A flood is the light of the room changing, in a circle that grows
 * from a bottle. There is no giant name behind the bottles: the name is on the label and
 * in the bar of the page; the place and the bottle hold the first screen by themselves.
 *
 * Everything is made here. The bottle and the glass are profiles turned round an axis; one
 * material does the glass and what is in it — where the wall has coffee behind it, the
 * light is absorbed along the chord of the vessel (dark in the middle, amber at the edge),
 * and the drink stands level whatever the bottle does. The glass has a wall with a
 * thickness and a heavy foot; the ice is five blocks, each of its own shape, with a cloudy
 * heart, cracks and bubbles found along the eye's ray through the block. The labels are
 * painted on a 2D canvas, the condensation is a height field turned into a normal map, the
 * studio is a window with blinds and a few light panels rendered into an environment map.
 * No models, no photos, no HDRI files.
 *
 * A classic script: Chrome does not load a module script from file://, and a dynamic
 * import() inside a classic one goes through the import map all the same.
 */
(async function () {
  "use strict";

  const root = document.documentElement;
  root.classList.remove("no-js");
  const sceneEl = document.getElementById("scene");
  const stage = document.getElementById("stage");
  const canvas = document.getElementById("gl");
  const query = new URLSearchParams(location.search);

  // Reduced motion: no pinned stage and no long scroll — a still of each act instead.
  const REDUCED =
    query.has("still") || matchMedia("(prefers-reduced-motion: reduce)").matches;
  const BENCH = query.has("bench");
  const HUD = query.has("hud") || BENCH;
  const AUTO = query.has("auto") && !REDUCED;
  if (REDUCED) root.classList.add("rm");

  /* ——— The brand (tickets/SC-09.md → «Бренд») ——— */

  const DARK = "#1B120C";
  const CARAMEL = "#C98A4B";
  const CREAM = "#F3E9DC";
  const OAT = "#B98A5E";
  const VANILLA = "#E7D3B1";

  const BRAND = {
    name: "مُعتَّق",
    rest: "قهوة باردة",
    facts: ["استخلاص 18 ساعة", "بدون سكر مضاف", "330 مل"],
  };

  /** A drink: what is in the bottle, and the paper and the inks of its label. */
  const DRINKS = [
    {
      id: "black",
      name: "سوداء معتقة",
      liquid: DARK,
      milk: 0,
      paper: CREAM,
      ink: DARK,
      band: DARK,
      bandInk: CREAM,
      notes: { acidity: "حموضة متزنة", body: "قوام ثقيل وممتلئ", flavors: "شوكولاتة داكنة 85% · لوز محمص · لمسة دخانية" },
    },
    {
      id: "oat",
      name: "لاتيه التمر",
      liquid: OAT,
      milk: 0.96,
      paper: DARK,
      ink: CREAM,
      band: OAT,
      bandInk: DARK,
      notes: { acidity: "خالية من الحموضة", body: "قوام مخملي ناعم", flavors: "حليب شوفان عضوي · دبس تمر خلاص · كراميل" },
    },
    {
      id: "vanilla",
      name: "كريمة الهيل",
      liquid: VANILLA,
      milk: 0.97,
      paper: CARAMEL,
      ink: DARK,
      band: VANILLA,
      bandInk: DARK,
      notes: { acidity: "حموضة عطرية", body: "قوام كريمي غني", flavors: "هيل أخضر ملكي · فانيلا طبيعية · لمسة عنبر" },
    },
  ];

  /**
   * The light of the room. Four colours on the whole page: coffee, oat, vanilla, caramel.
   * `wall` is the wall in the room's own light, `hi` where the window's light lies on it,
   * `lo` in the corners; `top` is the stone of the counter (it stays dark: the bar is the
   * same bar), `ink` the paint of the name on the wall, `ui` the tone the interface takes.
   */
  const TONES = {
    dark: { wall: "#21160F", hi: "#74492A", lo: "#0E0806", top: "#16120F", ink: CREAM, ui: "dark" },
    oat: { wall: OAT, hi: "#DBB189", lo: "#8B623E", top: "#221D19", ink: CREAM, ui: "light" },
    vanilla: { wall: VANILLA, hi: "#FAEFDA", lo: "#BCA177", top: "#26221E", ink: CARAMEL, ui: "light" },
    caramel: { wall: CARAMEL, hi: "#E8AF72", lo: "#955F28", top: "#231D18", ink: CREAM, ui: "light" },
  };

  /* ——— The score, in screens of scroll ——— */

  const T_DETAIL = 2.4;
  const T_POUR = 3.6;
  const T_FINAL = 5.65;
  const T_END = 6.4;

  /** Act 1: the ring turns a third three times — Oat Latte, Vanilla Cream, and Black again for act 2. */
  const STEPS = [
    [0.5, 1.15],
    [1.3, 1.95],
    [2.1, 2.75],
  ];
  /**
   * The floods: a light of the room each, over a stretch of the scroll, growing from a bottle (or the
   * glass: 3). They never overlap — one flood, one event.
   */
  const FLOODS = [
    { tone: "oat", from: 0.66, to: 1.04, by: 1 },
    { tone: "vanilla", from: 1.46, to: 1.84, by: 2 },
    { tone: "dark", from: 2.27, to: 2.66, by: 0 },
    { tone: "caramel", from: T_POUR, to: T_POUR + 0.38, by: 0 },
    { tone: "vanilla", from: T_FINAL, to: T_FINAL + 0.38, by: 3 },
  ];
  /**
   * The lights the room passes, in order, and what is on the wall in each: the phrase, the
   * lamp. There is no name on the wall: it is on the label and in the bar of the page — the
   * place and the bottle hold the first screen by themselves.
   */
  const PASSES = ["dark", ...FLOODS.map((flood) => flood.tone)];
  const PAINT = [
    [0, 0],
    [0, 0],
    [0, 0],
    [0, 1],
    [1, 0],
    [0, 0],
  ];
  /** Act 2: when each of the three lines comes on, and when they all leave. */
  const CALL = [2.8, 3.0, 3.22];
  const CALL_OFF = T_POUR - 0.1;
  /**
   * Act 3, one thing after another. A pour is [the tilt begins, the tilt is at its most,
   * the bottle is upright again]; the stream runs while the drink stands above the lip.
   */
  const GLASS_UP = [T_POUR + 0.36, T_POUR + 0.58];
  /** The ice falls into the glass, a cube after a cube. */
  const ICE_DROP = T_POUR + 0.58;
  const POUR = [
    { in: [T_POUR - 0.06, T_POUR + 0.32], tilt: [T_POUR + 0.98, T_POUR + 1.32, T_POUR + 1.47], cap: T_POUR + 0.93, out: [T_POUR + 1.34, T_POUR + 1.56] },
    { in: [T_POUR + 1.38, T_POUR + 1.58], tilt: [T_POUR + 1.58, T_POUR + 1.84, T_POUR + 1.98], cap: T_POUR + 1.54, out: null },
  ];
  /** How long the milk goes on spreading in the glass after it has begun to fall into it. */
  const CLOUD = 0.38;
  /** How far up the glass each pour brings the drink, in shares of what the glass holds. */
  const POUR_FILL = [0.6, 0.26];
  /** Act 4: when the line and the button come on. */
  const FINAL_ON = T_FINAL + 0.36;
  /** Smoothing of the scroll: 0.08 of the way a frame at 60 a second. */
  const FOLLOW = 5;

  /* ——— Small tools ——— */

  const $$ = (selector, el = document) => [...el.querySelectorAll(selector)];
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  /** cubic-bezier(0.65, 0, 0.35, 1): the camera's curve. */
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const span = (v, a, b) => clamp((v - a) / (b - a));
  const smoothstep = (a, b, v) => {
    const t = clamp((v - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const frameDone = () => new Promise((res) => requestAnimationFrame(() => res()));
  const mulberry = (seed) => () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  /* ——— Type ——— */

  // The brand's pair: Gloock, the face of the label, for every large word; Instrument Sans
  // for the small type (docs/scenes-build.md → «Шрифт проекта»).
  const FACE_DISPLAY = '"Amiri", "Gloock", Georgia, "Times New Roman", serif';
  const FACE_BRAND = FACE_DISPLAY;
  const FACE_TEXT = '"IBM Plex Sans Arabic", "Instrument Sans", "Helvetica Neue", Arial, sans-serif';

  const measureCtx = document.createElement("canvas").getContext("2d");
  /** The width of a word in the display face at 200 px, tracked. */
  function wordWidth(text, track) {
    measureCtx.font = `400 200px ${FACE_DISPLAY}`;
    if (/[\u0600-\u06FF]/.test(text)) {
      return measureCtx.measureText(text).width;
    }
    return measureCtx.measureText(text).width + (text.length - 1) * track * 200;
  }

  async function fontsReady() {
    if (!document.fonts || !document.fonts.load) return;
    const wanted = [
      ['400 80px "Amiri"', "مُعتَّق سوداء معتقة لاتيه التمر كريمة الهيل تَعتِيقٌ بَطِيء."],
      ['600 40px "IBM Plex Sans Arabic"', "قهوة باردة"],
      ['500 40px "IBM Plex Sans Arabic"', "استخلاص 18 ساعة"],
    ];
    try {
      await Promise.race([
        Promise.all(wanted.map(([font, text]) => document.fonts.load(font, text))),
        new Promise((res) => setTimeout(res, 5000)),
      ]);
    } catch {
      // The fallback faces of the stylesheet draw the words then.
    }
  }


  /* ——— The interface: the captions, the pointer, the tones ——— */

  const captions = $$(".caption", stage);
  const uiBlocks = $$("[data-ui]", stage);
  const captionBlock = stage.querySelector(".captions");
  const roll = stage.querySelector(".roll");
  const callouts = $$(".callout", stage);
  const leaders = $$(".leader", stage);
  const finalBlock = stage.querySelector(".final");

  let shown = -2;
  function showState(state) {
    if (state === shown) return;
    shown = state;
    stage.dataset.state = String(state);
    captions.forEach((caption, i) => caption.classList.toggle("is-on", i === state));
    if (roll) roll.style.setProperty("--n", String(clamp(state - 1, 0, 2)));

    // Update tasting notes bar
    const tasteBar = document.getElementById("tastingBar");
    const drinkIdx = clamp(state - 1, 0, 2);
    const d = DRINKS[drinkIdx];
    if (d && d.notes && tasteBar) {
      const ac = document.getElementById("tasteAcidity");
      const bd = document.getElementById("tasteBody");
      const fl = document.getElementById("tasteNotes");
      if (ac) ac.textContent = d.notes.acidity;
      if (bd) bd.textContent = d.notes.body;
      if (fl) fl.textContent = d.notes.flavors;
    }
  }

  // The button of the last act has nowhere real to lead: it takes the page back to its top.
  const pill = stage.querySelector(".pill");
  if (pill) {
    pill.addEventListener("click", (event) => {
      event.preventDefault();
      scrollTo({ top: 0, behavior: REDUCED ? "auto" : "smooth" });
    });
  }

  /** Where on the score each drink stands in front. */
  const STOPS = [0.34, 1.22, 2.02];
  $$("[data-go]", stage).forEach((button) => {
    button.addEventListener("click", () => {
      const range = sceneEl.offsetHeight - stage.clientHeight;
      const top = sceneEl.getBoundingClientRect().top + scrollY;
      scrollTo({ top: top + (STOPS[Number(button.dataset.go)] / T_END) * range, behavior: "smooth" });
    });
  });

  /* ——— three.js ——— */

  let THREE;
  try {
    THREE = await import("three");
  } catch (error) {
    console.error("three.js did not load", error);
    root.classList.add("no-gl");
    return;
  }

  /**
   * Smoothing of edges (MSAA) only on a screen of one pixel to a point. At two the pixels
   * are small enough without it, and in Safari's engine resolving four samples of every
   * pixel of a dense screen costs several milliseconds of each frame. ?aa=1 / ?aa=0 for a check.
   */
  const SMOOTH = query.has("aa") ? query.get("aa") !== "0" : (devicePixelRatio || 1) < 1.5;
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: false,
      antialias: SMOOTH,
      powerPreference: "high-performance",
    });
  } catch (error) {
    console.error("WebGL is not available", error);
    root.classList.add("no-gl");
    return;
  }
  /**
   * Pixels to a point: two at most, and fewer on a very large window — the place behind the
   * bottles is painted by a shader over every pixel of it. That is where the page starts;
   * `density` is what it draws at now: it steps down when frames come late and back up
   * when there is room (see "The density follows the frame"). ?dpr= fixes it for a check.
   */
  const DPR =
    Number(query.get("dpr")) ||
    Math.min(devicePixelRatio || 1, 2, Math.max(1, Math.sqrt(5.6e6 / Math.max(1, innerWidth * innerHeight))));
  const DENSITY_FIXED = query.has("dpr") || query.has("level") || REDUCED;
  /**
   * The steps of quality, from the least to the most. Each has the density of the frame and
   * how the place is painted (the wall and the counter: a shader over every pixel, by far
   * the dearest thing on the page). `place` 0 is sharp: painted in the frame itself, at its
   * density. Otherwise the place is painted once, into the picture the glass refracts, at
   * `place` pixels to a point, and laid behind the bottles from there (`soft`). The
   * bottles, the labels and the glass are drawn at the density of the frame at every step.
   */
  const LEVELS = [
    { density: 1, place: 0.5 },
    { density: 1, place: 0.7 },
    ...[1, 1.25, 1.5, 2]
      .filter((d) => d < DPR - 0.01)
      .concat(DPR)
      .map((d) => ({ density: d, place: 1 })),
  ];
  if (DPR > 1.01) LEVELS.push({ density: DPR, place: 0 });
  /**
   * Safari's engine is the slower with a frame of this many pixels (measured: the same
   * page, the same card), so it starts a step down — the place soft; the others start at
   * the top. Either way the page then follows the frame. ?soft=1 / ?soft=0 and ?level=
   * (a step by its number, from 1) for a check.
   */
  const WEBKIT = /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium|Edg\//.test(navigator.userAgent);
  let level = LEVELS.length - 1;
  if (query.has("soft")) level = LEVELS.findIndex((l) => l.density === DPR && (l.place > 0) === (query.get("soft") !== "0"));
  else if (WEBKIT && !REDUCED && DPR > 1.01) level = LEVELS.length - 2;
  if (query.has("level")) level = Math.round(Number(query.get("level"))) - 1;
  if (!(level >= 0 && level < LEVELS.length)) level = LEVELS.length - 1;
  let density = LEVELS[level].density;
  let soft = LEVELS[level].place > 0;
  /**
   * The picture the glass refracts has a pixel to a point of the screen (at a density of
   * two, half the frame across): it is seen bent and tinted anyway. ?refract= sets its
   * share of the frame for a check.
   */
  const REFRACT_SCALE = Number(query.get("refract")) || 0;
  const behindScale = () =>
    REFRACT_SCALE ? density * REFRACT_SCALE : LEVELS[level].place || Math.max(1, density * 0.5);
  renderer.setPixelRatio(density);
  renderer.setClearColor(new THREE.Color(DARK), 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  // Khronos Neutral, as on the Fizzbrook page: ACES washes a product's own colours out
  // beside a wall of the exact brand colour.
  const TONE = query.get("tone") || "neutral";
  renderer.toneMapping =
    TONE === "aces"
      ? THREE.ACESFilmicToneMapping
      : TONE === "agx"
        ? THREE.AgXToneMapping
        : THREE.NeutralToneMapping;
  renderer.toneMappingExposure = Number(query.get("exposure")) || 0.98;

  const MAX_ANISO = renderer.capabilities.getMaxAnisotropy();
  const SMALL = Math.min(innerWidth, innerHeight) < 700;
  /** Label pixels to a unit of the drawing: 1 on a dense desktop screen, half on a phone or a 1x screen. */
  const LABEL_SCALE = !SMALL && stage.clientHeight * DPR >= 1400 ? 1 : 0.5;

  // The label canvases are let go after upload, so a lost context is a reload, not a repaint.
  canvas.addEventListener("webglcontextlost", (event) => event.preventDefault());
  canvas.addEventListener("webglcontextrestored", () => location.reload());

  /* ——— Shapes. 1 unit = 100 mm ——— */

  /** The bottle: 330 ml, Ø 62 mm, 150 mm of glass and a crown cap on it. */
  const R = 0.31;
  const HG = 1.5;
  const HB = 1.514;
  const MID = HB / 2;
  /** The stretch of the bottle the drink can stand in, and how far up it a full one is. */
  const FILL_LO = 0.05;
  const FILL_HI = 1.25;
  const F_FULL = (1.2 - FILL_LO) / (FILL_HI - FILL_LO);
  /** The mouth: its height and the radius of its bore. */
  const LIP_Y = 1.5;
  const LIP_R = 0.1;
  /** The paper label: a third of the way round, on the straight of the body. */
  const LABEL_Y0 = 0.165;
  const LABEL_Y1 = 0.745;
  const LABEL_ARC = 0.36;
  const LABEL_R = R + 0.0016;
  /** The label's drawing units: 4096 to the whole turn of the bottle. */
  const U = Math.round(4096 * LABEL_ARC);
  const V = Math.round((4096 * (LABEL_Y1 - LABEL_Y0)) / (2 * Math.PI * LABEL_R));
  const SEGMENTS = 144;

  /** The glass: a straight tumbler, 100 mm tall, a heavy foot. */
  const GH = 1.0;
  const G_FOOT = 0.165;
  const G_BRIM = 0.94;
  /** The wall is 3.4 mm of glass: the bore, in shares of the outside. */
  const G_WALL = 0.092;
  const glassInner = (y) => lerp(0.286, 0.336, clamp((y - 0.2) / 0.79));

  /** A smooth run through the given points of a profile. */
  function run(points, steps) {
    return new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(steps);
  }
  const straight = (from, to, steps) =>
    Array.from({ length: steps }, (_, k) => {
      const t = (k + 1) / steps;
      return new THREE.Vector2(lerp(from[0], to[0], t), lerp(from[1], to[1], t));
    });

  /**
   * A body of revolution. Besides what LatheGeometry gives, each point carries what the glass
   * material needs to know about the wall there (`tag` → aVessel): the radius, whether the
   * drink can stand behind it, whether the glass is solid there (a foot, a heel).
   */
  function lathe(points, segments, height, tag) {
    const n = points.length;
    const ring = segments + 1;
    const position = new Float32Array(n * ring * 3);
    const normal = new Float32Array(n * ring * 3);
    const uv = new Float32Array(n * ring * 2);
    const vessel = new Float32Array(n * ring * 3);

    const segNormal = [];
    for (let j = 0; j < n - 1; j++) {
      const dx = points[j + 1].x - points[j].x;
      const dy = points[j + 1].y - points[j].y;
      const len = Math.hypot(dx, dy) || 1;
      segNormal.push([dy / len, -dx / len]);
    }
    for (let j = 0; j < n; j++) {
      const a = segNormal[Math.max(0, j - 1)];
      const b = segNormal[Math.min(n - 2, j)];
      let nr = a[0] + b[0];
      let ny = a[1] + b[1];
      if (points[j].x < 1e-6) nr = 0;
      const len = Math.hypot(nr, ny) || 1;
      nr /= len;
      ny /= len;
      const [liquid, solid] = tag(points[j], j);
      for (let i = 0; i < ring; i++) {
        const phi = (i / segments) * Math.PI * 2;
        const sin = Math.sin(phi);
        const cos = Math.cos(phi);
        const k = j * ring + i;
        position.set([points[j].x * sin, points[j].y, points[j].x * cos], k * 3);
        normal.set([nr * sin, ny, nr * cos], k * 3);
        uv.set([i / segments, points[j].y / height], k * 2);
        vessel.set([points[j].x, liquid, solid], k * 3);
      }
    }
    const index = [];
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < segments; i++) {
        const a = j * ring + i;
        const b = a + 1;
        const c = a + ring;
        const d = c + 1;
        index.push(a, b, d, a, d, c);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(normal, 3));
    geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
    geometry.setAttribute("aVessel", new THREE.BufferAttribute(vessel, 3));
    geometry.setIndex(index);
    return geometry;
  }

  /** The bottle: a pushed-up bottom, a heel, a straight body, a round shoulder, a short neck, a crown finish. */
  function bottleGeometry() {
    const bottom = run(
      [
        [0, 0.035],
        [0.1, 0.032],
        [0.19, 0.02],
        [0.245, 0.006],
        [0.268, 0],
        [0.29, 0.006],
        [0.304, 0.024],
        [0.31, 0.05],
        [0.31, 0.075],
      ],
      40,
    );
    const body = straight([0.31, 0.075], [0.31, 0.84], 10);
    const shoulder = run(
      [
        [0.31, 0.84],
        [0.309, 0.87],
        [0.3, 0.915],
        [0.278, 0.965],
        [0.243, 1.01],
        [0.203, 1.05],
        [0.17, 1.085],
        [0.15, 1.12],
        [0.14, 1.16],
        [0.135, 1.22],
        [0.131, 1.3],
        [0.13, 1.38],
      ],
      72,
    );
    shoulder.shift();
    const finish = run(
      [
        [0.13, 1.38],
        [0.13, 1.4],
        [0.137, 1.41],
        [0.147, 1.418],
        [0.151, 1.43],
        [0.147, 1.442],
        [0.138, 1.449],
        [0.133, 1.456],
        [0.133, 1.468],
        [0.139, 1.474],
        [0.145, 1.484],
        [0.1445, 1.493],
        [0.137, 1.499],
        [0.125, 1.5],
        [0.112, 1.498],
        [0.104, 1.49],
        [0.101, 1.47],
      ],
      56,
    );
    finish.shift();
    const bore = straight([0.101, 1.47], [0.1, 1.24], 3);
    const outer = bottom.length + body.length + shoulder.length;
    const lipTop = outer + finish.length - 5;
    const points = [...bottom, ...body, ...shoulder, ...finish, ...bore];
    points[0].x = 0;
    const geometry = lathe(points, SEGMENTS, HG, (point, j) => {
      if (j >= lipTop) return [0, 0];
      const liquid = smoothstep(0.045, 0.075, point.y) * (1 - smoothstep(1.36, 1.41, point.y));
      const solid = Math.max(1 - smoothstep(0.03, 0.07, point.y), 0.7 * smoothstep(1.4, 1.43, point.y));
      return [liquid, solid];
    });
    geometry.translate(0, -MID, 0);
    return geometry;
  }

  /** The crown cap: a low dome and a skirt of twenty-one flutes. */
  function capGeometry() {
    const profile = run(
      [
        [0, 1.514],
        [0.08, 1.514],
        [0.122, 1.512],
        [0.142, 1.505],
        [0.152, 1.493],
        [0.157, 1.478],
        [0.162, 1.465],
        [0.167, 1.456],
      ],
      30,
    );
    profile[0].x = 0;
    const segments = 168;
    const n = profile.length;
    const position = new Float32Array(n * segments * 3);
    const colour = new Float32Array(n * segments * 3);
    const copper = new THREE.Color(0xd9a06a);
    const print = new THREE.Color(DARK);
    for (let j = 0; j < n; j++) {
      const { x, y } = profile[j];
      const skirt = smoothstep(1.508, 1.47, y);
      // The disc printed on the crown: the dark of the mark.
      const tint = y > 1.5 && x < 0.096 ? print : copper;
      for (let i = 0; i < segments; i++) {
        const phi = (i / segments) * Math.PI * 2;
        const flute = 0.5 + 0.5 * Math.cos(phi * 21);
        const r = x * (1 + skirt * (0.075 * flute - 0.02));
        const k = j * segments + i;
        position.set([r * Math.sin(phi), y, r * Math.cos(phi)], k * 3);
        colour.set([tint.r, tint.g, tint.b], k * 3);
      }
    }
    const index = [];
    for (let j = 0; j < n - 1; j++) {
      for (let i = 0; i < segments; i++) {
        const a = j * segments + i;
        const b = j * segments + ((i + 1) % segments);
        const c = a + segments;
        const d = b + segments;
        // The profile runs down from the crown, so the faces are wound the other way round.
        index.push(a, d, b, a, c, d);
      }
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", new THREE.BufferAttribute(position, 3));
    geometry.setAttribute("color", new THREE.BufferAttribute(colour, 3));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.translate(0, -LIP_Y, 0);
    return geometry;
  }

  /** The glass, in two: its outside up to the brim, and the brim with the inside. */
  function glassGeometries() {
    const foot = run(
      [
        [0, 0],
        [0.2, 0],
        [0.285, 0.002],
        [0.305, 0.012],
        [0.314, 0.03],
        [0.317, 0.055],
      ],
      20,
    );
    const wall = straight([0.317, 0.055], [0.37, 0.975], 12);
    const brim = run(
      [
        [0.37, 0.975],
        [0.3705, 0.99],
        [0.366, 0.998],
        [0.358, 1.0],
      ],
      8,
    );
    brim.shift();
    const outerPoints = [...foot, ...wall, ...brim];
    outerPoints[0].x = 0;
    const outer = lathe(outerPoints, SEGMENTS, GH, (point) => [
      smoothstep(G_FOOT - 0.012, G_FOOT + 0.022, point.y) * (1 - smoothstep(0.955, 0.985, point.y)),
      1 - smoothstep(G_FOOT - 0.03, G_FOOT + 0.006, point.y),
    ]);
    const lip = run(
      [
        [0.358, 1.0],
        [0.345, 0.998],
        [0.337, 0.989],
      ],
      6,
    );
    const inside = straight([0.337, 0.989], [0.286, 0.2], 10);
    const floor = run(
      [
        [0.286, 0.2],
        [0.282, 0.18],
        [0.266, 0.167],
        [0.22, G_FOOT],
        [0.001, G_FOOT],
      ],
      14,
    );
    floor.shift();
    const inner = lathe([...lip, ...inside, ...floor], SEGMENTS, GH, () => [0, 0]);
    outer.translate(0, -GH / 2, 0);
    inner.translate(0, -GH / 2, 0);
    return { outer, inner };
  }

  /**
   * A block of ice. Not a cube: a lump out of a tray that has stood a while — its edges
   * melted round, its faces swollen and dented, a corner or an edge knocked off. The shape
   * is a radius by direction, so the surface is one skin with true normals everywhere.
   * `half` is half of its width, height and depth; `chips` are the planes that cut it.
   */
  function iceGeometry(seed, half, chips, number) {
    const geometry = new THREE.BoxGeometry(1, 1, 1, 12, 12, 12);
    const position = geometry.attributes.position;
    const normal = geometry.attributes.normal;
    const random = mulberry(seed);
    const ph = Array.from({ length: 8 }, () => random() * Math.PI * 2);
    const softMin = (a, b, k) => -Math.log(Math.exp(-a / k) + Math.exp(-b / k)) * k;
    const shape = (d, out) => {
      const power = 4.6;
      let r = Math.pow(
        Math.pow(Math.abs(d.x / half[0]), power) +
          Math.pow(Math.abs(d.y / half[1]), power) +
          Math.pow(Math.abs(d.z / half[2]), power),
        -1 / power,
      );
      // Swell and dent: slow over the whole block, finer over its faces.
      r *=
        1 +
        0.05 * Math.sin(d.x * 2.3 + ph[0]) * Math.sin(d.y * 2.1 + ph[1]) +
        0.04 * Math.sin(d.z * 2.6 + ph[2]) * Math.sin(d.x * 1.7 + ph[3]) +
        0.02 * Math.sin(d.y * 5.3 + ph[4]) * Math.sin(d.z * 4.7 + ph[5]) +
        0.012 * Math.sin(d.x * 7.1 + d.z * 3.1 + ph[6]);
      // A chip: the block ends at a plane, with the crease a little melted.
      for (const chip of chips) {
        const along = d.x * chip[0] + d.y * chip[1] + d.z * chip[2];
        if (along > 0.02) r = softMin(r, chip[3] / along, 0.006);
      }
      return out.copy(d).multiplyScalar(r);
    };
    const d = new THREE.Vector3();
    const t1 = new THREE.Vector3();
    const t2 = new THREE.Vector3();
    const a = new THREE.Vector3();
    const b = new THREE.Vector3();
    const c = new THREE.Vector3();
    const e = new THREE.Vector3();
    const q = new THREE.Vector3();
    const step = 0.02;
    for (let k = 0; k < position.count; k++) {
      d.fromBufferAttribute(position, k).normalize();
      t1.set(d.y, -d.x, 0);
      if (t1.lengthSq() < 0.01) t1.set(0, d.z, -d.y);
      t1.normalize();
      t2.crossVectors(d, t1);
      shape(q.copy(d).addScaledVector(t1, step).normalize(), a);
      shape(q.copy(d).addScaledVector(t1, -step).normalize(), b);
      shape(q.copy(d).addScaledVector(t2, step).normalize(), c);
      shape(q.copy(d).addScaledVector(t2, -step).normalize(), e);
      a.sub(b);
      c.sub(e);
      a.cross(c).normalize();
      if (a.dot(d) < 0) a.negate();
      normal.setXYZ(k, a.x, a.y, a.z);
      shape(d, q);
      position.setXYZ(k, q.x, q.y, q.z);
    }
    const vessel = new Float32Array(position.count * 3);
    const size = Math.max(...half);
    for (let k = 0; k < position.count; k++) vessel.set([size, 1, 1], k * 3);
    geometry.setAttribute("aVessel", new THREE.BufferAttribute(vessel, 3));
    // Half the block and its number: for the piece of the ice map that is its own, and for
    // telling it from its neighbours.
    const ice = new Float32Array(position.count * 4);
    for (let k = 0; k < position.count; k++) ice.set([half[0], half[1], half[2], number], k * 4);
    geometry.setAttribute("aIce", new THREE.BufferAttribute(ice, 4));
    return geometry;
  }

  /* ——— The glass material: glass, and what stands behind it ——— */

  /**
   * MeshPhysicalMaterial made into glass by hand. three.js has `transmission` for that, but
   * it bends the view by one constant thickness, and it draws the picture to refract into a
   * target with 4× smoothing that it resolves at every frame — in Safari's engine that step
   * alone cost more than the rest of the page. So the material is an ordinary one, and what
   * is behind the glass is read from a picture the page draws itself (uBehind, see "The
   * picture the glass refracts"). A bottle, a glass and a block of ice then get what they want:
   *   · where the wall has the drink behind it (below the level — a height in the world, so
   *     the drink stays level in a leaning bottle), the light is absorbed along the chord
   *     of the vessel: near black in the middle, amber where the chord is short;
   *   · the same chord is the lens: a full bottle turns over what is behind it, an empty
   *     wall only pulls at it near the edge;
   *   · a glass has a wall with a thickness (uThick): seen edge-on, beyond the bore, the eye
   *     is in glass alone — a band along each side that bends the room its own way, with
   *     the dark line of the bore inside it; and a heavy foot of solid glass, a lens;
   *   · the drink climbs the glass a little where it meets it, and cold glass mists over
   *     and beads where the drink stands behind it (uDew) — the beads, the runs and the film
   *     of mist are the photograph of condensation: its relief and its roughness;
   *   · a milky drink does not let the view through: it is lit like a body; in the glass,
   *     milk comes down into coffee in clouds (uCloud);
   *   · ice is solid (uSolid): the lens of a block, clear, with what is frozen into it —
   *     two or three planes of cracks and a cluster of bubbles. They are the photograph of
   *     one clear block (uIceIn), met along the eye's ray through our block, in the block's
   *     own space, so they shift as the block turns. That photograph has the edges of its
   *     own block round it, so it is not laid as a tile: every block takes its own cutting
   *     from the middle of it. The skin of a block is another photograph (uIceMap), far out
   *     of focus and laid from three sides: by its brightness the slow relief of melting
   *     ice and a little roughness. What is frozen in scatters: it is pale against the dark
   *     and grey against the light. The blocks shade one another (uIceAt): little light
   *     gets between two that touch, and a block between a place and the window keeps the
   *     window off it. Under the surface of the drink ice takes the drink's colour, and
   *     just over it shows the drink through itself.
   */
  const VESSEL_PARS = /* glsl */ `
    uniform float uLevel;
    uniform vec3 uSigma;
    uniform float uMilk;
    uniform vec3 uMilkCol;
    uniform float uWall;
    uniform vec2 uBend;
    uniform vec3 uGlass;
    uniform float uScale;
    uniform vec4 uCloud;
    uniform float uSolid;
    uniform float uSunk;
    uniform float uPath;
    uniform float uFrost;
    uniform float uEdge;
    uniform float uThick;
    uniform float uFloor;
    uniform float uDew;
    uniform float uMist;
    uniform float uTime;
    uniform sampler2D uBehind;
    uniform float uBehindLod;
    uniform float uBlur;
    uniform mat4 projectionMatrix;
    uniform sampler2D uIceMap;
    uniform sampler2D uIceIn;
    uniform float uIceRelief;
    uniform float uBase;
    uniform vec3 uIceAt[ 5 ];
    uniform vec3 uSun;
    varying vec3 vVessel;
    varying vec3 vObj;
    varying vec3 vObjN;
    varying vec3 vObjCam;
    varying vec3 vWorldAt;
    varying vec4 vIce;

    // What is behind the glass, at a place on the screen: sharp through clear glass, from a
    // smaller copy of the picture through a rough or misted one.
    vec3 sbSeen( vec2 uv, float rough ) {
      return textureLod( uBehind, uv, uBehindLod * rough * uBlur ).rgb;
    }

    float sbHash( vec3 p ) {
      p = fract( p * 0.3183099 + 0.1 );
      p *= 17.0;
      return fract( p.x * p.y * p.z * ( p.x + p.y + p.z ) );
    }
    float sbNoise( vec3 x ) {
      vec3 i = floor( x );
      vec3 f = fract( x );
      f = f * f * ( 3.0 - 2.0 * f );
      return mix(
        mix( mix( sbHash( i ), sbHash( i + vec3( 1.0, 0.0, 0.0 ) ), f.x ),
             mix( sbHash( i + vec3( 0.0, 1.0, 0.0 ) ), sbHash( i + vec3( 1.0, 1.0, 0.0 ) ), f.x ), f.y ),
        mix( mix( sbHash( i + vec3( 0.0, 0.0, 1.0 ) ), sbHash( i + vec3( 1.0, 0.0, 1.0 ) ), f.x ),
             mix( sbHash( i + vec3( 0.0, 1.0, 1.0 ) ), sbHash( i + vec3( 1.0, 1.0, 1.0 ) ), f.x ), f.y ),
        f.z );
    }

    // The film of mist on the wall at this place — none in a bead or in the track of a run.
    float sbFilm = 0.0;
    // What of the ice map lies on the skin of a block at this place.
    float sbSkin = 0.0;

    // The skin: a block takes its own piece of the ice map, turned, scaled and shifted by
    // its number. The picture is 170 mm of ice, give or take a tenth; p is in units of 100 mm.
    vec2 sbPiece( vec2 p, float n ) {
      float a = n * 2.399 + 0.6;
      float c = cos( a );
      float s = sin( a );
      return mat2( c, - s, s, c ) * p * ( 0.53 + 0.12 * fract( n * 0.618 ) ) + vec2( 0.173 + n * 0.381, 0.642 + n * 0.273 );
    }

    // The same map as relief: a surface pushed out by h, lit as such.
    vec3 sbBump( vec3 at, vec3 n, float h, float deep ) {
      vec3 dx = dFdx( at );
      vec3 dy = dFdy( at );
      vec3 r1 = cross( dy, n );
      vec3 r2 = cross( n, dx );
      float det = dot( dx, r1 );
      vec3 grad = sign( det ) * ( dFdx( h ) * r1 + dFdy( h ) * r2 );
      return normalize( abs( det ) * n - deep * grad );
    }

    // A place in a block, on the photograph of one clear block of ice. That photograph has
    // its own block's edges round it, so it is not laid as a tile: each of our blocks takes
    // its own cutting from the middle of it, about a third of the picture across, turned
    // its own way. Where the cuttings are taken: one has the cluster of bubbles and the
    // crossing of the cracks at its edge, three have one plane of a crack each, and the
    // block that comes to lie on top has the clearest part, with hairlines only.
    // q is the place in shares of half the block; z says how far the cutting is to be
    // trusted there (it is let go before the picture's frame).
    vec3 sbCutting( vec2 q, float n, float turned ) {
      vec2 home = n < 0.5 ? vec2( 0.4, 0.56 ) : n < 1.5 ? vec2( 0.6, 0.3 ) : n < 2.5 ? vec2( 0.36, 0.3 ) : n < 3.5 ? vec2( 0.62, 0.66 ) : vec2( 0.69, 0.47 );
      float a = n * 2.399 + 0.6 + turned;
      float c = cos( a );
      float s = sin( a );
      vec2 uv = home + mat2( c, - s, s, c ) * q * 0.155;
      vec2 e = abs( uv - 0.5 );
      return vec3( uv, 1.0 - smoothstep( 0.37, 0.44, max( e.x, e.y ) ) );
    }

    // What is frozen into a block of ice, along the eye's ray through it. p is where the ray
    // enters, d its way inside, both in the block's own space; size is half the block.
    // The plane of a crack is a pale sheet one sees through, with a bright rim; a bubble is
    // a bright speck.
    float sbFrozen( vec3 p, vec3 d, vec3 size, float n ) {
      vec3 mid = p + d * max( - dot( p, d ), 0.0 );
      float rho = length( mid / ( size * 0.56 ) );
      // The ray meets the photograph by the middle of the block; and once more a little way
      // in, turned, for the specks alone — air at another depth.
      vec3 a = p + d * size.x * 0.5;
      vec3 c1 = sbCutting( ( mid.xy + mid.z * vec2( 0.23, 0.11 ) ) / size.x, n, 0.0 );
      vec3 c2 = sbCutting( ( a.zy + a.x * vec2( - 0.17, 0.2 ) ) / size.x, n, 1.9 );
      float k1 = texture2D( uIceIn, c1.xy ).r * c1.z;
      float k2 = texture2D( uIceIn, c2.xy ).r * c2.z;
      float fine = 0.09 * smoothstep( 0.4, 0.56, k1 ) + 0.5 * smoothstep( 0.6, 0.86, k1 ) + 0.3 * smoothstep( 0.72, 0.9, k2 );
      // By the skin the ice froze first, and clear.
      return fine * ( 0.45 + 0.55 * ( 1.0 - smoothstep( 0.9, 1.4, rho ) ) );
    }
  `;
  const VESSEL_MAIN = /* glsl */ `
    {
      vec3 sbWhite = totalDiffuse;
      vec3 sbPos = vWorldAt;
      vec3 sbV = normalize( cameraPosition - sbPos );
      vec3 sbN = inverseTransformDirection( normal, viewMatrix );
      vec3 sbFlat = inverseTransformDirection( nonPerturbedNormal, viewMatrix );
      float sbFace = clamp( abs( dot( sbFlat, sbV ) ), 0.0, 1.0 );
      float sbSide = sqrt( 1.0 - sbFace * sbFace );
      float sbThickWall = step( 0.0001, uThick );

      // Under the surface of the drink or over it. The surface is a height in the world.
      float sbUnder = 1.0 - smoothstep( -0.005, 0.005, sbPos.y - uLevel );
      // Where the wall has the drink behind it: not over the surface, not in a foot, and
      // not at the very edge, where the eye passes through the glass alone.
      float sbDrink = vVessel.y * sbUnder * smoothstep( uWall, uWall + 0.16, sbFace );
      float sbWet = mix( sbDrink, sbUnder * uSunk, uSolid );
      // Ice just over the drink shows the drink through itself: what light it has there
      // comes up through the drink.
      if ( uSolid > 0.5 ) sbWet = max( sbWet, uSunk * 0.6 * exp( - max( sbPos.y - uLevel, 0.0 ) / 0.15 ) );

      // A wall with a thickness, seen edge-on: beyond the bore the eye is in glass alone.
      float sbBore = 1.0 - uThick;
      float sbEmpty = vVessel.y * ( 1.0 - sbUnder ) * ( 1.0 - uSolid ) * sbThickWall;
      float sbBand = sbEmpty * smoothstep( sbBore - 0.012, sbBore + 0.012, sbSide );
      float sbFilled = max( max( max( sbDrink, vVessel.z ), uSolid ), sbBand );
      // The chord of the vessel through the drink. In a glass it never comes down to nothing:
      // the drink is thin at the edge, not absent.
      float sbChord = 2.0 * vVessel.x * uScale * mix( sbFace, 0.2 + 0.8 * sbFace, sbThickWall );

      // Milk: what the drink is made of, and — in the glass — the clouds of it coming down.
      float sbMilk = uMilk;
      if ( uCloud.w > 0.0 ) {
        vec3 q = ( sbPos - uCloud.xyz ) / uScale;
        float column = clamp( ( q.y - uFloor ) / max( ( uLevel - uCloud.y ) / uScale - uFloor, 0.06 ), 0.0, 1.0 );
        float n = sbNoise( q * vec3( 3.3, 2.3, 3.3 ) + vec3( 0.0, uTime * 0.05 + uCloud.w * 1.3, 1.7 ) );
        float n2 = sbNoise( q * 9.0 + 3.7 );
        float come = uCloud.w * 1.85 - ( 1.0 - column ) * 1.15 + ( n - 0.5 ) * 1.3 + ( n2 - 0.5 ) * 0.3;
        sbMilk = max( sbMilk, smoothstep( 0.0, 0.3, come ) * ( 0.86 + 0.14 * column ) );
      }

      // The ray: bent at the wall, let out after the chord.
      float sbReach = mix( uBend.x * ( 1.0 - sbFace ) * ( 1.0 - sbFace ), uBend.y * sbChord, sbFilled );
      // (The fine relief of a block's skin glints; it does not scatter what is seen through the block.)
      vec3 sbDir = refract( - sbV, normalize( mix( sbN, sbFlat, 0.7 * uSolid ) ), 1.0 / mix( 1.5, 1.34, sbDrink ) );
      // Seen from above, a block throws the eye down: through it one looks at what it lies on.
      sbDir = normalize( sbDir - vec3( 0.0, 0.1 * uSolid, 0.0 ) );
      vec4 sbNdc = projectionMatrix * viewMatrix * vec4( sbPos + sbDir * sbReach, 1.0 );
      vec2 sbUv = sbNdc.xy / sbNdc.w * 0.5 + 0.5;
      // (What is seen through a block of ice is seen a little out of focus.)
      vec3 sbBehind = sbSeen( sbUv, material.roughness + 0.32 * uSolid );

      vec3 sbEdge = mix( vec3( 1.0 ), uGlass, pow( 1.0 - sbFace, uEdge ) );
      vec3 sbAbsorb = exp( - uSigma * mix( sbChord, uPath, uSolid ) );
      vec3 sbThrough = sbBehind * sbEdge * mix( vec3( 1.0 ), sbAbsorb, sbWet );

      // The band of the wall is a little darker than the room seen through the bore, and the
      // bore itself is a dark line down each side.
      sbThrough *= 1.0 - 0.22 * sbBand;
      sbThrough *= 1.0 - 0.55 * sbEmpty * exp( - pow( ( sbSide - sbBore ) / 0.02, 2.0 ) );

      // The surface of the drink seen through the wall: a thin dark line, and over it the
      // drink climbing the glass — a line of light.
      float sbHas = vVessel.y * ( 1.0 - uSolid ) * step( -9000.0, uLevel );
      float sbLine = sbHas * exp( - pow( ( sbPos.y - uLevel ) / 0.006, 2.0 ) );
      sbThrough *= 1.0 - 0.4 * sbLine;
      float sbGlint = sbHas * sbThickWall * 0.11 * exp( - pow( ( sbPos.y - uLevel - 0.012 ) / 0.006, 2.0 ) );
      // The floor of the glass, seen through its wall: where the heavy foot begins.
      float sbFloorLine = sbThickWall * ( 1.0 - uSolid ) * exp( - pow( ( vObj.y - uFloor ) / 0.009, 2.0 ) );
      sbThrough *= 1.0 - 0.3 * sbFloorLine;
      sbGlint += 0.05 * sbThickWall * ( 1.0 - uSolid ) * exp( - pow( ( vObj.y - uFloor + 0.02 ) / 0.008, 2.0 ) );
      // Where the glass stands on the counter no light gets under it: its last millimetres are dark.
      sbThrough *= 1.0 - 0.8 * sbThickWall * ( 1.0 - uSolid ) * exp( - max( vObj.y - uBase, 0.0 ) / 0.02 );

      // Ice: clear, and what is frozen into it.
      float sbCloudy = 0.0;
      float sbShade = 1.0;
      if ( uSolid > 0.5 ) {
        vec3 oV = normalize( vObj - vObjCam );
        vec3 oD = refract( oV, normalize( vObjN ), 0.763 );
        if ( dot( oD, oD ) < 0.5 ) oD = oV;
        sbCloudy = uFrost * clamp( sbFrozen( vObj, oD, vIce.xyz, vIce.w ), 0.0, 0.9 );

        // The other blocks. Little light gets between two that lie against each other; and
        // a block that stands between this place and the window keeps the window off it.
        float sbNear = 1.0;
        float sbCast = 0.0;
        for ( int j = 0; j < 5; j ++ ) {
          if ( abs( float( j ) - vIce.w ) < 0.5 ) continue;
          vec3 to = uIceAt[ j ] - sbPos;
          sbNear *= 0.6 + 0.4 * smoothstep( 0.1, 0.3, length( to ) );
          float along = dot( to, uSun );
          sbCast = max( sbCast, step( 0.0, along ) * ( 1.0 - smoothstep( 0.07, 0.17, length( to - uSun * along ) ) ) );
        }
        sbShade = sbNear * ( 1.0 - 0.5 * sbCast );
        // Out of the drink ice is clear, a breath blue, and darker where it lies in the
        // shade of the others.
        sbThrough *= mix( vec3( 1.0 ), vec3( 0.93, 0.96, 0.985 ) * ( 0.74 + 0.26 * sbShade ), 1.0 - sbWet );
      }
      // Cold glass mists over where it sweats: a thin veil that takes the light.
      float sbMist = sbFilm * vVessel.y * ( 1.0 - uSolid ) * 0.035;

      float sbBody = clamp( sbWet * sbMilk * mix( 1.0, 0.5, uSolid ), 0.0, 1.0 );
      float sbDull = clamp( sbBody + sbCloudy + sbMist, 0.0, 1.0 );
      // What scatters is lit like a body: white for ice and mist, the milk's colour for milk.
      // Under the surface the drink stands between it and the eye, and colours it.
      vec3 sbLit = sbWhite * mix( vec3( 1.0 ), uMilkCol * 0.86, sbBody / max( sbDull, 0.001 ) );
      // What is frozen into ice sends most of its light on: it is paler than the dark behind
      // it and greyer than a light wall behind it.
      sbLit *= mix( 1.0, 0.72 * ( 0.5 + 0.5 * sbShade ), uSolid * ( 1.0 - sbBody / max( sbDull, 0.001 ) ) );
      // A block in a milky drink: the eye sees the milk behind clear ice, and that milk is in its shade.
      sbLit *= mix( vec3( 1.0 ), vec3( 0.8, 0.79, 0.8 ), uSolid * sbBody );
      sbLit *= mix( vec3( 1.0 ), exp( - uSigma * uPath * 0.9 ), sbUnder * uSunk * uSolid * ( 1.0 - sbMilk ) );
      vec3 sbF = EnvironmentBRDF( sbN, sbV, material.specularColor, material.specularF90, material.roughness );
      totalDiffuse = mix( ( 1.0 - sbF ) * sbThrough, sbLit, sbDull ) + sbWhite * sbGlint;
    }
  `;

  /**
   * What every vessel material shares: the picture behind the glass, the photographs of ice,
   * where the blocks are, where the window is.
   */
  const iceShared = {
    uBehind: { value: null },
    uBehindLod: { value: 1 },
    uIceMap: { value: null },
    uIceIn: { value: null },
    uIceRelief: { value: 0.003 },
    uIceAt: { value: Array.from({ length: 5 }, () => new THREE.Vector3(0, 1e4, 0)) },
    uSun: { value: new THREE.Vector3(-0.34, 0.5, 0.8).normalize() },
  };

  function vesselMaterial(options = {}) {
    const material = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: options.roughness ?? 0.035,
      ior: options.ior ?? 1.5,
      specularIntensity: options.specular ?? 1,
      envMapIntensity: options.env ?? 1,
      normalMap: options.normalMap ?? null,
      depthWrite: options.depthWrite ?? true,
      fog: options.fog ?? true,
    });
    if (options.normalMap) material.normalScale.setScalar(options.normalScale ?? 0.7);
    const u = {
      uLevel: { value: 1e4 },
      uSigma: { value: new THREE.Vector3(4, 5.6, 7.4) },
      uMilk: { value: 0 },
      uMilkCol: { value: new THREE.Color(1, 1, 1) },
      uWall: { value: 0.06 },
      uBend: { value: new THREE.Vector2(0.5, 2.3) },
      uGlass: { value: new THREE.Color(0.52, 0.6, 0.57) },
      uScale: { value: 1 },
      uCloud: { value: new THREE.Vector4(0, 0, 0, 0) },
      uSolid: { value: 0 },
      uSunk: { value: 0 },
      uPath: { value: 0.16 },
      uFrost: { value: 0 },
      uEdge: { value: 2.4 },
      uThick: { value: 0 },
      uFloor: { value: -0.5 },
      uDew: { value: -1 },
      uMist: { value: options.mist ?? 0.2 },
      uTime: { value: 0 },
      uBehind: iceShared.uBehind,
      uBehindLod: iceShared.uBehindLod,
      // Ice bends less than glass and blurs what is seen through it less for the same roughness.
      uBlur: { value: THREE.MathUtils.clamp((options.ior ?? 1.5) * 2 - 2, 0, 1) },
      uIceMap: iceShared.uIceMap,
      uIceIn: iceShared.uIceIn,
      uIceRelief: iceShared.uIceRelief,
      uBase: { value: -1e3 },
      uIceAt: iceShared.uIceAt,
      uSun: iceShared.uSun,
    };
    material.userData.u = u;
    material.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, u);
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
           attribute vec3 aVessel;
           attribute vec4 aIce;
           varying vec3 vVessel;
           varying vec3 vObj;
           varying vec3 vObjN;
           varying vec3 vObjCam;
           varying vec3 vWorldAt;
           varying vec4 vIce;`,
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
           vVessel = aVessel;
           vIce = aIce;
           // The block's own space, for what is frozen into ice: the point, the normal, the eye.
           vObj = position;
           vObjN = normal;
           vObjCam = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz;
           vWorldAt = ( modelMatrix * vec4( position, 1.0 ) ).xyz;`,
        );
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", `#include <common>\n${VESSEL_PARS}`)
        .replace(
          "#include <normal_fragment_maps>",
          `// Condensation, from its photograph: the slope of the beads and the runs, and in
           // alpha the film of mist between them. A bottle sweats over the height of the
           // picture (uDew < 0), fading out at its ends; a glass only where the drink has
           // made it cold, and only as much as it has had time to.
           #ifdef USE_NORMALMAP_TANGENTSPACE
           {
             float sbSweat = uDew < 0.0
               ? smoothstep( 0.0, 0.08, vNormalMapUv.y ) * ( 1.0 - smoothstep( 0.7, 1.0, vNormalMapUv.y ) )
               : uDew * ( 1.0 - smoothstep( -0.03, 0.04, vWorldAt.y - uLevel ) );
             vec4 sbDrops = texture2D( normalMap, vNormalMapUv );
             vec3 mapN = sbDrops.xyz * 2.0 - 1.0;
             // The picture goes round the vessel twice, the second time mirrored: so is its slope.
             if ( mod( floor( vNormalMapUv.x ), 2.0 ) > 0.5 ) mapN.x = - mapN.x;
             // Seen edge-on a bead is a glint or nothing: the slope is let go towards the outline.
             mapN.xy *= normalScale * sbSweat * smoothstep( 0.06, 0.42, abs( dot( normal, normalize( vViewPosition ) ) ) );
             normal = normalize( tbn * mapN );
             // Fogged glass is rough; a bead is clear, and so is the track a run has wiped.
             sbFilm = sbDrops.a * sbSweat;
             roughnessFactor = mix( roughnessFactor, uMist, sbFilm );
           }
           #endif
           // The skin of a block of ice: a photograph of ice, far out of focus, laid on it
           // from three sides — by its brightness, the slow relief of melting ice and a
           // little roughness. No lines: a block is not scratched.
           if ( uSolid > 0.5 ) {
             vec3 sbW = pow( abs( normalize( vObjN ) ), vec3( 4.0 ) );
             sbW /= sbW.x + sbW.y + sbW.z;
             float sbH = dot( sbW, vec3(
               texture2D( uIceMap, sbPiece( vObj.zy, vIce.w + 0.7 ), 1.5 ).r,
               texture2D( uIceMap, sbPiece( vObj.xz, vIce.w + 1.9 ), 1.5 ).r,
               texture2D( uIceMap, sbPiece( vObj.xy, vIce.w + 3.1 ), 1.5 ).r ) );
             sbSkin = smoothstep( 0.4, 0.66, sbH );
             // Towards the outline the relief is let go: edge-on it is only glitter.
             normal = sbBump( - vViewPosition, normal, sbH, uIceRelief * smoothstep( 0.1, 0.5, abs( dot( normal, normalize( vViewPosition ) ) ) ) );
             roughnessFactor = mix( roughnessFactor, 0.24, 0.4 * sbSkin );
           }`,
        )
        .replace("#include <transmission_fragment>", VESSEL_MAIN);
    };
    material.customProgramCacheKey = () => "sablemoor-vessel";
    return material;
  }

  /**
   * A skin of reflections: black glass that keeps only what it reflects — the lamps and
   * the panels of the studio — and is as opaque as that reflection is bright. Laid over
   * the glass where something inside it was drawn after its wall. `window` adds the one
   * reflection a glass in this bar must have and a blurred environment cannot give: the
   * window itself, sharp, with the laths of its blinds and the post of its frame. (A liberty:
   * seen from above, an upright wall of glass mirrors what is low in the room; the window
   * is let come down to it.)
   */
  function sheenMaterial(side = THREE.FrontSide, gain = 1.1, window = 0) {
    const material = new THREE.MeshPhysicalMaterial({
      color: 0x000000,
      roughness: 0.03,
      metalness: 0,
      ior: 1.5,
      side,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      fog: false,
    });
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <opaque_fragment>",
        // A reflection in glass is light added, never paint: it is let grow slowly and is
        // capped well under white, so a lamp in the wall of a glass does not read as a drawn line.
        `vec3 lit = outgoingLight * ${gain.toFixed(2)};
         #if ${window > 0 ? 1 : 0}
         {
           // The window in the wall of the glass: a band of it, where the wall turns the eye
           // towards the window, cut by the laths of the blinds (they run level, so they are
           // told by the height) and by the post of the frame.
           vec3 swV = normalize( vViewPosition );
           vec3 swR = inverseTransformDirection( reflect( - swV, normal ), viewMatrix );
           vec3 swAt = cameraPosition + ( vec4( - vViewPosition, 0.0 ) * viewMatrix ).xyz;
           float swTurn = atan( - swR.x, swR.z );
           float swIn = 1.0 - smoothstep( 0.2, 0.27, abs( swTurn - 1.02 ) );
           swIn *= smoothstep( 0.012, 0.035, abs( swTurn - 0.96 ) );
           float swLath = abs( fract( swAt.y / 0.092 ) - 0.5 ) * 2.0;
           float swGlass = swIn * ( 1.0 - smoothstep( 0.46, 0.66, swLath ) );
           float swFresnel = 0.04 + 0.96 * pow( 1.0 - clamp( dot( normal, swV ), 0.0, 1.0 ), 5.0 );
           lit += vec3( 1.0, 0.95, 0.86 ) * swGlass * swFresnel * ${(window * 20).toFixed(1)};
         }
         #endif
         lit = lit / ( 1.0 + 0.9 * lit );
         float sheen = dot( lit, vec3( 0.2126, 0.7152, 0.0722 ) );
         gl_FragColor = vec4( lit, clamp( sheen, 0.0, 0.8 ) );`,
      );
    };
    material.customProgramCacheKey = () => `sablemoor-sheen-${gain}-${window}`;
    return material;
  }

  /* ——— The labels: painted on a canvas ——— */

  /** A string letter by letter, with tracking: canvas letter-spacing is not everywhere. */
  function tracked(c, text, x, y, track, align = "center") {
    if (/[\u0600-\u06FF]/.test(text)) {
      c.textAlign = align;
      c.fillText(text, x, y);
      return c.measureText(text).width;
    }
    const chars = [...text];
    const widths = chars.map((ch) => c.measureText(ch).width);
    const total = widths.reduce((sum, w) => sum + w, 0) + track * (chars.length - 1);
    let at = align === "center" ? x - total / 2 : align === "right" ? x - total : x;
    c.textAlign = "left";
    chars.forEach((ch, i) => {
      c.fillText(ch, at, y);
      at += widths[i] + track;
    });
    return total;
  }

  /** The mark: a dark disc and the thin moon in it. */
  function mark(c, cx, cy, d, disc, moon) {
    c.save();
    c.translate(cx - d / 2, cy - d / 2);
    c.scale(d / 64, d / 64);
    c.fillStyle = disc;
    c.beginPath();
    c.arc(32, 32, 32, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = moon;
    c.beginPath();
    c.arc(30, 32, 17, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = disc;
    c.beginPath();
    c.arc(37.5, 28.5, 15, 0, Math.PI * 2);
    c.fill();
    c.restore();
  }

  function paintLabel(drink) {
    const cv = document.createElement("canvas");
    cv.width = Math.round(U * LABEL_SCALE);
    cv.height = Math.round(V * LABEL_SCALE);
    const c = cv.getContext("2d");
    c.scale(cv.width / U, cv.height / V);
    const mid = U / 2;

    c.fillStyle = drink.paper;
    c.fillRect(0, 0, U, V);

    // The frame of the label: a hairline a little in from the edge of the paper.
    c.strokeStyle = drink.ink;
    c.globalAlpha = 0.55;
    c.lineWidth = 4;
    c.strokeRect(54, 54, U - 108, V - 108);
    c.globalAlpha = 1;

    mark(c, mid, 178, 118, drink.ink, drink.paper === CARAMEL ? CREAM : CARAMEL);

    // The name. No wider than a fifth of the turn: read whole from the front.
    c.fillStyle = drink.ink;
    c.textBaseline = "alphabetic";
    c.textAlign = "center";
    let size = 216;
    c.font = `400 ${size}px ${FACE_BRAND}`;
    size = Math.round(size * Math.min(1, (U - 300) / c.measureText(BRAND.name).width));
    c.font = `400 ${size}px ${FACE_BRAND}`;
    c.fillText(BRAND.name, mid, 452);
    c.font = `600 46px ${FACE_TEXT}`;
    tracked(c, BRAND.rest.toUpperCase(), mid, 540, 0.46 * 46);

    // The drink: its name on a band of its colour.
    const bandTop = 628;
    const bandH = 300;
    c.fillStyle = drink.band;
    c.fillRect(54, bandTop, U - 108, bandH);
    if (drink.band === drink.paper) {
      c.fillStyle = drink.ink;
      c.fillRect(54, bandTop, U - 108, 4);
      c.fillRect(54, bandTop + bandH - 4, U - 108, 4);
    }
    c.fillStyle = drink.bandInk;
    let nameSize = 190;
    c.font = `400 ${nameSize}px ${FACE_BRAND}`;
    nameSize = Math.round(nameSize * Math.min(1, (U - 300) / c.measureText(drink.name).width));
    c.font = `400 ${nameSize}px ${FACE_BRAND}`;
    c.textAlign = "center";
    c.fillText(drink.name, mid, bandTop + bandH / 2 + nameSize * 0.33);

    // The three facts along the foot.
    c.fillStyle = drink.ink;
    c.font = `500 42px ${FACE_TEXT}`;
    const y = V - 112;
    c.textAlign = "right";
    c.fillText(BRAND.facts[0], U - 112, y);
    c.textAlign = "center";
    c.fillText(BRAND.facts[1], mid, y);
    c.textAlign = "left";
    c.fillText(BRAND.facts[2], 112, y);

    // Paper has an edge: a hair of shade where it ends on the glass.
    for (const [x0, x1] of [
      [0, 18],
      [U, U - 18],
    ]) {
      const edge = c.createLinearGradient(x0, 0, x1, 0);
      edge.addColorStop(0, "rgba(10, 6, 3, 0.4)");
      edge.addColorStop(1, "rgba(10, 6, 3, 0)");
      c.fillStyle = edge;
      c.fillRect(Math.min(x0, x1), 0, 18, V);
    }
    for (const [y0, y1] of [
      [0, 14],
      [V, V - 14],
    ]) {
      const edge = c.createLinearGradient(0, y0, 0, y1);
      edge.addColorStop(0, "rgba(10, 6, 3, 0.34)");
      edge.addColorStop(1, "rgba(10, 6, 3, 0)");
      c.fillStyle = edge;
      c.fillRect(0, Math.min(y0, y1), U, 14);
    }
    return cv;
  }

  function labelMaterial(cv) {
    const texture = new THREE.CanvasTexture(cv);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = MAX_ANISO;
    texture.generateMipmaps = true;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    const material = new THREE.MeshStandardMaterial({
      map: texture,
      roughness: 0.82,
      metalness: 0,
      side: THREE.DoubleSide,
    });
    // The front of the label is kept out of the picture the glass refracts (that picture is
    // drawn into a target, without a tone curve, hence the switch): a bottle must not smear its own
    // label along its edge. Its back stays in — it is what shows through the drink when the
    // bottle has turned round — and it is bare paper.
    material.onBeforeCompile = (shader) => {
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
         #ifndef TONE_MAPPING
           if ( gl_FrontFacing ) discard;
         #endif
         if ( ! gl_FrontFacing ) diffuseColor.rgb = vec3( 0.78, 0.73, 0.66 );`,
      );
    };
    material.customProgramCacheKey = () => "sablemoor-label";
    return material;
  }

  /* ——— The photographs of the materials ——— */

  /**
   * Ice (two of it), stone, plaster and condensation are photographs (textures/*.webp), not drawings of
   * the code. Served over http they are read as files. A page opened from a file may not hand
   * the pictures of its own folder to WebGL, so there they come from textures.pack.js — the
   * same pictures as data URIs, a script the page adds for itself. ?textures=pack reads the pack
   * over http too, for a check. Where a picture came from is kept on <html data-textures>.
   */
  const PICTURES = ["ice", "ice-2", "stone", "plaster", "condensation"];
  const pictureFrom = {};
  const loadImage = (src) =>
    new Promise((res) => {
      const image = new Image();
      image.onload = () => res(image);
      image.onerror = () => res(null);
      image.src = src;
    });
  let packed = null;
  function pack() {
    if (!packed) {
      packed = new Promise((res) => {
        if (window.SABLEMOOR_TEXTURES) return res(window.SABLEMOOR_TEXTURES);
        const script = document.createElement("script");
        script.src = "textures.pack.js";
        script.onload = () => res(window.SABLEMOOR_TEXTURES || {});
        script.onerror = () => res({});
        document.head.appendChild(script);
      });
    }
    return packed;
  }
  /**
   * A picture as its pixels, `size` to a side. Nothing found — flat grey: the material
   * stays plain and the page stands.
   */
  async function picture(name, size) {
    const sources = [];
    if (location.protocol !== "file:" && query.get("textures") !== "pack") {
      sources.push(["file", async () => `textures/${name}.webp`]);
    }
    sources.push(["pack", async () => (await pack())[name]]);
    for (const [from, where] of sources) {
      const src = await where();
      const image = src && (await loadImage(src));
      if (!image) continue;
      const cv = document.createElement("canvas");
      cv.width = cv.height = size;
      const c = cv.getContext("2d", { willReadFrequently: true });
      try {
        c.drawImage(image, 0, 0, size, size);
        // A picture WebGL may not have cannot be read here either.
        const pixels = c.getImageData(0, 0, size, size).data;
        pictureFrom[name] = from;
        return { pixels, size };
      } catch {
        // The next source.
      }
    }
    pictureFrom[name] = "none";
    console.warn(`Sablemoor: the picture "${name}" was not found, its material stays plain.`);
    return { pixels: new Uint8ClampedArray(size * size * 4).fill(128), size };
  }

  const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4));
  /** Once a picture is on the card its pixels are let go here (a lost context is a reload). */
  const letGo = (texture) => {
    texture.onUpdate = () => {
      texture.image.data = null;
      texture.onUpdate = null;
    };
    return texture;
  };
  /**
   * A photograph of a surface as its colour. `tone` is one over its mean colour: what a
   * shader multiplies the picture by, so that the picture gives the grain and the veins and
   * the colour of the light gives the colour of the whole.
   */
  function surfaceMap({ pixels, size }, mirrored) {
    const texture = new THREE.DataTexture(new Uint8Array(pixels.buffer), size, size, THREE.RGBAFormat);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = texture.wrapT = mirrored ? THREE.MirroredRepeatWrapping : THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(8, MAX_ANISO);
    texture.needsUpdate = true;
    const mean = [0, 0, 0];
    let count = 0;
    for (let k = 0; k < pixels.length; k += 4 * 7) {
      for (let ch = 0; ch < 3; ch++) mean[ch] += toLinear(pixels[k + ch] / 255);
      count++;
    }
    const tone = new THREE.Vector3(count / mean[0], count / mean[1], count / mean[2]);
    return { texture: letGo(texture), tone };
  }

  /**
   * A photograph of ice as one channel: its brightness is all the glass material reads.
   * `tiled` lays it mirrored; without it the picture is one piece and ends at its edges.
   */
  function iceMap({ pixels, size }, tiled) {
    const grey = new Uint8Array(size * size);
    for (let k = 0; k < grey.length; k++) grey[k] = pixels[k * 4 + 1];
    const texture = new THREE.DataTexture(grey, size, size, THREE.RedFormat);
    texture.wrapS = texture.wrapT = tiled ? THREE.MirroredRepeatWrapping : THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(4, MAX_ANISO);
    texture.needsUpdate = true;
    return letGo(texture);
  }

  /**
   * Condensation, from the photograph of a sweating pane — by its brightness. A bead or a
   * run stands out of the fogged glass round it: lighter where it catches the lamp, darker
   * at its rim. So how far a place is from the tone around it says that water stands there.
   * That is the height (a low cap over each bead, a ridge along each run), and the height
   * gives the normal map. Alpha keeps the film of mist between the beads: fogged glass is
   * rough, a bead is clear, and so is the darker band a run has wiped down the pane.
   * The picture is laid mirrored every other time (its edges show otherwise), so its
   * neighbours across an edge are its own pixels.
   */
  function dewMap({ pixels, size }) {
    const w = size;
    const h = size;
    const n = w * h;
    const lum = new Float32Array(n);
    for (let k = 0; k < n; k++) {
      lum[k] = (pixels[k * 4] * 0.299 + pixels[k * 4 + 1] * 0.587 + pixels[k * 4 + 2] * 0.114) / 255;
    }
    const pass = new Float32Array(n);
    /** A box blur, twice each way: a soft disc. The edges mirror. */
    const blur = (from, radius) => {
      const out = new Float32Array(from);
      const r = Math.max(1, Math.round(radius));
      const span = r * 2 + 1;
      const fold = (v, top) => (v < 0 ? -v - 1 : v >= top ? 2 * top - v - 1 : v);
      for (let turn = 0; turn < 2; turn++) {
        for (let y = 0; y < h; y++) {
          const row = y * w;
          let sum = 0;
          for (let x = -r; x <= r; x++) sum += out[row + fold(x, w)];
          for (let x = 0; x < w; x++) {
            pass[row + x] = sum / span;
            sum += out[row + fold(x + r + 1, w)] - out[row + fold(x - r, w)];
          }
        }
        for (let x = 0; x < w; x++) {
          let sum = 0;
          for (let y = -r; y <= r; y++) sum += pass[fold(y, h) * w + x];
          for (let y = 0; y < h; y++) {
            out[y * w + x] = sum / span;
            sum += pass[fold(y + r + 1, h) * w + x] - pass[fold(y - r, h) * w + x];
          }
        }
      }
      return out;
    };
    const unit = w / 1024;
    const around = blur(lum, 14 * unit);
    const wide = blur(lum, 46 * unit);
    const off = new Float32Array(n);
    for (let k = 0; k < n; k++) off[k] = Math.abs(lum[k] - around[k]);
    const water = blur(off, 1.2 * unit);
    for (let k = 0; k < n; k++) water[k] = smoothstep(0.028, 0.1, water[k]);
    const cap = blur(water, 1.4 * unit);
    const height = new Float32Array(n);
    for (let k = 0; k < n; k++) height[k] = cap[k] * 1.9 * unit + (lum[k] - around[k]) * 1.0 * unit * water[k];
    // The film: lighter bands of the pane are fogged, the darker ones a run has wiped.
    let lo = 1;
    let hi = 0;
    for (let k = 0; k < n; k += 97) {
      lo = Math.min(lo, wide[k]);
      hi = Math.max(hi, wide[k]);
    }

    const data = new Uint8Array(n * 4);
    for (let y = 0; y < h; y++) {
      // The picture's top row is the top of the pane; a data texture starts at the bottom.
      const row = (h - 1 - y) * w;
      const up = Math.max(0, y - 1) * w;
      const down = Math.min(h - 1, y + 1) * w;
      for (let x = 0; x < w; x++) {
        const left = Math.max(0, x - 1);
        const right = Math.min(w - 1, x + 1);
        const dx = height[y * w + right] - height[y * w + left];
        const dy = height[up + x] - height[down + x];
        const len = Math.hypot(dx, dy, 1);
        const k = (row + x) * 4;
        data[k] = (-dx / len) * 127.5 + 127.5;
        data[k + 1] = (-dy / len) * 127.5 + 127.5;
        data[k + 2] = (1 / len) * 127.5 + 127.5;
        const film = (0.45 + 0.55 * smoothstep(lo + (hi - lo) * 0.25, lo + (hi - lo) * 0.8, wide[y * w + x])) * (1 - cap[y * w + x]);
        data[k + 3] = clamp(film) * 255;
      }
    }
    const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat);
    texture.wrapS = THREE.MirroredRepeatWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(4, MAX_ANISO);
    texture.needsUpdate = true;
    return texture;
  }

  /* ——— The studio: light panels in a dark room, as an environment map ——— */

  /** A lit diffuser; with `slats`, a window behind blinds: bands of light with the laths between. */
  function softbox(slats = 0) {
    const size = 256;
    const cv = document.createElement("canvas");
    cv.width = cv.height = size;
    const c = cv.getContext("2d");
    const image = c.createImageData(size, size);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const u = Math.abs((x / (size - 1)) * 2 - 1);
        const v = Math.abs((y / (size - 1)) * 2 - 1);
        // Even in the middle, falling off to the frame.
        let a = (1 - smoothstep(0.45, 1, u)) * (1 - smoothstep(0.7, 1, v));
        if (slats) {
          const lath = Math.abs((((y / size) * slats) % 1) - 0.5) * 2;
          a *= 0.06 + 0.94 * (1 - smoothstep(0.52, 0.7, lath));
        }
        const k = (y * size + x) * 4;
        image.data[k] = image.data[k + 1] = image.data[k + 2] = Math.round(a * 255);
        image.data[k + 3] = 255;
      }
    }
    c.putImageData(image, 0, 0);
    const texture = new THREE.CanvasTexture(cv);
    texture.colorSpace = THREE.NoColorSpace;
    return texture;
  }

  function studioEnvironment() {
    const studio = new THREE.Scene();
    const room = new THREE.Mesh(
      new THREE.BoxGeometry(60, 40, 60),
      new THREE.MeshBasicMaterial({ color: 0x0d0b0a, side: THREE.BackSide }),
    );
    studio.add(room);
    const glow = softbox();
    const blinds = softbox(11);
    const panel = (w, h, at, power, tint = 0xffffff, map = glow) => {
      const material = new THREE.MeshBasicMaterial({
        map,
        color: new THREE.Color(tint).multiplyScalar(power),
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material);
      mesh.position.set(...at);
      mesh.lookAt(0, 0, 0);
      studio.add(mesh);
    };
    // Glass is drawn by its reflections. In front, the window of the bar with its blinds
    // down: the long slatted light down a bottle and across a glass. Two strips behind for
    // the bright edge that cuts glass out of the wall.
    panel(5.2, 19, [-9.4, 2.5, 6.4], 30, 0xfff1df, blinds);
    panel(3.2, 17, [10.8, 1.5, 4.2], 11, 0xfff6ea, blinds);
    panel(1.7, 18, [-6.8, 1.5, -9], 36);
    panel(2.0, 18, [7.6, 2, -8.6], 30);
    // Top: the cap, the shoulder, the brim of the glass, the faces of the ice.
    panel(12, 8, [0, 12, 3], 8);
    // The wall behind the camera and the floor: so the front of a bottle is not a black hole.
    panel(24, 12, [0, 1, 16], 0.9);
    panel(30, 30, [0, -11, 0], 0.2);

    const pmrem = new THREE.PMREMGenerator(renderer);
    const target = pmrem.fromScene(studio, 0.02, 0.1, 200);
    pmrem.dispose();
    studio.traverse((node) => {
      if (node.isMesh) {
        node.geometry.dispose();
        node.material.dispose();
      }
    });
    glow.dispose();
    blinds.dispose();
    return target.texture;
  }

  /* ——— The place: a bar. A wall, a counter of dark wet stone, the light of a window with blinds ——— */

  /**
   * The background is a place, not a field of paint: a plastered wall with the name painted
   * on it, a stone counter under it, and the light of a window with blinds falling across
   * both. Two planes, one shader library:
   *   · the light is a real beam (uLight): the bands of the blinds run on from the wall over
   *     the counter, and a bottle in the beam casts a shadow — with the amber of the coffee
   *     in the middle of it, where the light went through the drink;
   *   · the counter is wet: it mirrors the wall, the name on it and the bottles;
   *   · a flood (uFlood) is the light of the room changing, in a circle that grows from a
   *     bottle: the wall takes the colour of the drink, the counter stays stone.
   * Both planes are drawn into the picture the glass refracts, so the place is seen through
   * the bottles.
   */
  const CAPS = 4;
  const colours = (n) => Array.from({ length: n }, () => new THREE.Color());
  const placeUniforms = {
    uRes: { value: new THREE.Vector2(1, 1) },
    uFlood: { value: new THREE.Vector4(0, 0, -2, -1) },
    uWall: { value: colours(2) },
    uHi: { value: colours(2) },
    uLo: { value: colours(2) },
    uTop: { value: colours(2) },
    uInk: { value: colours(2) },
    uShow: { value: [new THREE.Vector2(), new THREE.Vector2()] },
    uPhrase: { value: null },
    uRect: { value: new THREE.Vector4() },
    uShelf: { value: new THREE.Vector4(1, 0.055, 0.46, 1) },
    uWallZ: { value: 0 },
    uTopY: { value: 0 },
    uLight: { value: new THREE.Vector3() },
    uLA: { value: new THREE.Vector3() },
    uLB: { value: new THREE.Vector3() },
    uWindow: { value: new THREE.Vector4(0, 0, 2.6, 2.0) },
    uBlind: { value: new THREE.Vector3(0.44, 0.6, 0.17) },
    uSway: { value: 0 },
    uPool: { value: new THREE.Vector4(0, 1, 5, 3) },
    uLamp: { value: new THREE.Vector4(0, 0, 1, 1) },
    uLampCol: { value: new THREE.Color(CARAMEL) },
    uCapA: { value: Array.from({ length: CAPS }, () => new THREE.Vector3()) },
    uCapB: { value: Array.from({ length: CAPS }, () => new THREE.Vector3(0, 1, 0)) },
    uCapR: { value: Array.from({ length: CAPS }, () => new THREE.Vector4(0.3, 0, 0, 0)) },
    uCapCol: { value: colours(CAPS) },
    uCapPaper: { value: colours(CAPS) },
    uCapGlow: { value: colours(CAPS) },
    uCapPool: { value: new Array(CAPS).fill(0) },
    uPlaster: { value: null },
    uPlasterTone: { value: new THREE.Vector3(1, 1, 1) },
    uStone: { value: null },
    uStoneTone: { value: new THREE.Vector3(1, 1, 1) },
  };
  /** The pictures' true sizes: 700 mm of plastered wall, 500 mm of a stone slab. */
  const PLASTER_TILE = 7;
  const STONE_TILE = 5;
  const PLACE_LIB = /* glsl */ `
    uniform vec2 uRes;
    uniform vec4 uFlood;
    uniform vec3 uWall[ 2 ];
    uniform vec3 uHi[ 2 ];
    uniform vec3 uLo[ 2 ];
    uniform vec3 uTop[ 2 ];
    uniform vec3 uInk[ 2 ];
    uniform vec2 uShow[ 2 ];
    uniform sampler2D uPhrase;
    uniform vec4 uRect;
    uniform vec4 uShelf;
    uniform float uWallZ;
    uniform float uTopY;
    uniform vec3 uLight;
    uniform vec3 uLA;
    uniform vec3 uLB;
    uniform vec4 uWindow;
    uniform vec3 uBlind;
    uniform float uSway;
    uniform vec4 uPool;
    uniform vec4 uLamp;
    uniform vec3 uLampCol;
    uniform vec3 uCapA[ ${CAPS} ];
    uniform vec3 uCapB[ ${CAPS} ];
    uniform vec4 uCapR[ ${CAPS} ];
    uniform vec3 uCapCol[ ${CAPS} ];
    uniform vec3 uCapPaper[ ${CAPS} ];
    uniform vec3 uCapGlow[ ${CAPS} ];
    uniform float uCapPool[ ${CAPS} ];
    uniform sampler2D uPlaster;
    uniform vec3 uPlasterTone;
    uniform sampler2D uStone;
    uniform vec3 uStoneTone;
    varying vec3 vWorld;
    varying vec4 vClip;

    // Which things stand on the back shelf: a number to a cell. (Not a surface: the
    // surfaces of the place are photographs.)
    float plHash( vec2 p ) {
      p = fract( p * vec2( 0.1031, 0.1030 ) );
      p += dot( p, p.yx + 33.33 );
      return fract( ( p.x + p.y ) * p.x );
    }

    // Paint on the wall: rect is the left, the top, the width and the height of a word, in the wall's own units.
    float inkAt( sampler2D map, vec4 rect, vec2 p ) {
      vec2 uv = vec2( ( p.x - rect.x ) / rect.z, ( rect.y - p.y ) / rect.w );
      if ( uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0 ) return 0.0;
      return texture2D( map, vec2( uv.x, 1.0 - uv.y ) ).a;
    }

    // How a ray passes the axis of a bottle: x how near, y how far along the ray, z where along the axis.
    vec3 passBy( vec3 o, vec3 d, vec3 a, vec3 b ) {
      vec3 u = b - a;
      vec3 w = o - a;
      float B = dot( d, u );
      float C = dot( u, u );
      float D = dot( d, w );
      float E = dot( u, w );
      float t = clamp( ( E - B * D ) / max( C - B * B, 0.00001 ), 0.0, 1.0 );
      vec3 c = a + u * t;
      float s = dot( c - o, d );
      return vec3( length( o + d * max( s, 0.0 ) - c ), s, t );
    }

    // The light of the window at a point: the bands of the blinds, inside the shape of the window.
    float windowLight( vec3 p ) {
      float a = dot( p, uLA ) - uWindow.x;
      float b = dot( p, uLB ) - uWindow.y;
      float inside = ( 1.0 - smoothstep( uWindow.z - 0.7, uWindow.z, abs( a ) ) ) * ( 1.0 - smoothstep( uWindow.w - 0.5, uWindow.w, abs( b ) ) );
      // The post of the window's frame stands in the light as a dark upright.
      inside *= smoothstep( 0.05, 0.12, abs( a + uWindow.z * 0.14 ) );
      float t = abs( fract( ( b + uSway ) / uBlind.x ) - 0.5 ) * 2.0;
      return inside * ( 1.0 - smoothstep( uBlind.y - uBlind.z, uBlind.y + uBlind.z, t ) );
    }

    // What the bottles keep of that light from a point: the shade, and the colour the light took in the drink.
    float shadeAt( vec3 p, out vec3 glow ) {
      float shade = 0.0;
      glow = vec3( 0.0 );
      for ( int i = 0; i < ${CAPS}; i ++ ) {
        if ( uCapR[ i ].y < 0.5 ) continue;
        vec3 h = passBy( p, - uLight, uCapA[ i ], uCapB[ i ] );
        if ( h.y <= 0.0 ) continue;
        float r = uCapR[ i ].x;
        float soft = 0.03 + 0.06 * h.y;
        float k = ( 1.0 - smoothstep( r - soft, r + soft, h.x ) ) * uCapR[ i ].y;
        shade = max( shade, k * ( 1.0 - 0.4 * uCapR[ i ].z ) );
        glow += uCapGlow[ i ] * exp( - pow( h.x / ( 0.55 * r ), 2.0 ) ) * uCapR[ i ].z * k;
      }
      return shade;
    }

    // paint = 1 is the wall itself; less is the wall as the counter mirrors it — a ghost of
    // the phrase, no grain, no shadows, no shelf.
    vec3 wallColour( vec3 p, float m, float paint ) {
      vec3 glow = vec3( 0.0 );
      float beam = windowLight( p );
      // A shadow is only where the window's light is.
      float shade = ( paint > 0.99 && beam > 0.003 ) ? shadeAt( p, glow ) : 0.0;
      float light = beam * ( 1.0 - shade );
      vec3 lo = mix( uLo[ 0 ], uLo[ 1 ], m );
      vec3 mid = mix( uWall[ 0 ], uWall[ 1 ], m );
      vec3 hi = mix( uHi[ 0 ], uHi[ 1 ], m );

      // The room's own light: the wall is lightest in the middle and falls off to the corners and to the counter.
      vec2 r = ( p.xy - uPool.xy ) / uPool.zw;
      float room = exp( - dot( r, r ) ) * ( 0.45 + 0.55 * smoothstep( 0.0, 1.4, p.y - uTopY ) );
      vec3 col = mix( lo, mid, room );
      col = mix( col, hi, light );
      col += glow * beam * 0.5;

      vec2 show = mix( uShow[ 0 ], uShow[ 1 ], m );
      // Act 2: a lamp behind the bottle.
      float lamp = exp( - pow( distance( p.xy, uLamp.xy ) / uLamp.z, 2.0 ) ) * uLamp.w * show.y;
      col = mix( col, uLampCol, lamp * 0.82 ) + uLampCol * lamp * 0.1;

      // The phrase of act 3: paint, and it takes the light of the wall.
      vec3 ink = mix( uInk[ 0 ], uInk[ 1 ], m ) * ( 0.76 + 0.08 * room + 0.16 * light );
      col = mix( col, ink, inkAt( uPhrase, uRect, p.xy ) * show.x * paint );
      if ( paint < 0.99 ) return col;

      // Plaster: its photograph, at its true size. The picture gives the grain and the
      // strokes of the trowel; the colours of the acts are the light on it — the picture is
      // not repainted, the light is multiplied by it (the tone is one over its mean colour,
      // so a wall under an act's colour comes out that colour on the whole).
      vec2 pu = p.xy / ${PLASTER_TILE.toFixed(1)};
      vec3 plaster = texture2D( uPlaster, pu ).rgb * uPlasterTone;
      // The window's light comes along the wall and picks out what the trowel left.
      float stroke = ( texture2D( uPlaster, pu + vec2( 0.0014, 0.0009 ) ).g - texture2D( uPlaster, pu - vec2( 0.0014, 0.0009 ) ).g ) * uPlasterTone.g;
      col *= plaster * ( 1.0 + clamp( stroke, - 0.3, 0.3 ) * ( 0.2 + 0.7 * light ) );

      // The back shelf of the bar, out of focus: a board along the wall, bottles and jars on it.
      float sy = p.y - uShelf.x;
      if ( sy > -0.5 && sy < 0.85 ) {
        // The shade the board throws down the wall.
        float below = smoothstep( -0.46, - uShelf.y, sy ) * ( 1.0 - step( - uShelf.y, sy ) );
        col *= 1.0 - 0.36 * below * below;
        float board = smoothstep( - uShelf.y - 0.014, - uShelf.y + 0.014, sy ) * ( 1.0 - smoothstep( -0.014, 0.014, sy ) );
        col = mix( col, mix( lo, mid, 0.3 ) * ( 0.42 + 0.7 * light ), board * uShelf.w );
        // What stands on it: one thing to a cell, or nothing.
        float cx = p.x / uShelf.z;
        float id = floor( cx );
        float u = ( fract( cx ) - 0.5 ) * uShelf.z;
        float h1 = plHash( vec2( id, 3.0 ) );
        float h2 = plHash( vec2( id, 7.0 ) );
        float h3 = plHash( vec2( id, 11.0 ) );
        if ( h1 > 0.24 && sy > 0.0 ) {
          // A bottle is tall and has a neck; a jar is squat and has none.
          float bottle = step( 0.56, h1 );
          float tall = mix( 0.13 + 0.12 * h2, 0.25 + 0.27 * h2 * h2, bottle );
          float wide = mix( 0.085 + 0.055 * h3, 0.06 + 0.04 * h3, bottle );
          u += ( h2 - 0.5 ) * 0.12;
          vec2 q = abs( vec2( u, sy - tall * 0.5 ) ) - vec2( wide, tall * 0.5 ) + 0.04;
          float d = length( max( q, 0.0 ) ) + min( max( q.x, q.y ), 0.0 ) - 0.04;
          vec2 qn = abs( vec2( u, sy - tall - 0.07 ) ) - vec2( wide * 0.3, 0.07 + 0.06 * h3 );
          float dn = length( max( qn, 0.0 ) ) + min( max( qn.x, qn.y ), 0.0 );
          d = mix( d, min( d, dn ), bottle );
          // Out of focus: its edge is wide and soft.
          float thing = ( 1.0 - smoothstep( -0.045, 0.045, d ) ) * uShelf.w;
          // Dark glass, some of it amber; the window's light down one side of it.
          vec3 body = mix( mix( lo * 0.55, mid * 0.5, 0.3 ), uLampCol * 0.36, step( 0.6, h3 ) * 0.5 ) * ( 0.7 + 0.8 * light );
          body += hi * 0.26 * exp( - pow( ( u + wide * 0.45 ) / 0.026, 2.0 ) ) * ( 0.25 + 0.75 * light );
          col = mix( col, body, thing * 0.92 );
        }
      }
      return col;
    }

    // The flood is a circle on the screen. Taken from the place on the screen, not from the
    // pixel of the buffer: the picture the glass refracts is a smaller buffer.
    float floodAt() {
      vec2 px = vec2( 0.5 + 0.5 * vClip.x / vClip.w, 0.5 - 0.5 * vClip.y / vClip.w ) * uRes;
      return 1.0 - smoothstep( uFlood.z, uFlood.w, distance( px, uFlood.xy ) );
    }
  `;
  const PLACE_VERTEX = /* glsl */ `
    varying vec3 vWorld;
    varying vec4 vClip;
    void main() {
      vec4 world = modelMatrix * vec4( position, 1.0 );
      vWorld = world.xyz;
      gl_Position = projectionMatrix * viewMatrix * world;
      vClip = gl_Position;
    }
  `;
  const wallMaterial = new THREE.ShaderMaterial({
    uniforms: placeUniforms,
    vertexShader: PLACE_VERTEX,
    fragmentShader: /* glsl */ `
      ${PLACE_LIB}
      void main() {
        vec3 col = wallColour( vWorld, floodAt(), 1.0 );
        // Where the wall comes down to the counter the light does not get in.
        col *= 0.62 + 0.38 * smoothstep( 0.0, 0.5, vWorld.y - uTopY );
        gl_FragColor = vec4( col, 1.0 );
        #include <colorspace_fragment>
      }
    `,
  });
  const topMaterial = new THREE.ShaderMaterial({
    uniforms: placeUniforms,
    vertexShader: PLACE_VERTEX,
    fragmentShader: /* glsl */ `
      ${PLACE_LIB}
      void main() {
        float m = floodAt();
        vec3 p = vWorld;
        vec3 view = normalize( p - cameraPosition );

        // Soapstone: the photograph of a polished slab at its true size, laid mirrored
        // (its edges show otherwise). Polished: the mirror in it is flat and whole, with no
        // puddles — the veins and the grain are the photograph's, the reflections lie over them.
        vec2 su = p.xz / ${STONE_TILE.toFixed(1)};
        vec3 slab = texture2D( uStone, su ).rgb * uStoneTone;
        vec3 n = vec3( 0.0, 1.0, 0.0 );
        vec3 back = reflect( view, n );
        float toWall = ( uWallZ - p.z ) / min( back.z, - 0.001 );
        vec3 mirror = wallColour( p + back * toWall, m, 0.5 );
        // The bottles in the mirror: a body of the drink's colour, a band of paper where the label is.
        float under = 0.0;
        float contact = 0.0;
        vec3 pool = vec3( 0.0 );
        vec2 way = normalize( uLight.xz );
        for ( int i = 0; i < ${CAPS}; i ++ ) {
          if ( uCapR[ i ].y < 0.5 ) continue;
          // A vessel far to the side of this place neither mirrors in it nor stands by it.
          if ( abs( p.x - 0.5 * ( uCapA[ i ].x + uCapB[ i ].x ) ) > 0.5 * abs( uCapA[ i ].x - uCapB[ i ].x ) + 1.6 ) continue;
          vec3 h = passBy( p, back, uCapA[ i ], uCapB[ i ] );
          float r = uCapR[ i ].x;
          if ( h.y > 0.0 && h.y < toWall ) {
            float k = ( 1.0 - smoothstep( r * 0.72, r * 1.12, h.x ) ) * uCapR[ i ].y;
            float paper = uCapR[ i ].w * smoothstep( 0.1, 0.13, h.z ) * ( 1.0 - smoothstep( 0.47, 0.5, h.z ) ) * ( 1.0 - smoothstep( r * 0.45, r * 0.8, h.x ) );
            mirror = mix( mirror, mix( uCapCol[ i ], uCapPaper[ i ], paper ), k );
          }
          // What hangs over the counter darkens it softly underneath.
          vec3 d = passBy( p, vec3( 0.0, 1.0, 0.0 ), uCapA[ i ], uCapB[ i ] );
          if ( d.y > 0.0 ) under = max( under, ( 1.0 - smoothstep( r * 0.6, r * 1.5, d.x ) ) * exp( - d.y * 2.2 ) * uCapR[ i ].y );
          // What stands on it stands in its own shadow: a dark ring tight round the foot.
          // Under the foot, and in a soft pool on the side away from the window, lies the
          // light that came through the drink.
          vec3 foot = uCapA[ i ].y < uCapB[ i ].y ? uCapA[ i ] : uCapB[ i ];
          float standing = uCapR[ i ].y * ( 1.0 - smoothstep( 0.02, 0.14, abs( foot.y - uTopY ) ) );
          float away = distance( p.xz, foot.xz );
          contact = max( contact, standing * smoothstep( r * 0.6, r * 0.84, away ) * ( 1.0 - smoothstep( r * 0.9, r * 1.34, away ) ) );
          vec2 rel = p.xz - foot.xz - way * r * 1.4;
          vec2 q = vec2( dot( rel, way ) / ( r * 1.5 ), dot( rel, vec2( - way.y, way.x ) ) / ( r * 1.15 ) );
          pool += uCapGlow[ i ] * uCapPool[ i ] * standing * ( exp( - dot( q, q ) ) + 1.3 * ( 1.0 - smoothstep( r * 0.5, r * 0.95, away ) ) );
        }

        // The slab's veins and grain, in the colour of the counter under the light of the act.
        vec3 stone = mix( uTop[ 0 ], uTop[ 1 ], m ) * slab;

        vec3 glow = vec3( 0.0 );
        float beam = windowLight( p );
        float shade = beam > 0.003 ? shadeAt( p, glow ) : 0.0;
        float light = beam * ( 1.0 - shade );
        vec3 col = stone * ( 0.9 + 3.0 * light ) + mix( uHi[ 0 ], uHi[ 1 ], m ) * light * 0.05;
        // The light that went through the coffee lies on the stone as amber.
        col += glow * beam * 1.1;
        col *= ( 1.0 - 0.6 * under ) * ( 1.0 - 0.85 * contact );
        col += pool * 0.2;

        float fresnel = 0.05 + 0.95 * pow( 1.0 - max( dot( - view, n ), 0.0 ), 5.0 );
        // The mirror is clearest near the wall and is lost towards the lens.
        float far = 1.0 - smoothstep( 1.4, 5.2, p.z - uWallZ );
        col = mix( col, mirror, min( fresnel * 1.1, 0.2 ) * ( 0.25 + 0.75 * far ) * ( 1.0 - 0.5 * under ) * ( 1.0 - 0.6 * contact ) );
        // Where the counter meets the wall.
        col *= 0.55 + 0.45 * smoothstep( 0.0, 0.45, p.z - uWallZ );
        gl_FragColor = vec4( col, 1.0 );
        #include <colorspace_fragment>
      }
    `,
  });

  /** A word as ink on a clear canvas, cropped to its ink; `upright` false stands it on end. */
  function inkCanvas(text, size, track, upright = true) {
    const scale = DPR;
    const cv = document.createElement("canvas");
    const c = cv.getContext("2d");
    const font = `400 ${size * scale}px ${FACE_DISPLAY}`;
    c.font = font;
    const isArabic = /[\u0600-\u06FF]/.test(text);
    const metrics = c.measureText(text);
    const total = isArabic ? metrics.width : 0;
    const chars = isArabic ? [] : [...text];
    const widths = isArabic ? [] : chars.map((ch) => c.measureText(ch).width);
    const step = track * size * scale;
    const calcTotal = isArabic ? total : widths.reduce((sum, w) => sum + w, 0) + step * (chars.length - 1);
    const ascent = Math.ceil(metrics.actualBoundingBoxAscent || size * scale * 0.74);
    const descent = Math.ceil(metrics.actualBoundingBoxDescent || size * scale * 0.02);
    const pad = 3;
    const w = Math.ceil(calcTotal) + pad * 2 + Math.ceil(size * scale * 0.04);
    const h = ascent + descent + pad * 2;
    cv.width = upright ? w : h;
    cv.height = upright ? h : w;
    const draw = cv.getContext("2d");
    if (!upright) {
      // It reads up the screen.
      draw.translate(0, w);
      draw.rotate(-Math.PI / 2);
    }
    draw.font = font;
    draw.fillStyle = "#fff";
    draw.textBaseline = "alphabetic";
    draw.textAlign = "left";
    let at = pad + size * scale * 0.02;
    const middles = [];
    if (isArabic) {
      draw.fillText(text, at, pad + ascent);
      middles.push((at + total / 2) / scale);
    } else {
      chars.forEach((ch, i) => {
        draw.fillText(ch, at, pad + ascent);
        middles.push((at + widths[i] / 2) / scale);
        at += widths[i] + step;
      });
    }
    const texture = new THREE.CanvasTexture(cv);
    texture.generateMipmaps = false;
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    return { texture, w: cv.width / scale, h: cv.height / scale, middles };
  }

  /* ——— Build ——— */

  const [, shotIce, shotClear, shotStone, shotPlaster, shotDew] = await Promise.all([
    fontsReady(),
    // The skin of the ice is read far out of focus: a small picture is all it needs.
    picture("ice", 512),
    picture("ice-2", 1024),
    picture("stone", SMALL ? 1024 : 1536),
    picture("plaster", SMALL ? 1024 : 1536),
    picture("condensation", SMALL ? 768 : 1024),
  ]);
  root.dataset.textures = PICTURES.map((name) => `${name}:${pictureFrom[name]}`).join(" ");
  iceShared.uIceMap.value = iceMap(shotIce, true);
  iceShared.uIceIn.value = iceMap(shotClear, false);
  const plaster = surfaceMap(shotPlaster, false);
  placeUniforms.uPlaster.value = plaster.texture;
  placeUniforms.uPlasterTone.value.copy(plaster.tone);
  const stone = surfaceMap(shotStone, true);
  placeUniforms.uStone.value = stone.texture;
  placeUniforms.uStoneTone.value.copy(stone.tone);

  const scene = new THREE.Scene();
  scene.environment = studioEnvironment();
  scene.environmentIntensity = 1;
  const ambient = new THREE.Color(DARK);
  scene.fog = new THREE.Fog(ambient.clone(), 6, 16);

  const FOV = 24;
  const TAN = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  /** The camera looks a little down: the liquid in a glass shows its surface. */
  const LOOK_DOWN = 0.17;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.5, 60);
  /** The same camera without the pointer: the places of the score are set through it. */
  const eye = new THREE.PerspectiveCamera();

  // One lamp beside the environment: it shapes the label and puts a spark in every bead.
  const key = new THREE.DirectionalLight(0xfff6ec, 1.6);
  key.position.set(-5.5, 3.6, 5.2);
  scene.add(key);

  /*
   * The picture the glass refracts: everything that is not glass — the place, the labels,
   * the caps, the surface of the drink, the streams — drawn before each frame into a target
   * of its own: plain (no smoothing), half the frame across, with the smaller copies of
   * itself that rough and misted glass reads. The things that belong in it are on a layer
   * of their own (BEHIND), and so are the lamps that light them.
   */
  const BEHIND = 2;
  const behindFloat =
    renderer.extensions.has("EXT_color_buffer_half_float") || renderer.extensions.has("EXT_color_buffer_float");
  const behind = new THREE.WebGLRenderTarget(4, 4, {
    // Eight bits a channel, kept by the card in the sRGB curve (it encodes on writing and
    // decodes on reading): half the memory of a half-float picture and as fine in the darks.
    // ?behind=float for the half-float one.
    type: behindFloat && query.get("behind") === "float" ? THREE.HalfFloatType : THREE.UnsignedByteType,
    colorSpace: query.get("behind") === "float" ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace,
    minFilter: THREE.LinearMipmapLinearFilter,
    magFilter: THREE.LinearFilter,
    generateMipmaps: true,
    samples: 0,
  });
  iceShared.uBehind.value = behind.texture;
  const inBehind = (...things) => things.forEach((thing) => thing.layers.enable(BEHIND));
  function sizeBehind() {
    const bw = Math.max(4, Math.round(view.w * behindScale()));
    const bh = Math.max(4, Math.round(view.h * behindScale()));
    behind.setSize(bw, bh);
    iceShared.uBehindLod.value = Math.log2(bw);
  }
  /*
   * The place, laid behind the bottles from that same picture: at the soft steps the wall
   * and the counter are painted once, there, and this sheet shows them on the frame.
   */
  const placeCopy = new THREE.Mesh(
    new THREE.PlaneGeometry(2, 2),
    new THREE.ShaderMaterial({
      uniforms: { uBehind: iceShared.uBehind },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4( position.xy, 1.0, 1.0 );
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D uBehind;
        varying vec2 vUv;
        void main() {
          gl_FragColor = vec4( texture2D( uBehind, vUv ).rgb, 1.0 );
          #include <colorspace_fragment>
        }
      `,
      depthTest: false,
      depthWrite: false,
    }),
  );
  placeCopy.frustumCulled = false;
  placeCopy.renderOrder = -100;
  scene.add(placeCopy);
  /** Which of the two shows the place on the frame: the wall and the counter themselves, or the sheet. */
  function placeBy() {
    placeCopy.visible = soft;
    for (const plane of [backWall, barTop]) {
      plane.layers.set(BEHIND);
      if (!soft) plane.layers.enable(0);
    }
  }
  function draw() {
    camera.layers.set(BEHIND);
    renderer.setRenderTarget(behind);
    renderer.render(scene, camera);
    renderer.setRenderTarget(null);
    camera.layers.set(0);
    renderer.render(scene, camera);
  }
  inBehind(key);
  // A near lamp, up and to the left of the place in front.
  const kicker = new THREE.PointLight(0xffffff, 0, 0, 2);
  scene.add(kicker);
  inBehind(kicker);
  // The wall's own colour, thrown back at the bottles from below and behind.
  const bounce = new THREE.HemisphereLight(0xffffff, ambient.clone(), 0.45);
  scene.add(bounce);
  inBehind(bounce);

  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), wallMaterial);
  backWall.frustumCulled = false;
  // The place is drawn after the bottles: what they cover of it is never painted.
  backWall.renderOrder = 5;
  const barTop = new THREE.Mesh(new THREE.PlaneGeometry(90, 40), topMaterial);
  barTop.rotation.x = -Math.PI / 2;
  barTop.frustumCulled = false;
  barTop.renderOrder = 6;
  scene.add(backWall, barTop);
  placeBy();

  /*
   * Condensation at its true size. The picture goes twice round a vessel (once as it is,
   * once mirrored, so the turn closes): on a bottle that is 97 mm of pane to the picture,
   * on the glass 110 mm — beads of a millimetre or two, runs of a few centimetres.
   */
  const dew = dewMap(shotDew);
  // The pixels are textures now.
  for (const shot of [shotIce, shotClear, shotStone, shotPlaster, shotDew]) shot.pixels = null;
  dew.repeat.set(2, 1.42);
  dew.offset.y = -0.04 * 1.42;

  const bottleShape = bottleGeometry();
  const capShape = capGeometry();
  const labelShape = new THREE.CylinderGeometry(
    LABEL_R,
    LABEL_R,
    LABEL_Y1 - LABEL_Y0,
    64,
    1,
    true,
    -Math.PI * LABEL_ARC,
    Math.PI * 2 * LABEL_ARC,
  );
  labelShape.translate(0, (LABEL_Y0 + LABEL_Y1) / 2 - MID, 0);
  const capMetal = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    metalness: 1,
    roughness: 0.3,
    vertexColors: true,
  });

  /** Oat milk as it meets the coffee in the glass: lighter than the latte it makes. */
  const MILK = "#DCBE98";
  /** Black coffee: what is left of the light after the width of the bottle is next to nothing. */
  const COFFEE = new THREE.Vector3(4.6, 6.7, 8.9);

  const labelCanvases = [];
  const bottles = [];
  for (const [i, drink] of DRINKS.entries()) {
    const cv = paintLabel(drink);
    labelCanvases.push(cv);
    // The same pane, turned round the bottle by a third: no two bottles sweat alike.
    const beads = dew.clone();
    beads.offset.x = i * 0.74;
    beads.needsUpdate = true;
    const glass = vesselMaterial({ normalMap: beads, normalScale: 0.85, mist: 0.2 });
    const u = glass.userData.u;
    u.uMilk.value = drink.milk;
    u.uMilkCol.value.set(drink.liquid);
    if (drink.milk) u.uSigma.value.set(2.2, 3.2, 4.6);
    else u.uSigma.value.copy(COFFEE);

    const rig = new THREE.Group();
    const spinner = new THREE.Group();
    rig.add(spinner);
    spinner.add(new THREE.Mesh(bottleShape, glass));
    const paper = labelMaterial(cv);
    renderer.initTexture(paper.map);
    const label = new THREE.Mesh(labelShape, paper);
    spinner.add(label);
    inBehind(label);
    scene.add(rig);

    // The cap rides on the bottle until it is knocked off; then it flies by itself.
    const cap = new THREE.Mesh(capShape, capMetal);
    scene.add(cap);
    inBehind(cap);

    // What the place knows of a bottle: its colour in the wet counter, the paper of its
    // label there, and the colour the window's light takes going through it.
    placeUniforms.uCapR.value[i].set(R * 0.97, 1, drink.milk ? 0.1 : 1, 1);
    placeUniforms.uCapCol.value[i].set(drink.milk ? drink.liquid : "#2A1509").multiplyScalar(drink.milk ? 0.8 : 1);
    placeUniforms.uCapPaper.value[i].set(drink.paper).multiplyScalar(0.9);
    placeUniforms.uCapGlow.value[i].set(drink.milk ? drink.liquid : "#FF8A22").multiplyScalar(drink.milk ? 0.25 : 0.75);
    placeUniforms.uCapPool.value[i] = drink.milk ? 0.5 : 1;

    bottles.push({ rig, spinner, glass, u, cap, fill: F_FULL, focus: 0 });
    await frameDone();
  }

  /*
   * The glass: a tumbler with a wall 3.4 mm thick and a heavy foot. Its outside carries the
   * glass material (the band of the wall edge-on, the lens of the foot, the drink by the
   * chord), written without depth; then the ice in it is drawn, and over both a skin of
   * reflections — the window in the wall in front of the ice. The inside is such a skin too:
   * the brim, the far wall over the drink, the floor.
   */
  const glassShapes = glassGeometries();
  const tumbler = new THREE.Group();
  scene.add(tumbler);
  const glassDew = dew.clone();
  glassDew.repeat.set(2, 0.9);
  glassDew.offset.set(1.22, 0.05);
  glassDew.needsUpdate = true;
  const glassWall = vesselMaterial({ normalMap: glassDew, normalScale: 0.7, mist: 0.3, depthWrite: false, specular: 0.3 });
  const gu = glassWall.userData.u;
  gu.uSigma.value.copy(COFFEE).multiplyScalar(0.82);
  gu.uMilkCol.value.set(MILK);
  gu.uWall.value = 0.0;
  gu.uBend.value.set(0.34, 1.45);
  gu.uGlass.value.set(0.6, 0.67, 0.64);
  gu.uEdge.value = 3.2;
  gu.uThick.value = G_WALL;
  gu.uFloor.value = G_FOOT - GH / 2;
  gu.uBase.value = -GH / 2;
  gu.uDew.value = 0;
  const wallMesh = new THREE.Mesh(glassShapes.outer, glassWall);
  wallMesh.renderOrder = 10;
  const insideMesh = new THREE.Mesh(glassShapes.inner, sheenMaterial(THREE.FrontSide, 0.16));
  insideMesh.renderOrder = 12;
  const skinMesh = new THREE.Mesh(glassShapes.outer, sheenMaterial(THREE.FrontSide, 0.2, 0.6));
  skinMesh.renderOrder = 13;
  tumbler.add(wallMesh, insideMesh, skinMesh);

  // The surface of the drink in the glass: a disc that rises.
  const AMBER = new THREE.Color("#FF8A22").multiplyScalar(0.75);
  const COFFEE_TOP = new THREE.Color(0x1a0e07);
  const LATTE_TOP = new THREE.Color(MILK).multiplyScalar(0.92);
  const surfaceMaterial = new THREE.MeshPhysicalMaterial({
    color: COFFEE_TOP.clone(),
    roughness: 0.08,
    metalness: 0,
    clearcoat: 1,
    clearcoatRoughness: 0.04,
  });
  const surface = new THREE.Mesh(new THREE.CircleGeometry(1, 64), surfaceMaterial);
  surface.rotation.x = -Math.PI / 2;
  tumbler.add(surface);
  inBehind(surface);

  /*
   * The ice in the glass: five blocks, each of its own shape. They are dropped in one after
   * another and pile up dry; the drink comes up under them and they float, two thirds under.
   * Clear, wet, with a cloudy heart; in the drink they take its colour.
   */
  const glassIce = vesselMaterial({ roughness: 0.03, ior: 1.31, env: 1.0 });
  const iu = glassIce.userData.u;
  iu.uSolid.value = 1;
  iu.uSunk.value = 1;
  iu.uFrost.value = 0.85;
  iu.uBend.value.set(0, 1.5);
  iu.uSigma.value.copy(COFFEE);
  iu.uMilkCol.value.set(MILK);
  iu.uPath.value = 0.12;
  iu.uGlass.value.set(0.34, 0.42, 0.48);
  iu.uEdge.value = 1.7;
  // The far faces of a block catch the window too: the lights one sees inside ice.
  const iceDepth = sheenMaterial(THREE.BackSide, 0.2, 0.3);
  /*
   * A block: its shape (half of its sides, the planes that chip it), and its way into the
   * glass. `hit` is where and how it strikes — the floor, the wall or the ice under it —
   * and stops for an instant; `dry` is where it comes to lie; `wet` where it floats;
   * `sink` how far under the others it is held; `knock` what its blow does to the blocks
   * it lands on (which, and by how much they give).
   */
  const CUBES = [
    {
      half: [0.118, 0.104, 0.112],
      chips: [[0.62, 0.62, 0.48, 0.118]],
      hit: [-0.17, 0.288, 0.05, 0.1, 0.5, -0.5],
      dry: [-0.128, 0.272, 0.045, 0.06, 0.5, 0.05],
      wet: [-0.13, 0.1],
      sink: 0.43,
      knock: [],
    },
    {
      half: [0.11, 0.112, 0.118],
      chips: [[-0.7, 0.55, -0.45, 0.122]],
      hit: [0.18, 0.3, -0.05, -0.3, 1.7, 0.55],
      dry: [0.128, 0.282, -0.045, -0.06, 1.9, 0.1],
      wet: [0.135, -0.09],
      sink: 0.45,
      knock: [[0, -0.01, 0, -0.008]],
    },
    {
      half: [0.114, 0.1, 0.116],
      chips: [[0.5, -0.6, 0.62, 0.115], [-0.75, 0.6, 0.25, 0.128]],
      hit: [-0.02, 0.56, 0.11, 0.9, 0.7, -0.6],
      dry: [0.035, 0.5, 0.118, 0.42, 0.9, -0.22],
      wet: [0.06, 0.14],
      sink: 0.215,
      knock: [[0, -0.012, -0.004, 0.006], [1, 0.012, -0.004, 0.006]],
    },
    {
      half: [0.106, 0.11, 0.108],
      chips: [[0.66, 0.6, -0.45, 0.112]],
      hit: [-0.2, 0.64, -0.13, -0.9, 2.2, 0.8],
      dry: [-0.06, 0.512, -0.122, -0.3, 2.6, 0.36],
      wet: [-0.09, -0.13],
      sink: 0.2,
      knock: [[2, 0.01, -0.006, 0.008]],
    },
    {
      half: [0.112, 0.098, 0.106],
      chips: [[-0.58, 0.7, 0.42, 0.108]],
      hit: [0.03, 0.8, 0.01, 1.3, 0.1, 0.9],
      dry: [0.085, 0.735, 0.02, 0.7, 0.3, 0.42],
      wet: [0.04, 0.0],
      sink: 0,
      knock: [[2, 0.008, -0.008, 0.006], [3, -0.008, -0.006, -0.004]],
    },
  ].map((spec, n) => {
    const shape = iceGeometry(331 + n * 17, spec.half, spec.chips, n);
    const mesh = new THREE.Mesh(shape, glassIce);
    mesh.renderOrder = 11;
    const inner = new THREE.Mesh(shape, iceDepth);
    inner.renderOrder = 11.5;
    mesh.add(inner);
    tumbler.add(mesh);
    return { ...spec, mesh };
  });
  /** How long a block takes from the first sight of it to lying still, in screens of scroll. */
  const ICE_FALL = 0.19;
  const ICE_GAP = 0.052;

  // The stream of a pour: a thin body of the drink, falling in an arc from the lip.
  const STREAM_RINGS = 30;
  const STREAM_SIDES = 10;
  function streamMesh(colour) {
    const geometry = new THREE.BufferGeometry();
    const count = STREAM_RINGS * STREAM_SIDES;
    geometry.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geometry.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const index = [];
    for (let j = 0; j < STREAM_RINGS - 1; j++) {
      for (let i = 0; i < STREAM_SIDES; i++) {
        const a = j * STREAM_SIDES + i;
        const b = j * STREAM_SIDES + ((i + 1) % STREAM_SIDES);
        index.push(a, a + STREAM_SIDES, b + STREAM_SIDES, a, b + STREAM_SIDES, b);
      }
    }
    geometry.setIndex(index);
    const mesh = new THREE.Mesh(
      geometry,
      new THREE.MeshPhysicalMaterial({
        color: colour,
        roughness: 0.34,
        metalness: 0,
        clearcoat: 0.3,
        clearcoatRoughness: 0.32,
      }),
    );
    mesh.frustumCulled = false;
    mesh.visible = false;
    scene.add(mesh);
    inBehind(mesh);
    return mesh;
  }
  const streams = [streamMesh(0x2b1609), streamMesh(0xa97c52)];

  if (query.has("labels")) {
    const box = document.createElement("div");
    box.className = "labels";
    labelCanvases.forEach((cv) => box.appendChild(cv));
    document.body.appendChild(box);
    return;
  }

  /* ——— The layout: where everything stands for this screen ——— */

  const view = {
    w: 1,
    h: 1,
    tall: false,
    dist: 7,
    topY: 0,
    wallZ: 0,
    horizon: 0,
    heroRoll: -0.14,
    ring: { centre: new THREE.Vector3(), near: 1.2, across: 2, deep: 1.5, front: 0 },
    detail: [],
    pour: null,
    final: [],
    glassAway: new THREE.Vector3(),
    glassFinal: new THREE.Vector3(),
    anchor: [],
    phraseO: 0,
    haze: [6, 16],
    shelfFoot: 0,
    wallPer: 0.005,
    phrase: null,
    phraseAt: null,
  };

  const pose = (at, roll = 0, yaw = 0) => ({ at, roll, yaw });

  /** The point of the wall behind a place of the screen (CSS pixels). */
  function wallPoint(x, y, out = new THREE.Vector3()) {
    out.set((x / view.w) * 2 - 1, 1 - (y / view.h) * 2, 0.5).unproject(eye);
    out.sub(eye.position);
    return out.multiplyScalar((view.wallZ - eye.position.z) / out.z).add(eye.position);
  }

  function layout() {
    const w = stage.clientWidth;
    const h = stage.clientHeight;
    view.w = w;
    view.h = h;
    const aspect = w / h;
    view.tall = aspect < 0.8;
    renderer.setSize(w, h, false);
    sizeBehind();
    placeUniforms.uRes.value.set(w * DPR, h * DPR);
    camera.aspect = aspect;

    // In front, the bottle leans and fills 84% of the height, or 74% of the width.
    view.heroRoll = view.tall ? -0.15 : -0.13;
    const lean = Math.abs(view.heroRoll);
    const boxW = 2 * R * Math.cos(lean) + HB * Math.sin(lean);
    const boxH = HB * Math.cos(lean) + 2 * R * Math.sin(lean);
    const heroView = Math.max(boxH / 0.84, boxW / (0.74 * aspect));
    const heroDist = heroView / (2 * TAN);
    view.dist = heroDist + 3.4;
    eye.fov = FOV;
    eye.aspect = aspect;
    eye.near = 0.5;
    eye.far = view.dist + 40;
    eye.position.set(0, Math.sin(LOOK_DOWN) * view.dist, Math.cos(LOOK_DOWN) * view.dist);
    eye.lookAt(0, 0, 0);
    eye.updateProjectionMatrix();
    eye.updateMatrixWorld(true);
    const up = new THREE.Vector3().setFromMatrixColumn(eye.matrixWorld, 1);

    /*
     * A thing is placed by what it looks like on the screen: where its middle is, in shares
     * of the screen from the centre (right and up are positive), and how tall the screen is
     * at its depth, in units — the fewer, the nearer the lens.
     */
    const place = (fx, fy, tall) =>
      eye.localToWorld(new THREE.Vector3(fx * tall * aspect, fy * tall, -tall / (2 * TAN)));
    const fill = (size, share) => size / share;

    // The bar. The bottle in front hangs over the counter; the wall is behind the ring.
    const hero = place(view.tall ? 0 : -0.015, view.tall ? 0.03 : -0.005, heroView);
    view.topY = hero.y - MID - (view.tall ? 0.95 : 0.72);
    view.wallZ = hero.z - (view.tall ? 3.6 : 4.25);
    backWall.position.set(0, view.topY + 20, view.wallZ);
    barTop.position.set(0, view.topY, view.wallZ + 20);
    placeUniforms.uTopY.value = view.topY;
    placeUniforms.uWallZ.value = view.wallZ;
    view.horizon = (0.5 - new THREE.Vector3(0, view.topY, view.wallZ).project(eye).y / 2) * h;
    /** A thing standing on the counter: `half` is half its height. Deeper is higher on the screen. */
    const deepest = 2 * TAN * ((eye.position.z - view.wallZ - 0.75) / Math.cos(LOOK_DOWN));
    const stand = (fx, tall, half) => {
      const at = place(fx, 0, Math.min(tall, deepest));
      return at.addScaledVector(up, (view.topY + half - at.y) / up.y);
    };

    // The back shelf: on the wall where the eye meets it under the bar of the page.
    const shelfAt = wallPoint(w / 2, h * (view.tall ? 0.225 : 0.235));
    placeUniforms.uShelf.value.set(shelfAt.y, 0.055, view.tall ? 0.4 : 0.46, 1);
    // Units of the wall to a pixel of the screen, and where the shade under the shelf ends on the screen.
    view.wallPer = shelfAt.distanceTo(wallPoint(w / 2 + 100, h * (view.tall ? 0.225 : 0.235))) / 100;
    view.shelfFoot = (0.5 - new THREE.Vector3(0, shelfAt.y - 0.22, view.wallZ).project(eye).y / 2) * h;

    paintPhrase();

    // The window: its light falls from the upper left, towards the wall. The beam is set so
    // that it lies across the wall behind the bottle and on the counter to the right of it.
    const light = placeUniforms.uLight.value.set(0.34, -0.5, -0.8).normalize();
    const la = placeUniforms.uLA.value.set(-light.z, 0, light.x).normalize();
    const lb = placeUniforms.uLB.value.crossVectors(la, light).normalize();
    if (lb.y < 0) lb.negate();
    const across = (view.dist - view.wallZ) * TAN * aspect;
    const aim = new THREE.Vector3(view.tall ? 0.2 : 0.02 * across, view.topY + (view.tall ? 1.6 : 0.95), view.wallZ);
    placeUniforms.uWindow.value.set(aim.dot(la), aim.dot(lb), view.tall ? 1.7 : Math.min(3.1, across * 0.7), view.tall ? 4.2 : 3.3);
    placeUniforms.uPool.value.set(0, view.topY + (view.tall ? 2.6 : 1.7), across * 1.15, view.tall ? 3.6 : 2.5);

    // Act 1: the ring, wider than deep — it has to turn in front of the wall. A bottle is in
    // front at the angle `front`; the two others are a third of a turn on, at the sides behind.
    const front = view.tall ? -0.04 : -0.07;
    view.ring.near = view.tall ? 0.7 : 1.2;
    view.ring.across = view.tall ? 1.15 : 2.75;
    view.ring.deep = view.tall ? 1.2 : 1.5;
    view.ring.front = front;
    view.ring.centre.set(
      hero.x - view.ring.near * Math.sin(front),
      hero.y,
      hero.z - view.ring.deep * Math.cos(front),
    );

    // Off the screen at the depth of the wings.
    const wingTall = fill(HB, 0.5);
    const wings = 0.5 + ((R + 0.9) / wingTall) / aspect;

    if (view.tall) {
      view.detail = [
        pose(place(0, 0.085, fill(HB, 0.62)), -0.04),
        pose(place(wings, 0.1, wingTall), 0.2, -0.3),
        pose(place(-wings - 0.25, 0.06, wingTall), -0.2, 0.3),
      ];
      // A narrow screen: the glass to the right of the middle, and both bottles pour from the
      // left, their feet out of the frame — like a hand that pours from beyond it.
      const tall = fill(GH, 0.285);
      const glass = stand(0.17, tall, GH / 2);
      view.pour = {
        tall,
        glass,
        side: [1, 1],
        capWay: [1, 1],
        lip: [new THREE.Vector3(-0.36, GH / 2 + 0.5, 0), new THREE.Vector3(-0.36, GH / 2 + 0.5, 0)],
        ready: [new THREE.Vector3(-0.74, 1.24, 0), new THREE.Vector3(-0.74, 1.24, 0)],
        tilt: [1.16, 1.0],
        away: place(-wings + 0.1, 0.24, tall),
      };
      view.glassAway.copy(stand(0.5 + 0.9 / (tall * aspect), tall, GH / 2));
      // The three: Black in front, the two others behind it at its sides. The glass has
      // gone back the way it came — there is no room on this counter for four.
      view.final = [
        pose(stand(0, fill(HB, 0.44), MID), 0, 0),
        pose(stand(0.3, fill(HB, 0.38), MID), 0, -0.2),
        pose(stand(-0.3, fill(HB, 0.38), MID), 0, 0.2),
      ];
      view.glassFinal.copy(view.glassAway);
    } else {
      view.detail = [
        pose(place(0, 0.012, fill(HB, 0.78)), -0.045),
        pose(place(wings, -0.02, wingTall), 0.2, -0.3),
        pose(place(-wings - 0.1, 0.05, wingTall), -0.2, 0.3),
      ];
      // Act 3: the glass stands on the counter before the «O» of the phrase; the bottle comes
      // over it from the left, then the next one from the right. `ready` is where a bottle
      // waits, `lip` where its mouth stays while it swings up to pour.
      const tall = fill(GH, 0.34);
      const glass = stand(view.phraseO, tall, GH / 2);
      view.pour = {
        tall,
        glass,
        side: [1, -1],
        capWay: [-1, 1],
        lip: [new THREE.Vector3(-0.5, GH / 2 + 0.7, 0), new THREE.Vector3(0.5, GH / 2 + 0.7, 0)],
        ready: [new THREE.Vector3(-1.28, 0.98, 0), new THREE.Vector3(1.28, 0.98, 0)],
        tilt: [1.16, 1.0],
        away: place(-wings, 0.24, tall),
      };
      // The glass is slid in along the counter from the right, as a barman would.
      view.glassAway.copy(stand(0.5 + 0.9 / (tall * aspect), tall, GH / 2));
      // Act 4: the glass in front, the three on the counter to the right of the line and the button.
      view.final = [
        pose(stand(0.2465, fill(HB, 0.53), MID), 0, 0),
        pose(stand(0.389, fill(HB, 0.5), MID), 0, -0.2),
        pose(stand(0.103, fill(HB, 0.5), MID), 0, 0.2),
      ];
      view.glassFinal.copy(stand(-0.056, fill(GH, 0.36), GH / 2));
    }
    // The pours, by the tilt alone: when the drink first reaches the lip, and what is left at the end.
    POUR.forEach((pour, k) => {
      const most = view.pour.tilt[k];
      const [t0, t1] = pour.tilt;
      pour.from = t1;
      for (let s = t0; s < t1; s += 0.002) {
        if (lipFill(most * ease(span(s, t0, t1))) < F_FULL) {
          pour.from = s;
          break;
        }
      }
      pour.left = Math.min(F_FULL, lipFill(most));
    });

    // The lines of act 2 point at the coffee in the shoulder, the neck and the label: places
    // on the bottle's wall, in the bottle's own frame (it turns, they do not).
    view.anchor = view.tall
      ? [
          new THREE.Vector3(-0.2, 0.97 - MID, 0.16),
          new THREE.Vector3(-0.115, 1.27 - MID, 0.06),
          new THREE.Vector3(-0.2, 0.42 - MID, 0.238),
        ]
      : [
          new THREE.Vector3(-0.2, 0.97 - MID, 0.16),
          new THREE.Vector3(0.115, 1.27 - MID, 0.06),
          new THREE.Vector3(-0.2, 0.42 - MID, 0.238),
        ];

    kicker.position.set(hero.x - 2.4, hero.y + 3.1, hero.z + 2.6);
    kicker.intensity = 6;

    view.haze = [heroDist + 0.6, heroDist + view.ring.deep * 2 + 1.6];
    camera.near = 0.5;
    camera.far = view.dist + 40;
    camera.updateProjectionMatrix();
  }

  /**
   * The phrase of act 3, painted on the wall, drawn with as many pixels as this screen shows
   * it with. It is set by where it should be seen on the screen; from that, the place and
   * the size it has on the wall.
   */
  function paintPhrase() {
    const { w, h, tall } = view;
    if (view.phrase) view.phrase.texture.dispose();
    const room = view.horizon;
    // Gloock: capitals 0.7 of the size tall, set a hair apart.
    const em = wordWidth("تَعتِيقٌ بَطِيء.", 0) / 200;
    // A wide wall: the phrase stands on the counter, like a thing on the bar — the glass is
    // set before its «O», and the pour happens over the letters, not across them. A tall
    // one: it stands on end from the counter up past the shelf (the shelf and what stands on
    // it are in front of the paint), left of the glass: a face with hairlines wants the size.
    const top = tall ? h * 0.13 : view.shelfFoot;
    const free = room - top;
    const ink = tall
      ? inkCanvas("تَعتِيقٌ بَطِيء.", Math.min((0.95 * free) / em, (0.84 * w) / 0.7), 0, false)
      : inkCanvas("تَعتِيقٌ بَطِيء.", Math.min((0.92 * w) / em, (room * 0.56) / 0.7), 0);
    const spot = tall ? [w * 0.41, top + free * 0.5] : [w / 2, room - ink.h / 2 - h * 0.012];
    view.phraseO = tall ? 0 : ((ink.middles[0] || ink.w / 2) - ink.w / 2) / w;
    const mid = wallPoint(spot[0], spot[1]);
    const per = mid.distanceTo(wallPoint(spot[0] + 100, spot[1])) / 100;
    view.phrase = ink;
    view.phraseAt = { x: mid.x, y: mid.y, w: ink.w * per, h: ink.h * per };
    placeUniforms.uPhrase.value = ink.texture;
  }

  /* ——— A frame ——— */

  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  if (!REDUCED) {
    addEventListener(
      "pointermove",
      (event) => {
        if (event.pointerType === "touch") return;
        pointer.tx = clamp((event.clientX / innerWidth) * 2 - 1, -1, 1);
        pointer.ty = clamp((event.clientY / innerHeight) * 2 - 1, -1, 1);
      },
      { passive: true },
    );
  }

  function scrollGoal() {
    const range = sceneEl.offsetHeight - stage.clientHeight;
    if (range <= 0) return 0;
    return clamp(-sceneEl.getBoundingClientRect().top / range);
  }

  const THIRD = (Math.PI * 2) / 3;
  const TURN = Math.PI * 2;
  const turnAt = (s) => STEPS.reduce((sum, [a, b]) => sum + ease(span(s, a, b)), 0);

  /**
   * How full a bottle may be, tilted by `angle`, before the drink stands above its lip. The
   * drink keeps level: it stands at a share of the height the bottle takes up in the world.
   */
  function lipFill(angle) {
    const up = Math.cos(angle);
    const side = Math.abs(Math.sin(angle));
    const lo = Math.min((FILL_LO - MID) * up, (FILL_HI - MID) * up) - R * side;
    const hi = Math.max((FILL_LO - MID) * up, (FILL_HI - MID) * up) + R * side;
    return ((LIP_Y - MID) * up - LIP_R * side - lo) / (hi - lo);
  }
  const tiltAt = (k, s) => {
    const [t0, t1, t2] = POUR[k].tilt;
    return view.pour.tilt[k] * ease(span(s, t0, t1)) * (1 - ease(span(s, t1, t2)));
  };
  /** What share of its pour a bottle has given by `s`. */
  const pouredAt = (k, s) => {
    const pour = POUR[k];
    if (s <= pour.from) return 0;
    if (s >= pour.tilt[1]) return 1;
    const now = Math.min(F_FULL, lipFill(tiltAt(k, s)));
    return clamp((F_FULL - now) / Math.max(1e-4, F_FULL - pour.left));
  };

  const TONE_COLOUR = Object.fromEntries(
    Object.entries(TONES).map(([name, tone]) => [
      name,
      {
        wall: new THREE.Color(tone.wall),
        hi: new THREE.Color(tone.hi),
        lo: new THREE.Color(tone.lo),
        top: new THREE.Color(tone.top),
        ink: new THREE.Color(tone.ink),
      },
    ]),
  );
  const tmp = new THREE.Vector3();
  const tmp2 = new THREE.Vector3();
  const base = new THREE.Vector3();
  const lipLocal = new THREE.Vector3();
  const quat = new THREE.Quaternion();
  const euler = new THREE.Euler();
  const camRight = new THREE.Vector3();
  const camUp = new THREE.Vector3();
  const originOf = FLOODS.map(() => ({ x: 0, y: 0 }));
  const reach = FLOODS.map(() => 0);
  let topFlood = -1;
  let progress = REDUCED ? 0 : scrollGoal();

  /** How the bottles stand on the ring when they are not in front. */
  const RING_ROLL = [-0.03, 0.05, -0.06];

  /** Where the blocks of the interface stand on the stage: measured on a resize, not a frame. */
  let uiSpots = [];
  let leaderFrom = [];
  function measureUi() {
    const stageBox = stage.getBoundingClientRect();
    uiSpots = uiBlocks.map((block) => {
      const box = (block.querySelector(".final-body") || block).getBoundingClientRect();
      const y = box.top - stageBox.top + box.height / 2;
      return { x: box.left - stageBox.left + box.width / 2, y, low: y > view.horizon - 6 };
    });
    // A callout's line leaves from beside its word; on a tall screen, from over it.
    leaderFrom = callouts.map((callout, n) => {
      const box = callout.querySelector(".callout-word").getBoundingClientRect();
      const left = box.left - stageBox.left;
      const top = box.top - stageBox.top;
      if (view.tall) return { x: left + 1, y: top - 12 };
      if (document.documentElement.dir === "rtl") {
        return { x: n === 1 ? left + box.width + 18 : left - 18, y: top + box.height * 0.46 };
      }
      return { x: n === 1 ? left - 18 : left + box.width + 18, y: top + box.height * 0.46 };
    });
  }

  function toScreen(vector) {
    tmp.copy(vector).project(camera);
    return { x: (tmp.x * 0.5 + 0.5) * view.w, y: (-tmp.y * 0.5 + 0.5) * view.h };
  }
  /** Pixels to a unit at the depth of a point. */
  function pixelsAt(vector) {
    const depth = tmp.copy(vector).applyMatrix4(camera.matrixWorldInverse).z;
    return view.h / (2 * TAN * Math.max(0.1, -depth));
  }

  /** One bottle's stance while its poses are blended; `take` lets the next pose take over by `w`. */
  const stance = { roll: 0, yaw: 0, idle: 0 };
  function take(at, next, w, idle) {
    if (w <= 0) return;
    at.lerp(next.at, w);
    stance.roll = lerp(stance.roll, next.roll, w);
    stance.yaw = lerp(stance.yaw, next.yaw, w);
    stance.idle = lerp(stance.idle, idle, w);
  }

  let shownAct = -1;
  const calloutShown = callouts.map(() => null);
  let finalShown = null;

  /* ——— 1. Interactive 360° Drag Engine State ——— */
  let isDragging = false;
  let dragStartX = 0;
  let dragVelocity = 0;
  let freeDragRotation = 0;

  const sound = { check: () => {} };

  function update(dt, time) {
    const s = progress * T_END;
    const live = REDUCED ? 0 : 1;
    const turn = turnAt(s);
    // How far the bottles are into each of the later acts.
    const wD = ease(span(s, STEPS[2][0] + 0.12, STEPS[2][1] + 0.05));
    const wF = ease(span(s, T_FINAL - 0.02, T_FINAL + 0.5));
    const wG = ease(span(s, GLASS_UP[0], GLASS_UP[1]));

    // The pointer is a second cameraman: the bottles lean to it, the word slides the other way.
    const follow = 1 - Math.exp(-dt * 4);
    pointer.x += (pointer.tx - pointer.x) * follow;
    pointer.y += (pointer.ty - pointer.y) * follow;
    camRight.setFromMatrixColumn(eye.matrixWorld, 0);
    camUp.setFromMatrixColumn(eye.matrixWorld, 1);
    camera.position
      .copy(eye.position)
      .addScaledVector(camRight, pointer.x * 0.16)
      .addScaledVector(camUp, -pointer.y * 0.1);
    camera.lookAt(0, 0, 0);
    camera.updateMatrixWorld();

    // The glass stands on the counter: slid in from the right in act 3, along to its place in act 4.
    const glassAt = tumbler.position;
    glassAt.lerpVectors(view.glassAway, view.pour.glass, wG);
    glassAt.lerp(view.glassFinal, wF);
    tumbler.rotation.y = 0.4 + (1 - wG) * 1.4 + wF * 0.9;
    tumbler.visible = wG > 0;
    tumbler.updateMatrixWorld(true);

    bottles.forEach((bottle, j) => {
      const at = bottle.rig.position;

      // Act 1: the ring. In front a bottle leans; behind, it stands straighter.
      const angle = view.ring.front + (j - turn) * THIRD;
      const round = (((j - turn) % 3) + 3) % 3;
      const focus = ease(1 - clamp(Math.min(round, 3 - round)));
      bottle.focus = focus;
      // The ring is narrow in front and wide behind: the bottle that leaves and the bottle
      // that comes pass close to the middle, and the two that wait stand at the edges.
      const behind = smoothstep(0.35, 1, (1 - Math.cos(angle - view.ring.front)) / 1.5);
      at.set(
        view.ring.centre.x + lerp(view.ring.near, view.ring.across, behind) * Math.sin(angle),
        view.ring.centre.y + (1 - focus) * [0.04, -0.03, 0.05][j],
        view.ring.centre.z + view.ring.deep * Math.cos(angle),
      );
      stance.roll = lerp(RING_ROLL[j], view.heroRoll, focus);
      stance.yaw = (1 - focus) * Math.sin(angle) * -0.25;
      stance.idle = 1;

      // Act 2: Black in the middle, the two others off to the sides.
      take(at, view.detail[j], wD, 0.25);

      // Act 3: the pours. The mouth comes to its place over the glass and stays there
      // while the bottle swings up round it.
      let tilt = 0;
      const k = j;
      if (k < 2) {
        const pour = POUR[k];
        const side = view.pour.side[k];
        tilt = tiltAt(k, s);
        const wIn = ease(span(s, pour.in[0], pour.in[1]));
        if (wIn > 0) {
          // It waits upright beside the glass; as it tips, its mouth comes over the glass.
          euler.set(0, 0, -side * tilt);
          lipLocal.set(side * LIP_R, LIP_Y - MID, 0).applyEuler(euler);
          base.copy(view.pour.glass).add(view.pour.lip[k]).sub(lipLocal);
          tmp2.copy(view.pour.glass).add(view.pour.ready[k]);
          base.lerpVectors(tmp2, base, smoothstep(0, 0.66, tilt));
          at.lerp(base, wIn);
          stance.roll = lerp(stance.roll, 0, wIn);
          stance.yaw = lerp(stance.yaw, 0, wIn);
          stance.idle = lerp(stance.idle, 0, wIn);
        }
        if (pour.out) {
          const wOut = ease(span(s, pour.out[0], pour.out[1]));
          if (wOut > 0) {
            at.lerp(view.pour.away, wOut);
            stance.roll = lerp(stance.roll, 0.12, wOut);
          }
        }
        stance.roll -= side * tilt;
      }

      // Act 4: the three come down and stand on the counter.
      take(at, view.final[j], wF, 0.5);

      // A bottle in the air breathes and rocks a little; what is in it stays level.
      const quiet = (1 - clamp(tilt * 3)) * (1 - wF);
      at.y += live * Math.sin((time * Math.PI * 2) / 6 + j * 2.1) * 0.026 * quiet;
      const sway = live * Math.sin((time * Math.PI * 2) / 8 + j * 1.7) * 0.022 * quiet;
      bottle.rig.rotation.set(
        pointer.y * 0.105 * (1 - wF),
        stance.yaw + pointer.x * 0.105,
        stance.roll + sway,
      );

      // By itself a bottle turns slowly to and fro, never hiding its name. The scroll adds
      // whole turns: one for Black as the page opens, one for each bottle with each third
      // of the ring, one for Black in detail — so it always ends face on.
      const idle = 0.42 * Math.sin(live * ((time * Math.PI * 2) / 15) + [-0.45, 0.2, 0.62][j]);
      bottle.spinner.rotation.y =
        idle * stance.idle * (1 - clamp(tilt * 2)) +
        TURN * (turn - j) +
        (j === 0 ? TURN * (ease(span(s, 0.06, 0.52)) + smoothstep(STEPS[2][1], CALL[2] - 0.08, s)) : 0) +
        (j === 0 ? freeDragRotation : 0);

      bottle.rig.updateMatrixWorld(true);

      // The drink keeps level. A bottle that has poured holds what the lip let it keep.
      const e = bottle.rig.matrixWorld.elements;
      const up = e[5];
      const side = Math.sqrt(Math.max(0, 1 - up * up));
      const lo = Math.min((FILL_LO - MID) * up, (FILL_HI - MID) * up) - R * side;
      const hi = Math.max((FILL_LO - MID) * up, (FILL_HI - MID) * up) + R * side;
      const lip = (LIP_Y - MID) * up - LIP_R * side;
      let full = F_FULL;
      let open = 0;
      if (k < 2) {
        const pour = POUR[k];
        open = span(s, pour.cap, pour.cap + 0.3);
        if (s > pour.tilt[1]) full = pour.left;
        else if (open > 0) full = Math.min(F_FULL, (lip - lo) / (hi - lo));
      }
      bottle.fill = full;
      bottle.u.uLevel.value = e[13] + lo + full * (hi - lo);
      bottle.lipY = e[13] + lip;

      // The cap: on the bottle, or knocked off — a short hop up, then away to the side and
      // down out of the frame, turning.
      const cap = bottle.cap;
      cap.position.set(0, LIP_Y - MID, 0).applyMatrix4(bottle.rig.matrixWorld);
      cap.quaternion.setFromRotationMatrix(bottle.rig.matrixWorld).multiply(bottle.spinner.quaternion);
      if (open > 0) {
        const away = view.pour.capWay[k];
        cap.position.x += away * 2.6 * open;
        cap.position.y += 1.15 * open - 3.2 * open * open;
        cap.position.z += 0.4 * open;
        euler.set(open * 9, open * 2, -away * open * 7);
        cap.quaternion.multiply(quat.setFromEuler(euler));
      }
      cap.visible = open < 1;

      // The beads of water show on a bottle that is large on the screen.
      const px = pixelsAt(at) * HB;
      bottle.glass.normalScale.setScalar(lerp(0.3, 0.8, smoothstep(0.3 * view.h, 0.7 * view.h, px)));

      // Where it is, for the place: its shadow in the window's light, its image in the counter.
      placeUniforms.uCapA.value[j].set(0, -MID, 0).applyMatrix4(bottle.rig.matrixWorld);
      placeUniforms.uCapB.value[j].set(0, HG - MID, 0).applyMatrix4(bottle.rig.matrixWorld);
    });

    // The pours: the stream, the level in the glass, the milk.
    const poured = [pouredAt(0, s - 0.05), pouredAt(1, s - 0.05)];
    const filled = POUR_FILL[0] * poured[0] + POUR_FILL[1] * poured[1];
    const levelLocal = lerp(G_FOOT, G_BRIM, filled);
    const levelWorld = glassAt.y - GH / 2 + levelLocal;
    const cloud = smoothstep(POUR[1].from + 0.02, POUR[1].from + CLOUD, s);
    gu.uLevel.value = filled > 0.001 ? levelWorld : -1e4;
    gu.uCloud.value.set(glassAt.x, glassAt.y, glassAt.z, cloud);
    gu.uTime.value = time;
    iu.uLevel.value = gu.uLevel.value;
    iu.uCloud.value.copy(gu.uCloud.value);
    iu.uTime.value = time;
    surface.visible = filled > 0.001;
    surface.position.y = levelLocal - GH / 2;
    surface.scale.setScalar(glassInner(levelLocal) - 0.004);
    surfaceMaterial.color.copy(COFFEE_TOP).lerp(LATTE_TOP, smoothstep(0.08, 0.7, cloud));

    /*
     * The ice. Each block falls — faster and faster, turning — strikes what is under it or
     * the wall, stops for an instant on its edge, and tips over to where it will lie; the
     * blocks it struck give a little. Weight, no bouncing. Then the drink comes up, and the
     * pile floats: the top block two thirds under, the others held below it.
     */
    const whenStruck = (n) => ICE_DROP + n * ICE_GAP + ICE_FALL * 0.56;
    CUBES.forEach((cube, n) => {
      const tau = span(s, ICE_DROP + n * ICE_GAP, ICE_DROP + n * ICE_GAP + ICE_FALL);
      const fallen = clamp(tau / 0.56);
      const air = 1 - fallen * fallen;
      const rest = clamp((tau - 0.63) / 0.37);
      const lie = 1 - Math.pow(1 - rest, 3);
      // Where it lies dry, less what later blows have not yet done to it.
      let dx = 0;
      let dy = 0;
      let dz = 0;
      CUBES.forEach((other, m) => {
        other.knock.forEach(([who, x, y, z]) => {
          if (who !== n) return;
          const given = 1 - Math.pow(1 - span(s, whenStruck(m), whenStruck(m) + 0.035), 3);
          dx += x * given;
          dy += y * given;
          dz += z * given;
        });
      });
      const size = cube.half[1] * 2;
      const afloat = levelLocal - cube.sink - size * 0.17;
      const dryY = lerp(cube.hit[1], cube.dry[1], lie) + dy;
      const y = Math.max(dryY, afloat);
      const lift = smoothstep(0, 0.1, y - dryY);
      const bob = live * lift * Math.sin(time * 1.3 + n * 1.9) * 0.005;
      cube.mesh.visible = tau > 0;
      cube.mesh.position.set(
        lerp(lerp(cube.hit[0], cube.dry[0], lie) + dx, cube.wet[0], lift),
        y + bob - GH / 2 + air * (2.6 + n * 0.2),
        lerp(lerp(cube.hit[2], cube.dry[2], lie) + dz, cube.wet[1], lift),
      );
      cube.mesh.rotation.set(
        lerp(cube.hit[3], cube.dry[3], lie) * (1 - lift * 0.7) + air * 2.4 + live * lift * Math.sin(time * 0.7 + n) * 0.04,
        lerp(cube.hit[4], cube.dry[4], lie) + lift * 0.5 + air * 1.6,
        lerp(cube.hit[5], cube.dry[5], lie) * (1 - lift * 0.7) - air * 2.0,
      );
    });
    // Where the blocks are, for the shade they lay on one another.
    CUBES.forEach((cube, n) => {
      if (cube.mesh.visible && tumbler.visible) cube.mesh.getWorldPosition(iceShared.uIceAt.value[n]);
      else iceShared.uIceAt.value[n].set(0, 1e4, 0);
    });
    // The glass sweats once it is cold: as the drink fills it.
    gu.uDew.value = smoothstep(0.12, 0.7, filled);
    // The glass, for the place: clear when it is empty, coffee when it is full, milk at the end.
    const pu = placeUniforms;
    pu.uCapA.value[3].set(glassAt.x, glassAt.y - GH / 2, glassAt.z);
    pu.uCapB.value[3].set(glassAt.x, glassAt.y + GH / 2, glassAt.z);
    pu.uCapR.value[3].set(0.33, tumbler.visible ? 1 : 0, lerp(lerp(0.85, 1, filled), 0.25, cloud), 0);
    pu.uCapCol.value[3].copy(ambient).lerp(COFFEE_TOP, smoothstep(0, 0.5, filled)).lerp(LATTE_TOP, cloud * 0.8);
    pu.uCapGlow.value[3].set(0.5, 0.46, 0.4).lerp(AMBER, smoothstep(0, 0.4, filled)).lerp(LATTE_TOP, cloud);
    // An empty glass lets a little clear light down to the counter; coffee, a pool of amber; milk, less.
    pu.uCapPool.value[3] = lerp(0.12, 1, smoothstep(0, 0.4, filled)) * lerp(1, 0.4, cloud);

    streams.forEach((mesh, k) => {
      const pour = POUR[k];
      const head = span(s, pour.from, pour.from + 0.07);
      const tail = span(s, pour.tilt[1], pour.tilt[1] + 0.07);
      mesh.visible = head > 0 && tail < 1 && s > pour.from;
      if (!mesh.visible) return;
      const bottle = bottles[k];
      const side = view.pour.side[k];
      // From the lowest point of the lip, to the middle of the glass at the height of the drink (or of the ice).
      tmp.set(side * LIP_R, LIP_Y - MID, 0).applyMatrix4(bottle.rig.matrixWorld);
      const landY = Math.max(levelWorld, glassAt.y - GH / 2 + G_FOOT + 0.3);
      const drop = Math.max(0.2, tmp.y - landY);
      const across = glassAt.x + side * -0.04 - tmp.x;
      const flow = smoothstep(0, 0.05, s - pour.from) * (1 - 0.35 * tail);
      buildStream(mesh, tmp, across, drop, glassAt.z - tmp.z, tail, head, 0.042 * flow, time, live);
    });

    // The floods, and with them the colour of the air round the bottles.
    ambient.copy(TONE_COLOUR[PASSES[0]].wall);
    topFlood = -1;
    let rising = -1;
    FLOODS.forEach((flood, k) => {
      const t = span(s, flood.from, flood.to);
      ambient.lerp(TONE_COLOUR[flood.tone].wall, ease(t));
      reach[k] = t >= 1 ? Infinity : 0;
      if (t >= 1) topFlood = k;
      else if (t > 0) rising = k;
    });
    const under = topFlood + 1;
    const over = rising >= 0 ? rising + 1 : under;
    const bu = placeUniforms;
    [under, over].forEach((pass, slot) => {
      const tone = TONE_COLOUR[PASSES[pass]];
      bu.uWall.value[slot].copy(tone.wall);
      bu.uHi.value[slot].copy(tone.hi);
      bu.uLo.value[slot].copy(tone.lo);
      bu.uTop.value[slot].copy(tone.top);
      bu.uInk.value[slot].copy(tone.ink);
      bu.uShow.value[slot].fromArray(PAINT[pass]);
    });
    if (rising >= 0) {
      const flood = FLOODS[rising];
      const e = ease(span(s, flood.from, flood.to));
      const o = toScreen(flood.by === 3 ? glassAt : bottles[flood.by].rig.position);
      originOf[rising] = o;
      const far = Math.hypot(Math.max(o.x, view.w - o.x), Math.max(o.y, view.h - o.y));
      const edge = Math.max(48, far * 0.18);
      const r1 = e * (far + edge);
      reach[rising] = r1 - edge * 0.5;
      bu.uFlood.value.set(o.x * DPR, o.y * DPR, Math.max(0, r1 - edge) * DPR, r1 * DPR);
    } else {
      bu.uFlood.value.set(0, 0, -2, -1);
    }

    // The phrase slides along the wall against the scroll.
    const phraseAt = view.phraseAt;
    bu.uRect.value.set(
      phraseAt.x - phraseAt.w / 2 + (view.tall ? 0 : (T_POUR + 1.05 - s) * 0.16),
      phraseAt.y + phraseAt.h / 2 + (view.tall ? (s - T_POUR - 0.95) * 0.16 : 0),
      phraseAt.w,
      phraseAt.h,
    );

    // The lamp of act 2 is on the wall behind Black. The blinds stir a little by themselves,
    // and the light moves down the wall with the scroll, as the sun does with the hour.
    tmp.copy(bottles[0].rig.position).sub(camera.position);
    tmp.multiplyScalar((view.wallZ - camera.position.z) / tmp.z).add(camera.position);
    bu.uLamp.value.set(
      tmp.x,
      tmp.y + 0.1,
      Math.min(view.h * 0.5, view.w * 0.62) * view.wallPer * (0.92 + 0.1 * smoothstep(T_DETAIL, T_POUR, s)),
      1,
    );
    bu.uSway.value = live * Math.sin(time * 0.33) * 0.07 + s * 0.13;

    // The haze belongs to the depth of the ring; after act 1 the air is clear.
    scene.fog.near = lerp(view.haze[0], 60, wD);
    scene.fog.far = lerp(view.haze[1], 90, wD);
    scene.fog.color.copy(ambient);
    bounce.groundColor.copy(ambient);

    // Each block of the interface changes its tone when the flood reaches it.
    let state = s < 0.2 ? 0 : 1;
    uiBlocks.forEach((block, n) => {
      const { x, y } = uiSpots[n];
      let pass = 0;
      FLOODS.forEach((_, k) => {
        if (reach[k] > Math.hypot(x - originOf[k].x, y - originOf[k].y)) pass = k + 1;
      });
      // Over the counter the interface is always light: the stone stays dark.
      const tone = uiSpots[n].low ? "dark" : TONES[PASSES[pass]].ui;
      if (block.dataset.tone !== tone) block.dataset.tone = tone;
      if (block === captionBlock && pass > 0) state = pass < 3 ? pass + 1 : -1;
    });
    showState(REDUCED ? 0 : state);

    // Which act the interface is in: the pointer of the drinks belongs to the first.
    const act = s < T_DETAIL + 0.1 ? 0 : s < T_POUR + 0.1 ? 1 : s < T_FINAL + 0.1 ? 2 : 3;
    if (act !== shownAct) {
      shownAct = act;
      stage.dataset.act = String(act);
    }

    // Act 2: the lines come on in turn. A tall screen has room for one: the newest.
    let newest = -1;
    CALL.forEach((at, n) => {
      if (s >= at && s < CALL_OFF) newest = n;
    });
    callouts.forEach((callout, n) => {
      const on = s >= CALL[n] && s < CALL_OFF && (!view.tall || REDUCED || n === newest);
      if (on === calloutShown[n]) return;
      calloutShown[n] = on;
      callout.classList.toggle("is-on", on);
      leaders[n].classList.toggle("is-on", on);
    });
    // Their lines follow the bottle: it breathes, and the lines breathe with it.
    if (wD > 0 && s < T_POUR + 0.3) {
      const rig = bottles[0].rig;
      leaders.forEach((leader, n) => {
        tmp.copy(view.anchor[n]).applyMatrix4(rig.matrixWorld).project(camera);
        const ax = ((tmp.x * 0.5 + 0.5) * view.w).toFixed(1);
        const ay = ((-tmp.y * 0.5 + 0.5) * view.h).toFixed(1);
        const from = leaderFrom[n];
        const d = view.tall
          ? `M${from.x.toFixed(1)} ${from.y.toFixed(1)}V${ay}H${ax}`
          : `M${from.x.toFixed(1)} ${from.y.toFixed(1)}L${ax} ${ay}`;
        leader.firstElementChild.setAttribute("d", d);
        for (const circle of leader.querySelectorAll("circle")) {
          circle.setAttribute("cx", ax);
          circle.setAttribute("cy", ay);
        }
      });
    }

    // Act 4: the line and the button.
    const finalOn = s >= FINAL_ON;
    if (finalOn !== finalShown) {
      finalShown = finalOn;
      finalBlock.classList.toggle("is-on", finalOn);
    }

    stage.classList.toggle("is-moving", s > 0.06);
  }

  /** The stream: rings along the arc a falling drink makes, from `tail` to `head` of it. */
  function buildStream(mesh, from, across, drop, depth, tail, head, radius, time, live) {
    const position = mesh.geometry.attributes.position;
    const normal = mesh.geometry.attributes.normal;
    for (let j = 0; j < STREAM_RINGS; j++) {
      const t = lerp(tail, head, j / (STREAM_RINGS - 1));
      // It leaves the lip sideways and gravity does the rest: across by t, down by t².
      const x = from.x + across * t;
      const y = from.y - drop * (0.14 * t + 0.86 * t * t);
      const z = from.z + depth * t;
      // The way it is going there, and across that.
      let tx = across;
      let ty = -drop * (0.14 + 1.72 * t);
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl;
      ty /= tl;
      // Thick at the lip, drawn thin as it gathers speed; a ripple runs down it.
      const thin = 0.5 + 0.5 / (1 + 3.2 * t);
      const ripple = 1 + live * 0.07 * Math.sin(t * 22 - time * 11);
      const end = j === 0 || j === STREAM_RINGS - 1 ? 0.35 : 1;
      const r = Math.max(0.0005, radius * thin * ripple * end);
      for (let i = 0; i < STREAM_SIDES; i++) {
        const a = (across < 0 ? -1 : 1) * (i / STREAM_SIDES) * Math.PI * 2;
        const cos = Math.cos(a);
        const sin = Math.sin(a);
        // The ring lies across the stream: one axis in the plane of the fall, one toward the lens.
        const nx = -ty * cos;
        const ny = tx * cos;
        const nz = sin;
        const k = j * STREAM_SIDES + i;
        position.setXYZ(k, x + nx * r, y + ny * r, z + nz * r);
        normal.setXYZ(k, nx, ny, nz);
      }
    }
    position.needsUpdate = true;
    normal.needsUpdate = true;
  }

  /* ——— Checks: ?hud ——— */

  let hud = null;
  const times = [];
  const costs = [];
  if (HUD) {
    hud = document.createElement("pre");
    hud.className = "hud";
    document.body.appendChild(hud);
  }
  const debugInfo = renderer.getContext().getExtension("WEBGL_debug_renderer_info");
  const gpu = debugInfo ? renderer.getContext().getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) : "unknown";
  let hudAt = 0;
  let benchLine = "";
  let readyAt = 0;
  function report(now, dtMs, costMs) {
    times.push(dtMs);
    costs.push(costMs);
    if (times.length > 600) {
      times.shift();
      costs.shift();
    }
    if (now - hudAt < 500) return;
    hudAt = now;
    const sorted = [...times].sort((a, b) => a - b);
    const mean = times.reduce((sum, v) => sum + v, 0) / times.length;
    const p99 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))];
    const cost = costs.reduce((sum, v) => sum + v, 0) / costs.length;
    const info = renderer.info;
    const stats = {
      fps: +(1000 / mean).toFixed(1),
      low: +(1000 / p99).toFixed(1),
      worst: +sorted[sorted.length - 1].toFixed(1),
      cpu: +cost.toFixed(2),
      frames: times.length,
    };
    if (window.__bench) stats.bench = +window.__bench.mean.toFixed(2);
    stats.density = density;
    stats.place = LEVELS[level].place;
    stats.step = level + 1;
    window.__stats = stats;
    hud.textContent =
      `fps ${stats.fps}  (1% low ${stats.low}, worst frame ${stats.worst} ms)\n` +
      `js+draw ${stats.cpu} ms a frame, over ${stats.frames} frames\n` +
      `${view.w}×${view.h} @${density}x  place ${soft ? LEVELS[level].place + " px a point" : "sharp"}${SMOOTH ? "  msaa" : ""}  (step ${level + 1} of ${LEVELS.length})  label ×${LABEL_SCALE}  aniso ${MAX_ANISO}\n` +
      `tris ${info.render.triangles}  calls ${info.render.calls}  tex ${info.memory.textures}\n` +
      `screen ${(progress * T_END).toFixed(2)} of ${T_END.toFixed(1)}  tone ${TONE}  first frame at ${readyAt} ms\n` +
      `textures ${root.dataset.textures}\n${gpu}` +
      benchLine;
  }

  /* ——— Reduced motion: a still of each act, set in a section of its own ——— */

  /** Where on the score each still is taken, and which blocks of the interface go with it. */
  const STILLS = [
    { at: 0, blocks: [".bar", ".captions"] },
    { at: CALL_OFF - 0.06, blocks: [".detail"] },
    { at: POUR[0].tilt[1] - 0.06, blocks: [".slow"] },
    { at: T_END, blocks: [".final"] },
  ];
  const lent = [];

  function clearStills() {
    // The interface goes back on the stage, where it is measured.
    lent
      .splice(0)
      .reverse()
      .forEach(([node, parent, next]) => parent.insertBefore(node, next));
    $$(".still", sceneEl).forEach((el) => el.remove());
    stage.hidden = false;
    calloutShown.fill(null);
    finalShown = null;
  }

  function buildStills() {
    clearStills();
    layout();
    measureUi();
    const made = STILLS.map((still) => {
      progress = still.at / T_END;
      update(0, 0);
      draw();
      const el = document.createElement("section");
      el.className = "still";
      const shot = new Image();
      shot.className = "still-shot";
      shot.alt = "";
      shot.src = canvas.toDataURL("image/jpeg", 0.92);
      el.append(shot);
      return { el, still, tone: TONES[PASSES[topFlood + 1]].ui };
    });
    made.forEach(({ el, still, tone }) => {
      still.blocks.forEach((selector) => {
        const node = stage.querySelector(selector);
        lent.push([node, node.parentNode, node.nextSibling]);
        el.appendChild(node);
        [node, ...$$("[data-ui]", node)].forEach((part) => {
          const spot = uiSpots[uiBlocks.indexOf(part)];
          if (part.hasAttribute("data-ui")) part.dataset.tone = spot && spot.low ? "dark" : tone;
        });
      });
      sceneEl.appendChild(el);
    });
    // Every act shows what it has to say at once: nothing waits for a scroll.
    showState(0);
    callouts.forEach((callout) => callout.classList.add("is-on"));
    leaders.forEach((leader) => leader.classList.add("is-on"));
    finalBlock.classList.add("is-on");
    stage.hidden = true;
  }

  /* ——— Go ——— */

  layout();
  measureUi();
  fontsReady().then(measureUi);
  if (!REDUCED) {
    let seenW = view.w;
    let seenH = view.h;
    new ResizeObserver(() => {
      if (stage.clientWidth === seenW && stage.clientHeight === seenH) return;
      seenW = stage.clientWidth;
      seenH = stage.clientHeight;
      layout();
      measureUi();
    }).observe(stage);
  }

  // ?off=glass,place,sheen — parts of the scene left out, to see what each costs.
  const OFF = (query.get("off") || "").split(",");
  if (OFF[0]) {
    scene.traverse((node) => {
      if (!node.isMesh) return;
      const m = node.material;
      const kind = m.userData.u ? "glass" : m.isShaderMaterial ? "place" : m.transparent ? "sheen" : "solid";
      if (OFF.includes(kind)) node.layers.set(1);
    });
  }

  /*
   * Warm-up. Every state of the score is drawn once before the canvas is shown — the pour
   * with the glass, the ice and the stream, the last act, the lamp, a flood — so that every
   * program is built and every picture is on the card by then, and nothing is met for the
   * first time in the middle of a scroll. One pixel read back makes the card finish it now.
   */
  const gl = renderer.getContext();
  const here = progress;
  for (const at of [POUR[0].tilt[1], POUR[1].tilt[1] + 0.2, T_END, CALL[1], FLOODS[0].from + 0.2]) {
    progress = at / T_END;
    update(0, 0);
    draw();
  }
  progress = here;
  update(0, 0);
  draw();
  gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  await frameDone();
  canvas.classList.add("is-ready");
  readyAt = Math.round(performance.now());
  labelCanvases.forEach((cv) => {
    cv.width = cv.height = 0;
  });
  root.classList.add("is-live");

  if (REDUCED) {
    buildStills();
    let waiting = 0;
    addEventListener("resize", () => {
      clearTimeout(waiting);
      waiting = setTimeout(buildStills, 250);
    });
    return;
  }

  if (BENCH) {
    // The whole score, a frame at a time, each one drawn and read back: what a frame costs
    // when nothing waits for the screen.
    const pixel = new Uint8Array(4);
    const count = Number(query.get("bench")) || 360;
    let worst = 0;
    const t0 = performance.now();
    for (let i = 0; i < count; i++) {
      const a = performance.now();
      progress = i / (count - 1);
      update(1 / 60, i / 60);
      draw();
      gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel);
      worst = Math.max(worst, performance.now() - a);
    }
    const mean = (performance.now() - t0) / count;
    window.__bench = { mean, worst };
    benchLine =
      `\nbench: ${mean.toFixed(2)} ms a frame, drawn and read back ` +
      `(${Math.round(1000 / mean)} a second), worst ${worst.toFixed(1)} ms`;
    progress = scrollGoal();
  }

  /*
   * The quality follows the frame. Frames that come late for a couple of seconds on end
   * mean the card cannot keep up: the page takes a step down (the place soft, then fewer
   * pixels: 2 → 1.5 → 1.25 → 1, then the place coarser) and the motion stays smooth. After
   * a stretch of frames on time it tries a step back up; if that step does not hold, the
   * next try waits twice as long.
   *
   * "Late" is measured against what the screen itself gives (`floor`: 16.7 ms on an
   * ordinary screen). A browser may give frames more slowly whatever the page does — a
   * 30 Hz screen, a saving mode. So every step down is judged: if two in a row bought
   * nothing, it is not the pixels; the page goes back to where it was and takes that pace
   * for the floor.
   */
  let pace = 16.7;
  let floor = 16.7;
  let late = 0;
  let onTime = 0;
  let patience = 6;
  let triedUp = false;
  let judgeIn = 0;
  let paceBefore = 0;
  let noGain = 0;
  let home = level;
  function setLevel(next) {
    level = next;
    soft = LEVELS[level].place > 0;
    if (density !== LEVELS[level].density) {
      density = LEVELS[level].density;
      renderer.setPixelRatio(density);
      renderer.setSize(view.w, view.h, false);
    }
    sizeBehind();
    placeBy();
    late = 0;
    onTime = 0;
  }
  function follow(dtMs) {
    if (DENSITY_FIXED || dtMs > 250) return;
    const dt = dtMs / 1000;
    pace += (dtMs - pace) * 0.08;
    // The floor comes down again when frames plainly come sooner than it says; never under
    // the pace of sixty frames a second.
    if (pace < floor * 0.9) floor = Math.max(16.7, pace);
    if (judgeIn > 0) {
      judgeIn -= dt;
      if (judgeIn > 0) return;
      noGain = pace > paceBefore * 0.96 ? noGain + 1 : 0;
      if (noGain >= 2) {
        floor = pace;
        noGain = 0;
        setLevel(home);
        return;
      }
    }
    const limit = floor * 1.08 + 0.3;
    if (pace > limit) {
      late += dt;
      onTime = 0;
      // The later the frames, the sooner the step and the longer: two at once when badly late.
      const wait = triedUp ? 0.8 : pace > limit * 1.5 ? 0.7 : pace > limit * 1.2 ? 1.2 : 2;
      if (late > wait && level > 0) {
        // A step up that did not hold: be slower to try it again.
        if (triedUp) patience = Math.min(120, patience * 2);
        paceBefore = pace;
        setLevel(Math.max(0, level - (pace > limit * 1.5 && !triedUp ? 2 : 1)));
        triedUp = false;
        judgeIn = 1.5;
      }
    } else {
      late = Math.max(0, late - dt);
      onTime += dt;
      if (onTime > 4) {
        triedUp = false;
        noGain = 0;
        home = level;
      }
      if (onTime > patience && level < LEVELS.length - 1) {
        setLevel(level + 1);
        home = level;
        triedUp = true;
      }
    }
  }

  let last = performance.now();
  const started = last;
  function frame(now) {
    requestAnimationFrame(frame);
    const dtMs = Math.max(0, now - last);
    last = now;
    if (document.hidden) return;
    const dt = Math.min(0.05, dtMs / 1000);

    if (AUTO) {
      // There and back in 48 seconds.
      const range = sceneEl.offsetHeight - stage.clientHeight;
      const t = ((now - started) / 48000) % 1;
      scrollTo(0, sceneEl.offsetTop + (t < 0.5 ? t * 2 : 2 - t * 2) * range);
    }

    const goal = scrollGoal();
    progress += (goal - progress) * (1 - Math.exp(-dt * FOLLOW));
    if (Math.abs(goal - progress) < 0.00005) progress = goal;

    // Damping free drag inertia
    dragVelocity *= 0.92;
    freeDragRotation += dragVelocity;

    const t0 = performance.now();
    update(dt, (now - started) / 1000);
    draw();
    sound.check(progress * T_END);
    if (hud) report(now, dtMs, performance.now() - t0);
    follow(dtMs);
  }

  /* ——— 1. Interactive 360° Drag Listeners ——— */
  stage.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, input, [data-ui], .order-drawer, .bar")) return;
    isDragging = true;
    dragStartX = e.clientX;
    dragVelocity = 0;
  });

  window.addEventListener("pointermove", (e) => {
    if (!isDragging) return;
    const delta = e.clientX - dragStartX;
    dragStartX = e.clientX;
    dragVelocity = delta * 0.008;
    freeDragRotation += dragVelocity;
  });

  window.addEventListener("pointerup", () => {
    isDragging = false;
  });

  /* ——— Quick Order Glass Drawer Logic ——— */
  const drawer = document.getElementById("orderDrawer");
  const backdrop = document.getElementById("drawerBackdrop");
  const openBtn = document.getElementById("openDrawerBtn");
  const closeBtn = document.getElementById("drawerClose");
  const boxCards = document.querySelectorAll(".box-card");
  const slotsUsedEl = document.getElementById("slotsUsed");
  const slotsMaxEl = document.getElementById("slotsMax");
  const totalPriceEl = document.getElementById("totalPrice");

  let currentBoxSize = 6;
  let flavorCounts = { black: 2, oat: 2, vanilla: 2 };

  function openOrderDrawer() {
    if (drawer && backdrop) {
      drawer.classList.add("is-open");
      backdrop.classList.add("is-open");
      drawer.setAttribute("aria-hidden", "false");
    }
  }

  function closeOrderDrawer() {
    if (drawer && backdrop) {
      drawer.classList.remove("is-open");
      backdrop.classList.remove("is-open");
      drawer.setAttribute("aria-hidden", "true");
    }
  }

  if (openBtn) openBtn.addEventListener("click", (e) => { e.preventDefault(); openOrderDrawer(); });
  if (closeBtn) closeBtn.addEventListener("click", closeOrderDrawer);
  if (backdrop) backdrop.addEventListener("click", closeOrderDrawer);

  boxCards.forEach((card) => {
    card.addEventListener("click", () => {
      boxCards.forEach((c) => c.classList.remove("active"));
      card.classList.add("active");
      currentBoxSize = Number(card.dataset.box);
      if (slotsMaxEl) slotsMaxEl.textContent = String(currentBoxSize);
      if (totalPriceEl) totalPriceEl.textContent = currentBoxSize === 6 ? "185 ر.س" : "340 ر.س";
      const ratio = currentBoxSize === 12 ? 4 : 2;
      flavorCounts = { black: ratio, oat: ratio, vanilla: ratio };
      const elB = document.getElementById("cnt-black");
      const elO = document.getElementById("cnt-oat");
      const elV = document.getElementById("cnt-vanilla");
      if (elB) elB.textContent = String(ratio);
      if (elO) elO.textContent = String(ratio);
      if (elV) elV.textContent = String(ratio);
      if (slotsUsedEl) slotsUsedEl.textContent = String(currentBoxSize);
    });
  });

  document.querySelectorAll(".cnt-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const flavor = btn.dataset.flavor;
      const action = btn.dataset.action;
      const totalUsed = flavorCounts.black + flavorCounts.oat + flavorCounts.vanilla;

      if (action === "inc" && totalUsed < currentBoxSize) {
        flavorCounts[flavor]++;
      } else if (action === "dec" && flavorCounts[flavor] > 0) {
        flavorCounts[flavor]--;
      }
      const valEl = document.getElementById(`cnt-${flavor}`);
      if (valEl) valEl.textContent = String(flavorCounts[flavor]);
      const newTotal = flavorCounts.black + flavorCounts.oat + flavorCounts.vanilla;
      if (slotsUsedEl) slotsUsedEl.textContent = String(newTotal);
    });
  });

  // Apple Pay / Mada Pay checkout simulation
  const applePayBtn = document.getElementById("applePayBtn");
  const madaPayBtn = document.getElementById("madaPayBtn");
  [applePayBtn, madaPayBtn].forEach((btn) => {
    if (btn) {
      btn.addEventListener("click", () => {
        const origText = btn.innerHTML;
        btn.textContent = "جاري تأكيد الدفع السريع...";
        setTimeout(() => {
          alert(`تم تأكيد طلبك بنجاح! 🎉\n\nصندوق تجربة مُعتَّق (${currentBoxSize} زجاجات)\n• سوداء معتقة: ${flavorCounts.black}\n• لاتيه التمر: ${flavorCounts.oat}\n• كريمة الهيل: ${flavorCounts.vanilla}\n\nالإجمالي: ${totalPriceEl ? totalPriceEl.textContent : "185 ر.س"}\nشكراً لاختيارك قهوة «مُعتَّق».`);
          closeOrderDrawer();
          btn.innerHTML = origText;
        }, 900);
      });
    }
  });

  // AR Quick Look Trigger
  const arBtn = document.getElementById("arLaunchBtn");
  if (arBtn) {
    arBtn.addEventListener("click", () => {
      alert("✨ ميزة الواقع المعزز (AR):\nقم بتوجيه كاميرا هاتفك لتثبيت زجاجة «مُعتَّق» ثلاثية الأبعاد على طاولتك الحقيقية بنسبة أبعاد 1:1.");
    });
  }

  requestAnimationFrame(frame);
})();
