// JANGDOK-1 · bilingual labels (ko / en)
const STR = {
  ko: {
    docTitle: 'JANGDOK-1: The Rooftop Keeper — 옥상 장독대 관리 로봇 시뮬레이션',
    titleSub: '옥상 장독대 관리 로봇 · 실시간 시뮬레이션',
    loaderStatus: '장독대를 준비하는 중…',
    logBuilding: '씬 구성 중…',
    logBootFail: '로드 실패: ',
    h2Jars: '장독',
    h2Servo: '서보 관절',
    h2Metrics: '계측',
    h2Log: '동작 로그',
    h2Controls: '조작',
    mRain: '강수량', mHum: '습도', mLux: '햇빛', mTemp: '기온', mOpen: '뚜껑 열림',
    ctrlTime: '시간',
    wClear: '맑음', wCloud: '흐림', wRain: '비', wSnow: '눈',
    modeAuto: '자동 운전', modeManual: '수동 조작',
    btnStir: '장 젓기',
    camHero: '히어로', camJar: '장독', camArm: '팔', camWide: '전체',
    speedN: '속도 ×{n}', speedPaused: '일시 정지',
    panelHide: '패널 접기', panelShow: '패널 펼치기',
    hint: '장독을 눌러 뚜껑을 여닫거나, 시간을 끌어 하루를 넘겨 보세요.',
    credit: 'Model created with Meshy – CC BY 4.0 License · Three.js r160 · SUNBURST VISUAL',
    langBtn: 'EN',
    jarSoy: '간장', jarDoenjang: '된장', jarGochujang: '고추장', jarMakjang: '막장',
    stClosed: '닫힘', stOpen: '열림', stMoving: '이동', stWorking: '작동',
    assetRobot: '로봇 몸체', assetArm: '팔 링크', assetGripper: '그리퍼',
    assetJar: '장독', assetLid: '뚜껑', assetBench: '평상', assetBasin: '물동이',
    logLoad: '{label} 불러오는 중…',
    logBoot: 'JANGDOK-1 기동 · 자동 운전',
    logAllClosed: '6개 장독 · 뚜껑 전부 닫힘',
    logWeather: '{w}으로 전환',
    logDay: '— {day}일차 — 뚜껑 점검 시작',
    logPrecipClose: '{what} 감지 · {jar} 뚜껑 닫기',
    logSunOpen: '햇빛 {klx}klx · {jar} 뚜껑 열기',
    logSunsetClose: '해 저묾 · {jar} 뚜껑 닫기',
    logStirDue: '{jar} 젓기 주기 도래',
    logLidOpen: '{jar} 뚜껑 열림',
    logLidClosed: '{jar} 뚜껑 닫힘',
    logStirDone: '{jar} 젓기 완료 · {n}회전',
    logTime: '시간 이동 {t}',
    logAutoOn: '자동 운전 시작',
    logManualOn: '수동 조작 전환 · 장독을 눌러 제어',
    logManualStir: '수동 지시 · {jar} 젓기',
    logManualClose: '수동 지시 · {jar} 뚜껑 닫기',
    logManualOpen: '수동 지시 · {jar} 뚜껑 열기',
    logTimePaused: '시간 정지',
    logTimeSpeed: '시간 ×{n}',
    capOpen: '뚜껑을 열어 햇빛을 들인다',
    capClose: '비를 피해 뚜껑을 닫는다',
    capStir: '장을 젓는다 · 발효는 기다림이다',
    rain: '비', snow: '눈',
  },
  en: {
    docTitle: 'JANGDOK-1: The Rooftop Keeper — a rooftop jar-keeper robot simulation',
    titleSub: 'One-armed robot tending a rooftop jangdokdae · live simulation',
    loaderStatus: 'Preparing the rooftop…',
    logBuilding: 'Building the scene…',
    logBootFail: 'Load failed: ',
    h2Jars: 'Jars · 6',
    h2Servo: 'Servo axes',
    h2Metrics: 'Telemetry',
    h2Log: 'Action log',
    h2Controls: 'Controls',
    mRain: 'Rainfall', mHum: 'Humidity', mLux: 'Sunlight', mTemp: 'Air temp', mOpen: 'Lids open',
    ctrlTime: 'Time',
    wClear: 'Clear', wCloud: 'Cloudy', wRain: 'Rain', wSnow: 'Snow',
    modeAuto: 'Auto', modeManual: 'Manual',
    btnStir: 'Stir',
    camHero: 'Hero', camJar: 'Jars', camArm: 'Arm', camWide: 'Wide',
    speedN: 'Speed ×{n}', speedPaused: 'Paused',
    panelHide: 'Hide panel', panelShow: 'Show panel',
    hint: 'Tap a jar to open or close its lid, or drag the time slider through the day.',
    credit: 'Model created with Meshy – CC BY 4.0 License · Three.js r160 · SUNBURST VISUAL',
    langBtn: '한국어',
    jarSoy: 'Soy sauce', jarDoenjang: 'Doenjang', jarGochujang: 'Gochujang', jarMakjang: 'Makjang',
    stClosed: 'closed', stOpen: 'open', stMoving: 'moving', stWorking: 'working',
    assetRobot: 'robot body', assetArm: 'arm link', assetGripper: 'gripper',
    assetJar: 'onggi jar', assetLid: 'lid', assetBench: 'bench', assetBasin: 'water basin',
    logLoad: 'Loading {label}…',
    logBoot: 'JANGDOK-1 online · auto mode',
    logAllClosed: '6 jars · all lids closed',
    logWeather: 'Weather → {w}',
    logDay: '— day {day} — checking the lids',
    logPrecipClose: '{what} detected · closing {jar}',
    logSunOpen: 'Sunlight {klx} klx · opening {jar}',
    logSunsetClose: 'Sunset · closing {jar}',
    logStirDue: '{jar} stir interval',
    logLidOpen: '{jar} lid open',
    logLidClosed: '{jar} lid closed',
    logStirDone: '{jar} stirred · {n} turns',
    logTime: 'Time set {t}',
    logAutoOn: 'Auto mode on',
    logManualOn: 'Manual · tap a jar to control it',
    logManualStir: 'Manual · stir {jar}',
    logManualClose: 'Manual · close {jar}',
    logManualOpen: 'Manual · open {jar}',
    logTimePaused: 'Time paused',
    logTimeSpeed: 'Time ×{n}',
    capOpen: 'open the lid · let the light in',
    capClose: 'close the lid · keep the rain out',
    capStir: 'stir the jang · waiting is caring',
    rain: 'rain', snow: 'snow',
  },
};

