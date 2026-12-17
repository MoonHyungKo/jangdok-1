// JANGDOK-1 · shared configuration
// jar.name은 i18n 키(soy·doenjang·gochujang·makjang) — 표기는 js/i18n.js가 담당한다.
export const CFG = {
  floor: { w: 20, d: 14 },
  terrace: { w: 12.4, d: 2.6, h: 0.16, z: -2.95 },
  jars: [
    { id: 0, name: 'soy', x: -4.45, z: -3.05, scale: 1.02, days: 312 },
    { id: 1, name: 'doenjang', x: -2.68, z: -2.82, scale: 1.12, days: 148 },
    { id: 2, name: 'gochujang', x: -0.92, z: -3.12, scale: 0.94, days: 96 },
    { id: 3, name: 'soy', x: 0.92, z: -2.86, scale: 1.06, days: 271 },
    { id: 4, name: 'doenjang', x: 2.68, z: -3.08, scale: 1.14, days: 187 },
    { id: 5, name: 'makjang', x: 4.45, z: -2.84, scale: 0.98, days: 42 },
  ],
  robot: {
    stopDistance: 1.16,      // jar 앞 정지 거리
    shoulder: [0.30, 1.02, 0.02],
    upperLen: 0.78,
    foreLen: 0.66,
    wristLen: 0.30,
    maxSpeed: 0.95,
  },
  time: { start: 8.2, min: 5, max: 22, baseRate: 1.2 }, // real sec → sim minutes
  props: {
    bench: { x: -4.1, z: 2.1, rotY: 0.3, height: 0.45 },   // 평상
    waterJar: { x: -2.35, z: 3.0 },                        // 물동이
  },
  assetBase: 'assets/',
};
