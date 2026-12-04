/**
 * PotSEO Seamless Hero Banner — Pure WebGL2 Multi-Pass GLSL Engine
 * Natively synced with potseo.com global-theme.js (7 light & dark themes).
 * Zero external dependencies; auto-reads --color-primary, --color-bg, --color-accent
 * and html[data-theme-tone] with smooth GPU uniform lerping.
 */
(function (global) {
  'use strict';

  var DEFAULT_ACTS = [
    {
      id: 'bend',
      num: '01',
      navLabel: '询盘倒推',
      caption: '折点 · 从十条蓝链到 AI 唯一答案，先算清缺口与家底再建页',
      transition: 0,
      duration: 6000
    },
    {
      id: 'daybreak',
      num: '02',
      navLabel: 'GEO 健检',
      caption: '认知主权 · 全景体检技术证据与 GEO 语义信号，占领大模型引用位',
      transition: 1,
      duration: 6000
    },
    {
      id: 'moat',
      num: '03',
      navLabel: '流量提权',
      caption: '复利护城河 · 量化 GSC 第 4–20 名快赢老页，释放自然搜索复利',
      transition: 2,
      duration: 6000
    },
    {
      id: 'horizon',
      num: '04',
      navLabel: '双模未来',
      caption: '左右拖拽光幕 · 对比零点击孤岛站点与 SEO × GEO 丰饶增长矩阵',
      transition: 3,
      duration: 8500,
      interactiveSplit: true
    }
  ];

  var VERT_QUAD = `#version 300 es
precision highp float;
const vec2 POS[3] = vec2[3](
  vec2(-1.0, -1.0),
  vec2( 3.0, -1.0),
  vec2(-1.0,  3.0)
);
out vec2 vUv;
void main() {
  vec2 p = POS[gl_VertexID];
  vUv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

  var GLSL_COMMON = `
float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec2 hash22(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973));
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.xx + p3.yz) * p3.zy);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash12(i);
  float b = hash12(i + vec2(1.0, 0.0));
  float c = hash12(i + vec2(0.0, 1.0));
  float d = hash12(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    v += a * vnoise(p);
    p = rot * p * 2.03 + vec2(17.1, 31.7);
    a *= 0.5;
  }
  return v;
}