let lang = 'ko';
try {
  const saved = localStorage.getItem('jangdok.lang');
  if (saved === 'ko' || saved === 'en') lang = saved;
  else if (!(navigator.language || 'ko').toLowerCase().startsWith('ko')) lang = 'en';
} catch (_) { /* storage blocked → keep ko */ }

export const getLang = () => lang;

export function t(key, vars) {
  const table = STR[lang] || STR.ko;
  let s = table[key];
  if (s === undefined) s = STR.ko[key];
  if (s === undefined) return key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] === undefined ? m : String(vars[k])));
  return s;
}

export function applyStatic() {
  document.documentElement.lang = lang;
  document.title = t('docTitle');
  document.querySelectorAll('[data-i18n]').forEach((el) => { el.textContent = t(el.dataset.i18n); });
}

export function setLang(next) {
  lang = next === 'en' ? 'en' : 'ko';
  try { localStorage.setItem('jangdok.lang', lang); } catch (_) { /* ignore */ }
  applyStatic();
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}

/** 장독 이름 키 → 현재 언어 표기 */
export function jarLabel(jar) {
  const map = { soy: 'jarSoy', doenjang: 'jarDoenjang', gochujang: 'jarGochujang', makjang: 'jarMakjang' };
  return t(map[jar.name] || 'jarSoy');
}