float ridgeFbm(vec2 p) {
  float v = 0.0;
  float a = 0.55;
  mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
  for (int i = 0; i < 5; i++) {
    float n = 1.0 - abs(vnoise(p) * 2.0 - 1.0);
    v += a * n * n;
    p = rot * p * 2.1 + vec2(9.2, 13.4);
    a *= 0.48;
  }
  return v;
}
`;

  /* SCENE 0: THE BEND (折点：主题基底质感 + 蓝链折断曲线 + 右侧等离子光柱) */
  var FRAG_SCENE_0 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec3 uAccent;
uniform vec3 uBgColor;
uniform float uAmbientLight;
${GLSL_COMMON}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  p += (uMouse - 0.5) * 0.045;

  vec2 surfUv = vec2(p.x / (1.0 + p.y * 0.25), p.y * 1.15);
  float fiber = fbm(surfUv * 16.0) * 0.55 + vnoise(surfUv * 58.0) * 0.45;
  float grain = vnoise(surfUv * 120.0);

  // Dark mode natively tinted by site's real --color-bg
  vec3 baseDark = uBgColor * 0.72 + vec3(0.010, 0.012, 0.018);
  vec3 baseMid  = uBgColor * 1.35 + uAccent * 0.035;
  vec3 col = mix(baseDark, baseMid, fiber);
  col += (grain - 0.5) * 0.014;

  // Keep center calm so centered headline stays razor legible
  float centerCalm = smoothstep(0.18, 0.72, length(p * vec2(0.72, 1.25)));

  float bendCenter = 0.34;
  float dx = p.x - bendCenter;
  float distX = abs(dx);

  float curveY = -0.26 + 0.10 * exp(clamp((dx + 0.14) * 3.6, -4.0, 2.2)) * 0.30;
  curveY += 0.012 * sin(p.x * 6.5 - uTime * 1.2);

  float strata = 0.0;
  for (int i = -4; i <= 4; i++) {
    float fi = float(i);
    float yLine = fi * 0.11 + (1.0 - smoothstep(0.0, 0.45, distX)) * (0.12 * sin(fi + uTime * 0.65));
    float dLine = abs(p.y - yLine);
    float fadeLeft = smoothstep(0.55, -0.55, dx);
    strata += exp(-dLine * 220.0) * 0.11 * fadeLeft;
  }
  col += mix(uAccent, vec3(0.32, 0.58, 0.92), 0.45) * strata * (0.45 + 0.55 * centerCalm);

  float dCurve = abs(p.y - curveY);
  float subsurface = exp(-dCurve * 5.6) * (0.40 + 0.60 * fiber);
  vec3 warmCore = mix(uAccent, vec3(0.96, 0.88, 0.72), 0.25);
  col += warmCore * subsurface * 0.38 * (0.42 + 0.58 * centerCalm);

  float lineGlow = exp(-dCurve * 60.0) * 0.75 + exp(-dCurve * 16.0) * 0.20;
  col += mix(uAccent, vec3(1.0, 0.95, 0.86), 0.38) * lineGlow * (0.55 + 0.45 * centerCalm);

  // Right-side vertical plasma rift
  float riftX = bendCenter + 0.16 + 0.012 * sin(p.y * 5.5 - uTime * 1.8) * smoothstep(-0.4, 0.4, p.y);
  float dRift = abs(p.x - riftX);
  float riftHeight = smoothstep(-0.55, 0.18, p.y);
  float riftCore = exp(-dRift * 110.0) * (0.45 + 0.60 * riftHeight);
  float riftHalo = exp(-dRift * 13.0) * (0.24 + 0.44 * riftHeight);
  float riftAura = exp(-dRift * 3.6) * 0.18 * (0.6 + 0.4 * fbm(vec2(p.x * 5.0, p.y * 4.0 - uTime * 0.6)));

  col += mix(uAccent, vec3(1.0, 0.96, 0.88), 0.55) * riftCore * 0.82;
  col += uAccent * riftHalo * 0.55;
  col += uAccent * riftAura;

  // Delicate rising embers on the right
  vec2 ep = p - vec2(riftX, 0.0);
  for (int i = 0; i < 14; i++) {
    float fi = float(i);
    float speed = 0.11 + fract(fi * 0.37) * 0.16;
    float yPos = fract(fi * 0.29 + uTime * speed) * 1.25 - 0.62;
    float xDrift = (hash12(vec2(fi, 3.1)) - 0.5) * 0.48 + sin(uTime * 1.0 + fi * 2.1) * 0.03;
    float r = length(ep - vec2(xDrift, yPos));
    float spark = exp(-r * (125.0 + 40.0 * fract(fi * 0.71)));
    float twinkle = 0.55 + 0.45 * sin(uTime * 3.2 + fi * 5.3);
    col += mix(uAccent, vec3(1.0, 0.94, 0.82), 0.42) * spark * twinkle * 0.62;
  }

  // Light theme: Airy porcelain & sapphire silk ribbon matching frost_pearl (#f8fafc)
  if (uAmbientLight > 0.001) {
    vec3 porcA = vec3(0.952, 0.968, 0.996);
    vec3 porcB = vec3(0.986, 0.992, 1.000);
    vec3 silkBg = mix(porcA, porcB, smoothstep(-0.7, 0.5, p.x * 0.55 + p.y * 0.85));
    silkBg += (fiber - 0.5) * 0.010;

    silkBg -= mix(vec3(0.12, 0.22, 0.45), uAccent * 0.45, 0.45) * strata * 0.42 * centerCalm;

    float sBand = exp(-abs(p.y - curveY - 0.02) * 4.8) * (0.30 + 0.70 * centerCalm);
    float sLine = exp(-abs(p.y - curveY - 0.02) * 44.0) * (0.35 + 0.65 * centerCalm);
    vec3 silkTint = mix(uAccent, vec3(0.22, 0.62, 0.98), 0.35);
    silkBg = mix(silkBg, mix(vec3(0.86, 0.92, 1.0), silkTint, 0.30), sBand * 0.55);
    silkBg = mix(silkBg, silkTint, sLine * 0.38);

    // Subtle right-edge prism beam
    float rPrismX = 0.56 + 0.015 * sin(p.y * 4.5 - uTime * 1.4);
    float rPrism = exp(-abs(p.x - rPrismX) * 8.5) * 0.24;
    silkBg = mix(silkBg, mix(uAccent, vec3(0.55, 0.78, 1.0), 0.50), rPrism);

    col = mix(col, silkBg, uAmbientLight);
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  /* SCENE 1: GEO DAYBREAK (认知主权：程序化 3D 山脊峡谷 + 体积晨光 + GEO 信号灯火) */
  var FRAG_SCENE_1 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec3 uAccent;
uniform vec3 uBgColor;
uniform float uAmbientLight;
${GLSL_COMMON}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  p += (uMouse - 0.5) * 0.04;

  float dawn = 0.68 + 0.20 * sin(uTime * 0.35);
  vec2 sunPos = vec2(0.42, 0.08 + 0.03 * sin(uTime * 0.25));
  vec2 toSun = p - sunPos;
  float sunDist = length(toSun);

  float yGrad = clamp(p.y + 0.45, 0.0, 1.0);
  vec3 zenithCol = uBgColor * 0.85 + vec3(0.012, 0.018, 0.035);
  vec3 midSkyCol = mix(uBgColor * 1.55 + vec3(0.03), uAccent * 0.32, 0.42);
  vec3 horizonCol = mix(uBgColor * 1.8 + uAccent * 0.42, uAccent * 0.65 + vec3(0.14, 0.10, 0.06), dawn * 0.7);

  vec3 sky = mix(horizonCol, midSkyCol, smoothstep(0.0, 0.44, yGrad));
  sky = mix(sky, zenithCol, smoothstep(0.32, 0.95, yGrad));

  float sunCore = smoothstep(0.056, 0.012, sunDist);
  float sunGlow = exp(-sunDist * 4.8) * 0.48 + exp(-sunDist * 1.9) * 0.18;
  vec3 sunColor = mix(uAccent, vec3(0.98, 0.86, 0.64), 0.45);
  sky += sunColor * sunGlow * (0.75 + 0.25 * dawn);
  sky += vec3(1.02, 0.94, 0.80) * sunCore * 0.76;

  float rayAngle = atan(toSun.y, toSun.x);
  float rays = pow(0.5 + 0.5 * sin(rayAngle * 14.0 + uTime * 0.32) * sin(rayAngle * 7.0 - uTime * 0.20), 2.2);
  rays *= exp(-sunDist * 2.6) * smoothstep(-0.35, 0.25, p.y);
  sky += sunColor * rays * 0.18;

  vec2 cloudUv = vec2(p.x * 1.8 - uTime * 0.02, p.y * 4.2);
  float cNoise = fbm(cloudUv + vec2(0.0, fbm(cloudUv * 1.4) * 0.45));
  float cloudMask = smoothstep(0.50, 0.82, cNoise) * smoothstep(-0.08, 0.38, p.y) * smoothstep(0.65, 0.18, p.y);
  sky = mix(sky, mix(midSkyCol * 1.15, sunColor * 0.68, exp(-sunDist * 2.2)), cloudMask * 0.40);

  vec3 col = sky;

  // 4 layered procedural mountain ridges sitting comfortably in the lower half
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float depth = fi / 3.0;
    float scale = 1.65 + fi * 0.85;
    float drift = uTime * (0.010 + fi * 0.007);
    float baseH = -0.10 - fi * 0.09;
    float h = baseH + (ridgeFbm(vec2(p.x * scale + fi * 5.7 + drift, fi * 2.3)) - 0.35) * (0.24 - fi * 0.025);

    float valley = smoothstep(0.0, 0.58, abs(p.x - sunPos.x * 0.85));
    h -= (1.0 - valley) * (0.12 - fi * 0.02);

    float mMask = smoothstep(h + 0.004, h - 0.004, p.y);
    if (mMask > 0.001) {
      vec3 nearCol = uBgColor * 0.78 + vec3(0.008, 0.010, 0.018);
      vec3 farCol = mix(uBgColor * 1.35 + vec3(0.04), horizonCol * 0.48, 0.50);
      vec3 mCol = mix(farCol, nearCol, depth);

      float ridgeEdge = exp(-abs(p.y - h) * (92.0 - fi * 12.0));
      float sunProx = exp(-abs(p.x - sunPos.x) * 1.9);
      mCol += sunColor * ridgeEdge * (0.40 + 0.80 * sunProx) * (1.1 - depth * 0.4);

      float mist = exp(-max(h - p.y, 0.0) * 14.0) * (1.0 - depth * 0.55);
      mCol = mix(mCol, horizonCol * 0.60, mist * 0.34);

      col = mix(col, mCol, mMask);
    }
  }

  for (int j = 0; j < 10; j++) {
    float fj = float(j);
    float lx = (hash12(vec2(fj, 7.1)) - 0.5) * 1.55;
    float ly = -0.36 + hash12(vec2(fj, 11.3)) * 0.22 + sin(uTime * 0.9 + fj) * 0.014;
    float dL = length(p - vec2(lx, ly));
    float pulse = 0.55 + 0.45 * sin(uTime * 2.3 + fj * 3.7);
    col += mix(uAccent, vec3(1.0, 0.92, 0.72), 0.42) * exp(-dL * 65.0) * pulse * 0.82;
  }

  if (uAmbientLight > 0.001) {
    vec3 lSkyTop = vec3(0.955, 0.972, 0.998);
    vec3 lSkyBot = mix(vec3(0.905, 0.942, 0.995), mix(vec3(0.96, 0.97, 1.0), uAccent, 0.14), 0.55);
    vec3 lCol = mix(lSkyBot, lSkyTop, smoothstep(-0.35, 0.45, p.y));
    float lSunGlow = exp(-length(p - vec2(0.45, 0.18)) * 2.5);
    lCol = mix(lCol, vec3(1.0, 0.985, 0.955), lSunGlow * 0.40);

    for (int k = 0; k < 3; k++) {
      float fk = float(k);
      float mh = -0.18 - fk * 0.085 + (ridgeFbm(vec2(p.x * (1.7 + fk * 0.8) + fk * 4.1 + uTime * 0.012, fk * 2.0)) - 0.35) * 0.17;
      float mm = smoothstep(mh + 0.005, mh - 0.005, p.y);
      vec3 peakTone = mix(vec3(0.865, 0.914, 0.990), mix(vec3(0.76, 0.85, 0.97), uAccent, 0.20), fk * 0.42);
      float rim = exp(-abs(p.y - mh) * 90.0);
      peakTone = mix(peakTone, vec3(1.0), rim * 0.65);
      lCol = mix(lCol, peakTone, mm * 0.72);
    }
    col = mix(col, lCol, uAmbientLight);
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  /* SCENE 2: COMPOUNDING MOAT (指数护城河：3D 递归流光隧道 / 晶透同心波纹) */
  var FRAG_SCENE_2 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec3 uAccent;
uniform vec3 uBgColor;
uniform float uAmbientLight;
${GLSL_COMMON}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  vec2 center = vec2(0.36, 0.0) - (uMouse - 0.5) * 0.10;
  vec2 q = p - center;
  float r = length(q);
  float ang = atan(q.y, q.x);

  float z = 0.55 / max(r, 0.038);
  float t = uTime * 1.05;
  float twist = ang + z * 0.40 - t * 0.20;

  float ringWave = sin(z * 6.2 - t * 3.8);
  float ribs = sin(twist * 12.0);
  float fineFlute = sin(twist * 36.0 + z * 2.0);

  float spec = pow(max(0.0, 0.5 + 0.5 * ringWave * ribs), 4.0);
  float bevel = smoothstep(0.72, 0.98, abs(ringWave));
  float panelNoise = fbm(vec2(twist * 2.4, z * 0.85 - t * 0.45));

  vec3 deepMetal = uBgColor * 0.78 + vec3(0.010, 0.012, 0.018);
  vec3 hiAccent = mix(uAccent, vec3(0.95, 0.86, 0.68), 0.22);

  vec3 col = deepMetal * (0.65 + 0.55 * panelNoise);
  col += hiAccent * spec * (0.30 + 0.25 * panelNoise);
  col += hiAccent * bevel * 0.22 * (0.5 + 0.5 * fineFlute);

  float veinAngle = fract(twist / 6.2831853 * 6.0);
  float veinMask = exp(-abs(veinAngle - 0.5) * 34.0);
  float veinPulse = smoothstep(0.25, 0.95, sin(z * 2.2 - t * 4.8 + floor(twist * 2.0)));
  col += mix(uAccent, vec3(1.0, 0.94, 0.82), 0.32) * veinMask * veinPulse * 0.56;

  float streakBand = floor(ang * 18.0 / 3.14159);
  float streakRnd = hash12(vec2(streakBand, 19.3));
  float streakZ = fract(z * 0.32 - t * (0.56 + streakRnd * 0.75) + streakRnd * 10.0);
  float streakLen = smoothstep(0.0, 0.14, streakZ) * smoothstep(0.45, 0.14, streakZ);
  float streakAngDist = abs(fract(ang * 18.0 / 3.14159) - 0.5);
  float streak = exp(-streakAngDist * 30.0) * streakLen * smoothstep(0.06, 0.32, r);
  col += uAccent * streak * 0.55;

  float core = exp(-r * 10.5);
  float coreHalo = exp(-r * 3.8);
  col = mix(col, deepMetal * 0.45, smoothstep(1.2, 0.12, r) * 0.26);
  col += hiAccent * coreHalo * 0.48;
  col += vec3(1.0, 0.94, 0.82) * core * 0.68;

  // Keep centered copy area softly dimmed for crisp contrast
  float centerCalm = smoothstep(0.16, 0.68, length(p * vec2(0.75, 1.25)));
  col *= mix(0.68, 1.0, centerCalm);

  if (uAmbientLight > 0.001) {
    vec2 cq = p - vec2(0.0, -0.02) + (uMouse - 0.5) * 0.04;
    float cr = length(cq);
    float outerFade = smoothstep(0.18, 0.60, cr);
    float ripples = 0.5 + 0.5 * sin(cr * 22.0 - uTime * 2.0 + sin(atan(cq.y, cq.x) * 6.0) * 0.35);
    vec3 lBase = mix(vec3(0.955, 0.972, 0.998), vec3(0.988, 0.993, 1.0), smoothstep(0.85, 0.0, cr));
    vec3 causticTint = mix(uAccent, vec3(0.28, 0.66, 0.98), 0.40);
    lBase = mix(lBase, mix(vec3(0.88, 0.93, 1.0), causticTint, 0.28), pow(ripples, 3.0) * outerFade * 0.52);
    col = mix(col, lBase, uAmbientLight);
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  /* SCENE 3: TWO FUTURES (双重地平线：可实时左右拖拽对比双世界海湾) */
  var FRAG_SCENE_3 = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform float uTime;
uniform vec2 uResolution;
uniform vec2 uMouse;
uniform vec3 uAccent;
uniform vec3 uBgColor;
uniform float uAmbientLight;
uniform float uSplit;
${GLSL_COMMON}

vec3 renderLeftStorm(vec2 p, float t, vec3 bg) {
  float horizon = -0.04;
  float skyY = clamp((p.y - horizon) * 1.9, 0.0, 1.0);
  vec3 skyCol = mix(bg * 1.45 + vec3(0.06, 0.08, 0.12), bg * 0.72 + vec3(0.015, 0.02, 0.035), smoothstep(0.0, 0.85, skyY));

  vec2 cUv = vec2(p.x * 1.7 + t * 0.02, p.y * 3.8);
  float cl = fbm(cUv + vec2(fbm(cUv * 1.3) * 0.4, 0.0));
  skyCol = mix(skyCol, bg * 1.6 + vec3(0.09, 0.11, 0.16), smoothstep(0.42, 0.78, cl) * smoothstep(0.0, 0.45, skyY) * 0.55);

  float bx = floor((p.x + 1.5) * 16.0);
  float bh = hash12(vec2(bx, 4.7)) * 0.13 * step(0.44, hash12(vec2(bx, 9.2)));
  float bMask = step(horizon, p.y) * step(p.y, horizon + bh) * smoothstep(-0.9, -0.08, p.x);
  vec3 towerCol = vec3(0.03, 0.04, 0.065);
  float led = step(0.86, hash12(floor(vec2(p.x * 95.0, p.y * 120.0)))) * (0.4 + 0.6 * sin(t * 2.0 + bx));
  towerCol += vec3(0.28, 0.45, 0.75) * led * 0.35;
  skyCol = mix(skyCol, towerCol, bMask * 0.88);

  if (p.y >= horizon) return skyCol;

  float d = max(horizon - p.y, 0.002);
  float z = 0.22 / d;
  vec2 waveUv = vec2(p.x * z * 1.4, z * 1.8 - t * 0.72);
  float w1 = fbm(waveUv);
  float w2 = fbm(waveUv * 2.3 + vec2(t * 0.35, -t * 0.4));
  float wave = w1 * 0.65 + w2 * 0.35;

  vec3 seaDeep = bg * 0.70 + vec3(0.015, 0.025, 0.045);
  vec3 seaCrest = bg * 1.25 + vec3(0.06, 0.09, 0.13);
  vec3 sea = mix(seaDeep, seaCrest, smoothstep(0.35, 0.78, wave));
  sea = mix(sea, skyCol * 0.85, exp(-d * 6.5) * 0.62);
  return sea;
}

vec3 renderRightAbundance(vec2 p, float t, vec3 accent, vec3 bg) {
  float horizon = -0.04;
  vec2 sunPos = vec2(0.42, 0.20);
  float sunDist = length(p - sunPos);

  float skyY = clamp((p.y - horizon) * 1.8, 0.0, 1.0);
  vec3 horizGlow = mix(accent * 0.58 + vec3(0.18, 0.15, 0.12), vec3(0.55, 0.42, 0.30), 0.25);
  vec3 zenithCol = mix(bg * 1.2 + vec3(0.03, 0.08, 0.18), accent * 0.22 + vec3(0.04, 0.10, 0.20), 0.45);
  vec3 skyCol = mix(horizGlow, mix(horizGlow, zenithCol, 0.55), smoothstep(0.0, 0.45, skyY));
  skyCol = mix(skyCol, zenithCol, smoothstep(0.38, 1.0, skyY));

  float sunCore = smoothstep(0.055, 0.012, sunDist);
  float sunHalo = exp(-sunDist * 4.4) * 0.44 + exp(-sunDist * 1.8) * 0.16;
  vec3 sunCol = mix(accent, vec3(0.98, 0.88, 0.68), 0.48);
  skyCol += sunCol * sunHalo;
  skyCol += vec3(1.02, 0.95, 0.82) * sunCore * 0.78;

  if (p.y >= horizon) return skyCol;

  float d = max(horizon - p.y, 0.002);
  float z = 0.22 / d;
  vec2 waveUv = vec2(p.x * z * 1.35, z * 1.75 - t * 0.82);
  float w1 = fbm(waveUv);
  float w2 = vnoise(waveUv * 3.8 + vec2(-t * 0.5, t * 0.6));
  float wave = w1 * 0.6 + w2 * 0.4;

  vec3 seaDeep = mix(bg * 0.85 + vec3(0.02, 0.08, 0.15), accent * 0.22, 0.35);
  vec3 seaBright = mix(seaDeep * 1.6, accent * 0.52 + vec3(0.06, 0.16, 0.22), 0.55);
  vec3 sea = mix(seaDeep, seaBright, smoothstep(0.32, 0.78, wave));
  sea = mix(sea, horizGlow * 0.62, exp(-d * 5.2) * 0.58);

  float sunTrack = exp(-abs(p.x - sunPos.x) * (3.5 + d * 11.0));
  float sparkle = pow(max(0.0, sin(wave * 18.0 + t * 2.4) * 0.5 + 0.5), 8.0);
  sea += sunCol * sunTrack * (0.24 + 0.88 * sparkle + 0.55 * pow(w2, 5.5));
  return sea;
}

void main() {
  vec2 uv = vUv;
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
  p.y += (uMouse.y - 0.5) * 0.03;

  float splitX = (uSplit - 0.5) * aspect;
  float edge = smoothstep(splitX - 0.004, splitX + 0.004, p.x);

  vec3 leftCol = renderLeftStorm(p, uTime, uBgColor);
  vec3 rightCol = renderRightAbundance(p, uTime, uAccent, uBgColor);
  vec3 col = mix(leftCol, rightCol, edge);

  float dSplit = abs(p.x - splitX);
  col += vec3(0.96, 0.94, 0.90) * exp(-dSplit * 250.0) * 0.80;
  col += uAccent * exp(-dSplit * 20.0) * 0.34;

  if (uAmbientLight > 0.001) {
    float hz = -0.14;
    float dSea = max(hz - p.y, 0.003);
    float wz = 0.16 / dSea;
    float wv = fbm(vec2(p.x * wz * 1.2, wz * 1.5 - uTime * 0.75));

    vec3 lLeftSky = mix(vec3(0.895, 0.915, 0.945), vec3(0.945, 0.955, 0.972), smoothstep(hz, 0.45, p.y));
    vec3 lLeftSea = mix(vec3(0.825, 0.855, 0.900), vec3(0.885, 0.905, 0.935), smoothstep(0.3, 0.8, wv));
    vec3 lLeft = p.y >= hz ? lLeftSky : lLeftSea;

    vec3 lRightSky = mix(vec3(0.915, 0.958, 1.0), vec3(0.980, 0.992, 1.0), smoothstep(hz, 0.45, p.y));
    vec3 lRightSea = mix(vec3(0.765, 0.895, 0.988), mix(vec3(0.88, 0.95, 1.0), uAccent, 0.24), smoothstep(0.3, 0.8, wv));
    float lSparkle = pow(max(0.0, sin(wv * 16.0 + uTime * 2.4) * 0.5 + 0.5), 7.0) * exp(-abs(p.x - 0.32) * 3.0);
    lRightSea = mix(lRightSea, vec3(1.0, 0.99, 0.95), lSparkle * 0.65);
    vec3 lRight = p.y >= hz ? lRightSky : lRightSea;

    vec3 lSplitCol = mix(lLeft, lRight, edge);
    lSplitCol = mix(lSplitCol, uAccent, exp(-dSplit * 180.0) * 0.62);
    lSplitCol = mix(lSplitCol, vec3(1.0), exp(-dSplit * 360.0) * 0.82);
    col = mix(col, lSplitCol, uAmbientLight);
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  /* TRANSITION SHADER (4 Cinema Shader Transitions) */
  var FRAG_TRANSITION = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uTexA;
uniform sampler2D uTexB;
uniform float uProgress;
uniform int uType;
uniform vec2 uResolution;
uniform vec3 uAccent;
${GLSL_COMMON}

void main() {
  vec2 uv = vUv;
  float t = clamp(uProgress, 0.0, 1.0);
  float aspect = uResolution.x / max(uResolution.y, 1.0);
  vec2 p = (uv - 0.5) * vec2(aspect, 1.0);

  if (t <= 0.001) { fragColor = texture(uTexA, uv); return; }
  if (t >= 0.999) { fragColor = texture(uTexB, uv); return; }

  vec3 col = vec3(0.0);
  if (uType == 0) {
    vec2 cellScale = vec2(7.0 * aspect, 7.0);
    vec2 g = uv * cellScale;
    vec2 ip = floor(g);
    vec2 fp = fract(g);
    float minDist = 10.0;
    vec2 bestCell = vec2(0.0);
    for (int y = -1; y <= 1; y++) {
      for (int x = -1; x <= 1; x++) {
        vec2 neighbor = vec2(float(x), float(y));
        vec2 pt = hash22(ip + neighbor);
        float d = length(neighbor + pt - fp);
        if (d < minDist) { minDist = d; bestCell = ip + neighbor; }
      }
    }
    float cellRnd = hash12(bestCell);
    float shardT = clamp((t * 1.45 - cellRnd * 0.45), 0.0, 1.0);
    float ease = shardT * shardT * (3.0 - 2.0 * shardT);
    vec2 dir = normalize(hash22(bestCell + 13.7) - 0.5 + vec2(0.001));
    vec3 colA = texture(uTexA, clamp(uv + dir * ease * 0.12, 0.001, 0.999)).rgb;
    vec3 colB = texture(uTexB, uv).rgb;
    float flash = sin(shardT * 3.14159) * 0.38;
    col = mix(colA, colB, ease) + mix(uAccent, vec3(1.0), 0.5) * flash * 0.45;
  } else if (uType == 1) {
    float waveFront = t * 1.5 - 0.25;
    float d = (uv.x + 0.16 * sin(uv.y * 6.0 + t * 5.0)) - waveFront;
    float band = exp(-d * d * 42.0);
    vec2 disp = vec2(cos(uv.y * 12.0), sin(uv.x * 12.0)) * band * 0.036;
    vec3 colA = vec3(
      texture(uTexA, clamp(uv + disp * 1.15, 0.001, 0.999)).r,
      texture(uTexA, clamp(uv + disp, 0.001, 0.999)).g,
      texture(uTexA, clamp(uv + disp * 0.85, 0.001, 0.999)).b
    );
    vec3 colB = vec3(
      texture(uTexB, clamp(uv - disp * 0.85, 0.001, 0.999)).r,
      texture(uTexB, clamp(uv - disp, 0.001, 0.999)).g,
      texture(uTexB, clamp(uv - disp * 1.15, 0.001, 0.999)).b
    );
    col = mix(colA, colB, smoothstep(0.14, -0.14, d)) + mix(uAccent, vec3(1.0), 0.45) * band * 0.48;
  } else if (uType == 2) {
    float r = length(p);
    float rad = t * 1.45;
    float mask = smoothstep(rad + 0.08, rad - 0.08, r);
    float ring = exp(-abs(r - rad) * 28.0) * sin(t * 3.14159);
    col = mix(texture(uTexA, uv).rgb, texture(uTexB, uv).rgb, mask) + mix(uAccent, vec3(1.0, 0.94, 0.82), 0.5) * ring * 1.05;
  } else {
    float sweep = t * 1.3 - 0.15;
    float d = uv.x - sweep;
    float mask = smoothstep(0.12, -0.12, d);
    float edgeGlow = exp(-abs(d) * 26.0) * sin(t * 3.14159);
    col = mix(texture(uTexA, uv).rgb, texture(uTexB, uv).rgb, mask) + mix(uAccent, vec3(1.0, 0.96, 0.88), 0.55) * edgeGlow * 0.95;
  }

  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}`;

  var FRAG_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform float uThreshold;
void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float contrib = max(lum - uThreshold, 0.0) / max(lum, 0.0001);
  fragColor = vec4(c * contrib, 1.0);
}`;

  var FRAG_BLUR = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uDir;
void main() {
  vec3 sum = texture(uTex, vUv).rgb * 0.227027;
  sum += texture(uTex, vUv + uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv - uDir * 1.384615).rgb * 0.316216;
  sum += texture(uTex, vUv + uDir * 3.230769).rgb * 0.070270;
  sum += texture(uTex, vUv - uDir * 3.230769).rgb * 0.070270;
  fragColor = vec4(sum, 1.0);
}`;

  var FRAG_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv;
out vec4 fragColor;

uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform float uTime;
uniform float uBloomStrength;
uniform float uAmbientLight;

vec3 acesFilmic(vec3 x) {
  float a = 2.51, b = 0.03, c = 2.43, d = 0.59, e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

float grainNoise(vec2 uv, float t) {
  return fract(sin(dot(uv + fract(t * 0.17), vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 uv = vUv;
  vec2 centered = uv - 0.5;
  float distSq = dot(centered, centered);

  vec2 ca = centered * distSq * (0.008 * (1.0 - uAmbientLight * 0.8));
  vec3 sceneCol = vec3(
    texture(uScene, clamp(uv + ca, 0.001, 0.999)).r,
    texture(uScene, uv).g,
    texture(uScene, clamp(uv - ca, 0.001, 0.999)).b
  );
  vec3 bloomCol = texture(uBloom, uv).rgb;
  float g = (grainNoise(uv * 512.0, uTime) - 0.5) * 0.015;

  // Dark theme filmic composite
  vec3 darkMapped = acesFilmic((sceneCol + bloomCol * uBloomStrength) * 0.94);
  darkMapped *= clamp(1.0 - distSq * 0.42, 0.62, 1.0);
  darkMapped = pow(clamp(darkMapped + g, 0.0, 1.0), vec3(1.0 / 1.22));

  // Light theme porcelain-silk composite (pure bright whites, zero grey cast)
  vec3 lightMapped = clamp(sceneCol + bloomCol * 0.06 + g * 0.25, 0.0, 1.0);

  fragColor = vec4(mix(darkMapped, lightMapped, uAmbientLight), 1.0);
}`;

  function parseColorToRGB01(str, fallback) {
    if (!str || typeof str !== 'string') return fallback;
    var s = str.trim();
    if (s.charAt(0) === '#') {
      var hex = s.slice(1);
      if (hex.length === 3) hex = hex[0] + hex[0] + hex[1] + hex[1] + hex[2] + hex[2];
      if (hex.length >= 6) {
        var r = parseInt(hex.slice(0, 2), 16) / 255;
        var g = parseInt(hex.slice(2, 4), 16) / 255;
        var b = parseInt(hex.slice(4, 6), 16) / 255;
        if (!isNaN(r) && !isNaN(g) && !isNaN(b)) return [r, g, b];
      }
    }
    var m = s.match(/rgba?\(\s*([\d.]+)[,\s]+([\d.]+)[,\s]+([\d.]+)/i);
    if (m) {
      return [
        Math.min(255, Math.max(0, parseFloat(m[1]))) / 255,
        Math.min(255, Math.max(0, parseFloat(m[2]))) / 255,
        Math.min(255, Math.max(0, parseFloat(m[3]))) / 255
      ];
    }
    return fallback;
  }

  function readSiteTheme() {
    var docEl = document.documentElement;
    var rootStyle = global.getComputedStyle(docEl);
    var primaryRaw = rootStyle.getPropertyValue('--color-primary') || '#2563eb';
    var bgRaw = rootStyle.getPropertyValue('--color-bg') || '#061922';
    var toneAttr = docEl.getAttribute('data-theme-tone');
    var accent = parseColorToRGB01(primaryRaw, [0.15, 0.39, 0.92]);
    var bg = parseColorToRGB01(bgRaw, [0.02, 0.10, 0.13]);
    var bgLum = bg[0] * 0.2126 + bg[1] * 0.7152 + bg[2] * 0.0722;
    var isLight = toneAttr ? toneAttr === 'light' : bgLum > 0.55;
    return {
      accent: accent,
      bg: bg,
      isLight: isLight
    };
  }

  function PotseoCinemaHero(container, options) {
    this.el = typeof container === 'string' ? document.querySelector(container) : container;
    if (!this.el) return;

    this.opts = Object.assign({
      autoPlay: true,
      startAct: 0,
      embedMode: 'ambient',
      acts: null,
      onActChange: null,
      onProgress: null
    }, options || {});

    this.acts = this.opts.acts || DEFAULT_ACTS;
    this.actIndex = this.opts.startAct % this.acts.length;
    this.prevActIndex = this.actIndex;
    this.transitioning = false;
    this.transitionStart = 0;
    this.transitionDuration = 1200;
    this.transitionType = 0;

    this.actStartTime = performance.now();
    this.paused = false;
    this.visible = true;
    this.rafId = 0;
    this.startTime = performance.now();

    this.mouse = [0.5, 0.5];
    this.targetMouse = [0.5, 0.5];
    this.splitPos = 0.50;
    this.targetSplitPos = 0.50;
    this.draggingSplit = false;

    var initTheme = readSiteTheme();
    this.accent = initTheme.accent.slice();
    this.targetAccent = initTheme.accent.slice();
    this.bgColor = initTheme.bg.slice();
    this.targetBgColor = initTheme.bg.slice();
    this.ambientLight = initTheme.isLight ? 1.0 : 0.0;
    this.targetAmbientLight = this.ambientLight;

    this._buildDOM();
    this._initWebGL();
    this._bindEvents();
    this._observeTheme();
    this._renderActUI(this.actIndex);
    this._startLoop();
  }

  PotseoCinemaHero.prototype._buildDOM = function () {
    this.el.classList.add('ps-cinema-hero', 'is-mode-ambient');
    this.el.innerHTML =
      '<canvas class="ps-stage" aria-hidden="true"></canvas>' +
      '<div class="ps-fallback-bg" aria-hidden="true"></div>' +
      '<div class="ps-scrim" aria-hidden="true"></div>' +
      '<div class="ps-split-overlay" aria-hidden="true">' +
        '<div class="ps-split-badge ps-split-left"><span>传统 SEO</span><small>零点击时代 · 流量流失</small></div>' +
        '<div class="ps-split-badge ps-split-right"><span>SEO Matrix · SEO × GEO</span><small>AI 唯一引用 · 指数增长</small></div>' +
        '<button type="button" class="ps-split-handle" aria-label="左右拖拽对比两种搜索未来">' +
          '<span class="ps-split-knob">⇄</span>' +
          '<span class="ps-split-hint">拖拽光幕对比</span>' +
        '</button>' +
      '</div>';

    this.canvas = this.el.querySelector('.ps-stage');
    this.splitOverlay = this.el.querySelector('.ps-split-overlay');
    this.splitHandle = this.el.querySelector('.ps-split-handle');
  };

  PotseoCinemaHero.prototype._compileShader = function (gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.error('[PotseoCinemaHero] Shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh);
      return null;
    }
    return sh;
  };

  PotseoCinemaHero.prototype._createProgram = function (gl, vertSrc, fragSrc) {
    var vs = this._compileShader(gl, gl.VERTEX_SHADER, vertSrc);
    var fs = this._compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;
    var prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      gl.deleteProgram(prog);
      return null;
    }
    return prog;
  };

  PotseoCinemaHero.prototype._createFBO = function (gl, w, h, useFloat) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D, 0,
      useFloat ? gl.RGBA16F : gl.RGBA8,
      w, h, 0, gl.RGBA,
      useFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    var fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      gl.deleteTexture(tex);
      gl.deleteFramebuffer(fbo);
      return null;
    }
    return { fbo: fbo, tex: tex, w: w, h: h };
  };

  PotseoCinemaHero.prototype._initWebGL = function () {
    var gl = this.canvas.getContext('webgl2', {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: 'high-performance'
    });
    if (!gl) {
      this.el.classList.add('is-fallback');
      this.gl = null;
      return;
    }

    this.gl = gl;
    this.useFloatFBO = !!(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'));
    this.vao = gl.createVertexArray();
    gl.bindVertexArray(this.vao);

    var sources = [FRAG_SCENE_0, FRAG_SCENE_1, FRAG_SCENE_2, FRAG_SCENE_3];
    this.sceneProgs = [];
    for (var i = 0; i < sources.length; i++) {
      var p = this._createProgram(gl, VERT_QUAD, sources[i]);
      if (!p) { this.el.classList.add('is-fallback'); this.gl = null; return; }
      this.sceneProgs.push({
        prog: p,
        uTime: gl.getUniformLocation(p, 'uTime'),
        uResolution: gl.getUniformLocation(p, 'uResolution'),
        uMouse: gl.getUniformLocation(p, 'uMouse'),
        uAccent: gl.getUniformLocation(p, 'uAccent'),
        uBgColor: gl.getUniformLocation(p, 'uBgColor'),
        uAmbientLight: gl.getUniformLocation(p, 'uAmbientLight'),
        uSplit: gl.getUniformLocation(p, 'uSplit')
      });
    }

    var pTrans = this._createProgram(gl, VERT_QUAD, FRAG_TRANSITION);
    var pBright = this._createProgram(gl, VERT_QUAD, FRAG_BRIGHT);
    var pBlur = this._createProgram(gl, VERT_QUAD, FRAG_BLUR);
    var pComp = this._createProgram(gl, VERT_QUAD, FRAG_COMPOSITE);
    if (!pTrans || !pBright || !pBlur || !pComp) {
      this.el.classList.add('is-fallback');
      this.gl = null;
      return;
    }

    this.transProg = {
      prog: pTrans,
      uTexA: gl.getUniformLocation(pTrans, 'uTexA'),
      uTexB: gl.getUniformLocation(pTrans, 'uTexB'),
      uProgress: gl.getUniformLocation(pTrans, 'uProgress'),
      uType: gl.getUniformLocation(pTrans, 'uType'),
      uResolution: gl.getUniformLocation(pTrans, 'uResolution'),
      uAccent: gl.getUniformLocation(pTrans, 'uAccent')
    };
    this.brightProg = {
      prog: pBright,
      uTex: gl.getUniformLocation(pBright, 'uTex'),
      uThreshold: gl.getUniformLocation(pBright, 'uThreshold')
    };
    this.blurProg = {
      prog: pBlur,
      uTex: gl.getUniformLocation(pBlur, 'uTex'),
      uDir: gl.getUniformLocation(pBlur, 'uDir')
    };
    this.compProg = {
      prog: pComp,
      uScene: gl.getUniformLocation(pComp, 'uScene'),
      uBloom: gl.getUniformLocation(pComp, 'uBloom'),
      uTime: gl.getUniformLocation(pComp, 'uTime'),
      uBloomStrength: gl.getUniformLocation(pComp, 'uBloomStrength'),
      uAmbientLight: gl.getUniformLocation(pComp, 'uAmbientLight')
    };

    this.fbos = null;
    this._resize();
  };

  PotseoCinemaHero.prototype._destroyFBOs = function () {
    if (!this.gl || !this.fbos) return;
    var gl = this.gl;
    ['sceneA', 'sceneB', 'trans', 'bloomA', 'bloomB'].forEach(function (k) {
      if (this.fbos[k]) {
        gl.deleteTexture(this.fbos[k].tex);
        gl.deleteFramebuffer(this.fbos[k].fbo);
      }
    }, this);
    this.fbos = null;
  };

  PotseoCinemaHero.prototype._resize = function () {
    if (!this.gl) return;
    var gl = this.gl;
    var rect = this.el.getBoundingClientRect();
    var dpr = Math.min(global.devicePixelRatio || 1, 1.75);
    var w = Math.max(2, Math.floor(rect.width * dpr));
    var h = Math.max(2, Math.floor(rect.height * dpr));
    if (this.canvas.width === w && this.canvas.height === h && this.fbos) return;

    this.canvas.width = w;
    this.canvas.height = h;
    this._destroyFBOs();

    var bw = Math.max(2, Math.floor(w * 0.5));
    var bh = Math.max(2, Math.floor(h * 0.5));
    var useFloat = this.useFloatFBO;
    var sceneA = this._createFBO(gl, w, h, useFloat);
    if (!sceneA && useFloat) {
      useFloat = false;
      this.useFloatFBO = false;
      sceneA = this._createFBO(gl, w, h, false);
    }
    if (!sceneA) { this.el.classList.add('is-fallback'); this.gl = null; return; }

    this.fbos = {
      sceneA: sceneA,
      sceneB: this._createFBO(gl, w, h, useFloat),
      trans: this._createFBO(gl, w, h, useFloat),
      bloomA: this._createFBO(gl, bw, bh, useFloat),
      bloomB: this._createFBO(gl, bw, bh, useFloat)
    };
  };

  PotseoCinemaHero.prototype._renderSceneTo = function (index, targetFBO, timeSec) {
    var gl = this.gl;
    var sp = this.sceneProgs[index];
    gl.bindFramebuffer(gl.FRAMEBUFFER, targetFBO.fbo);
    gl.viewport(0, 0, targetFBO.w, targetFBO.h);
    gl.useProgram(sp.prog);
    gl.uniform1f(sp.uTime, timeSec);
    gl.uniform2f(sp.uResolution, targetFBO.w, targetFBO.h);
    gl.uniform2f(sp.uMouse, this.mouse[0], this.mouse[1]);
    gl.uniform3f(sp.uAccent, this.accent[0], this.accent[1], this.accent[2]);
    if (sp.uBgColor) gl.uniform3f(sp.uBgColor, this.bgColor[0], this.bgColor[1], this.bgColor[2]);
    if (sp.uAmbientLight) gl.uniform1f(sp.uAmbientLight, this.ambientLight);
    if (sp.uSplit) gl.uniform1f(sp.uSplit, this.splitPos);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  PotseoCinemaHero.prototype._drawFrame = function (now) {
    if (!this.gl || !this.fbos) return;
    var gl = this.gl;
    var timeSec = (now - this.startTime) * 0.001;

    this.mouse[0] += (this.targetMouse[0] - this.mouse[0]) * 0.07;
    this.mouse[1] += (this.targetMouse[1] - this.mouse[1]) * 0.07;
    if (this.acts[this.actIndex].interactiveSplit && !this.draggingSplit && !this.paused) {
      this.targetSplitPos = 0.50 + 0.08 * Math.sin((now - this.startTime) * 0.0009);
    }
    this.splitPos += (this.targetSplitPos - this.splitPos) * 0.14;
    for (var c = 0; c < 3; c++) {
      this.accent[c] += (this.targetAccent[c] - this.accent[c]) * 0.10;
      this.bgColor[c] += (this.targetBgColor[c] - this.bgColor[c]) * 0.10;
    }
    this.ambientLight += (this.targetAmbientLight - this.ambientLight) * 0.10;

    if (this.acts[this.actIndex].interactiveSplit) {
      this.splitHandle.style.left = (this.splitPos * 100).toFixed(2) + '%';
    }

    gl.bindVertexArray(this.vao);

    var mainTex = this.fbos.sceneA.tex;
    if (this.transitioning) {
      var rawP = (now - this.transitionStart) / this.transitionDuration;
      if (rawP >= 1.0) {
        this.transitioning = false;
        this._renderSceneTo(this.actIndex, this.fbos.sceneA, timeSec);
        mainTex = this.fbos.sceneA.tex;
      } else {
        var easeP = rawP < 0.5 ? 2.0 * rawP * rawP : 1.0 - Math.pow(-2.0 * rawP + 2.0, 2.0) * 0.5;
        this._renderSceneTo(this.prevActIndex, this.fbos.sceneA, timeSec);
        this._renderSceneTo(this.actIndex, this.fbos.sceneB, timeSec);

        var tp = this.transProg;
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.trans.fbo);
        gl.viewport(0, 0, this.fbos.trans.w, this.fbos.trans.h);
        gl.useProgram(tp.prog);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, this.fbos.sceneA.tex);
        gl.uniform1i(tp.uTexA, 0);
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, this.fbos.sceneB.tex);
        gl.uniform1i(tp.uTexB, 1);
        gl.uniform1f(tp.uProgress, easeP);
        gl.uniform1i(tp.uType, this.transitionType);
        gl.uniform2f(tp.uResolution, this.fbos.trans.w, this.fbos.trans.h);
        gl.uniform3f(tp.uAccent, this.accent[0], this.accent[1], this.accent[2]);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        mainTex = this.fbos.trans.tex;
      }
    } else {
      this._renderSceneTo(this.actIndex, this.fbos.sceneA, timeSec);
      mainTex = this.fbos.sceneA.tex;
    }

    // Bright-pass -> 2-pass Gaussian Blur -> Composite
    var bp = this.brightProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.bloomA.fbo);
    gl.viewport(0, 0, this.fbos.bloomA.w, this.fbos.bloomA.h);
    gl.useProgram(bp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mainTex);
    gl.uniform1i(bp.uTex, 0);
    gl.uniform1f(bp.uThreshold, this.useFloatFBO ? 0.84 : 0.74);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    var bl = this.blurProg;
    gl.useProgram(bl.prog);
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.bloomB.fbo);
    gl.viewport(0, 0, this.fbos.bloomB.w, this.fbos.bloomB.h);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.bloomA.tex);
    gl.uniform1i(bl.uTex, 0);
    gl.uniform2f(bl.uDir, 1.35 / this.fbos.bloomA.w, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbos.bloomA.fbo);
    gl.viewport(0, 0, this.fbos.bloomA.w, this.fbos.bloomA.h);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.bloomB.tex);
    gl.uniform1i(bl.uTex, 0);
    gl.uniform2f(bl.uDir, 0.0, 1.35 / this.fbos.bloomB.h);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    var cp = this.compProg;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.useProgram(cp.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, mainTex);
    gl.uniform1i(cp.uScene, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, this.fbos.bloomA.tex);
    gl.uniform1i(cp.uBloom, 1);
    gl.uniform1f(cp.uTime, timeSec);
    gl.uniform1f(cp.uBloomStrength, this.useFloatFBO ? 0.30 : 0.24);
    if (cp.uAmbientLight) gl.uniform1f(cp.uAmbientLight, this.ambientLight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  PotseoCinemaHero.prototype._startLoop = function () {
    var self = this;
    function tick(now) {
      self.rafId = global.requestAnimationFrame(tick);
      if (!self.visible) return;
      var act = self.acts[self.actIndex];
      if (self.opts.autoPlay && !self.paused && !self.draggingSplit) {
        var elapsed = now - self.actStartTime;
        var ratio = Math.min(1, elapsed / act.duration);
        if (typeof self.opts.onProgress === 'function') {
          self.opts.onProgress(self.actIndex, ratio);
        }
        if (elapsed >= act.duration) {
          self.goTo((self.actIndex + 1) % self.acts.length);
        }
      }
      self._drawFrame(now);
    }
    this.rafId = global.requestAnimationFrame(tick);
  };

  PotseoCinemaHero.prototype._renderActUI = function (idx) {
    var act = this.acts[idx];
    this.el.classList.toggle('is-split-act', !!act.interactiveSplit);
    this.splitOverlay.setAttribute('aria-hidden', act.interactiveSplit ? 'false' : 'true');
    if (typeof this.opts.onActChange === 'function') {
      this.opts.onActChange(idx, act);
    }
  };

  PotseoCinemaHero.prototype.goTo = function (nextIndex) {
    var idx = ((nextIndex % this.acts.length) + this.acts.length) % this.acts.length;
    if (idx === this.actIndex) return;
    this.prevActIndex = this.actIndex;
    this.actIndex = idx;
    this.transitionType = this.acts[this.prevActIndex].transition;
    this.transitionStart = performance.now();
    this.transitioning = true;
    this.actStartTime = performance.now();
    this._renderActUI(idx);
  };

  PotseoCinemaHero.prototype.togglePause = function () {
    this.paused = !this.paused;
    if (!this.paused) this.actStartTime = performance.now();
    return this.paused;
  };

  PotseoCinemaHero.prototype._bindEvents = function () {
    var self = this;
    if (typeof ResizeObserver !== 'undefined') {
      this._ro = new ResizeObserver(function () { self._resize(); });
      this._ro.observe(this.el);
    } else {
      global.addEventListener('resize', function () { self._resize(); });
    }

    if (typeof IntersectionObserver !== 'undefined') {
      this._io = new IntersectionObserver(function (entries) {
        self.visible = entries[0] ? entries[0].isIntersecting : true;
        if (self.visible) self.actStartTime = performance.now();
      }, { threshold: 0.05 });
      this._io.observe(this.el);
    }

    function updateSplitFromClientX(clientX) {
      var rect = self.el.getBoundingClientRect();
      var ratio = (clientX - rect.left) / Math.max(rect.width, 1);
      self.targetSplitPos = Math.min(0.86, Math.max(0.14, ratio));
    }

    var hostBand = this.el.closest('.ps-hero-band') || this.el;
    hostBand.addEventListener('pointermove', function (e) {
      var rect = self.el.getBoundingClientRect();
      self.targetMouse[0] = (e.clientX - rect.left) / Math.max(rect.width, 1);
      self.targetMouse[1] = 1.0 - (e.clientY - rect.top) / Math.max(rect.height, 1);
      if (self.draggingSplit && self.acts[self.actIndex].interactiveSplit) {
        updateSplitFromClientX(e.clientX);
      }
    });

    this.splitHandle.addEventListener('pointerdown', function (e) {
      e.preventDefault();
      e.stopPropagation();
      self.draggingSplit = true;
      self.el.classList.add('is-dragging-split');
      if (self.splitHandle.setPointerCapture) self.splitHandle.setPointerCapture(e.pointerId);
      updateSplitFromClientX(e.clientX);
    });

    hostBand.addEventListener('pointerdown', function (e) {
      if (!self.acts[self.actIndex].interactiveSplit) return;
      if (e.target.closest('a, button:not(.ps-split-handle)')) return;
      self.draggingSplit = true;
      self.el.classList.add('is-dragging-split');
      updateSplitFromClientX(e.clientX);
    });

    global.addEventListener('pointerup', function () {
      if (self.draggingSplit) {
        self.draggingSplit = false;
        self.el.classList.remove('is-dragging-split');
        self.actStartTime = performance.now();
      }
    });
  };

  PotseoCinemaHero.prototype._observeTheme = function () {
    var self = this;
    function syncTheme() {
      var t = readSiteTheme();
      self.targetAccent = t.accent;
      self.targetBgColor = t.bg;
      self.targetAmbientLight = t.isLight ? 1.0 : 0.0;
      self.el.classList.toggle('is-light-theme', t.isLight);
    }
    syncTheme();

    global.addEventListener('app_theme_changed', syncTheme);

    if (typeof MutationObserver !== 'undefined') {
      this._mo = new MutationObserver(syncTheme);
      this._mo.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ['data-theme', 'data-theme-tone', 'style']
      });
    }
  };

  PotseoCinemaHero.prototype.destroy = function () {
    if (this.rafId) global.cancelAnimationFrame(this.rafId);
    if (this._ro) this._ro.disconnect();
    if (this._io) this._io.disconnect();
    if (this._mo) this._mo.disconnect();
    this._destroyFBOs();
  };

  global.PotseoCinemaHero = PotseoCinemaHero;
})(window);
