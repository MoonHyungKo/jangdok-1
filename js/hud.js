import { CFG } from './config.js';
import { hhmm } from './util.js';
import { t, jarLabel, getLang } from './i18n.js';

export class Hud {
  constructor() {
    this.jarList = document.getElementById('jar-list');
    this.servoList = document.getElementById('servo-list');
    this.log = document.getElementById('log');
    this.el = {
      rain: document.getElementById('m-rain'),
      hum: document.getElementById('m-hum'),
      lux: document.getElementById('m-lux'),
      temp: document.getElementById('m-temp'),
      open: document.getElementById('m-open'),
      clock: document.getElementById('clock-label'),
      weather: document.getElementById('weather-label'),
      mode: document.getElementById('mode-label'),
      modeDot: document.getElementById('mode-dot'),
      timeReadout: document.getElementById('time-readout'),
      hint: document.getElementById('hint'),
    };
    this.jarRows = [];
    this.servoRows = [];
    this.entries = [];       // 로그 항목(언어 전환 시 재렌더)
    this.last = null;        // 마지막 계측값(언어 전환 시 재적용)
    this.lastLog = 0;
    this._buildJars();
    this._buildServos();
  }

  _buildJars() {
    this.jarList.innerHTML = '';
    this.jarRows = [];
    CFG.jars.forEach((j, i) => {
      const li = document.createElement('li');
      li.className = 'closed';
      li.dataset.idx = i;
      li.innerHTML = `<span class="led"></span><span class="nm">${String(i + 1).padStart(2, '0')} ${jarLabel(j)} <em>D+${j.days}</em></span><span class="st">${t('stClosed')}</span>`;
      this.jarList.appendChild(li);
      this.jarRows.push(li);
    });
  }

  _buildServos() {
    this.servoList.innerHTML = '';
    this.servoRows = [];
    ['S1', 'S2', 'S3', 'S4', 'S5'].forEach((n) => {
      const d = document.createElement('div');
      d.className = 'servo';
      d.innerHTML = `<span>${n}</span><span class="bar"><i></i></span><span class="v">0°</span>`;
      this.servoList.appendChild(d);
      this.servoRows.push(d);
    });
  }

  /** 언어가 바뀌면 이름·상태·로그를 다시 그린다 */
  refresh() {
    this._buildJars();
    this._buildServos();
    this.rerenderLog();
    if (this.last) this.update(this.last.sim, this.last.jars, this.last.servos);
  }

  caption(ko, en) {
    const c = document.getElementById('caption');
    const capKo = document.getElementById('caption-ko');
    const capEn = document.getElementById('caption-en');
    if (getLang() === 'en') {
      capKo.textContent = en || ko;
      capEn.textContent = '';
    } else {
      capKo.textContent = ko;
      capEn.textContent = en || '';
    }
    c.classList.add('show');
    clearTimeout(this._capT);
    this._capT = setTimeout(() => c.classList.remove('show'), 4200);
  }

  /** addLog('logLidOpen', { jar: '02 된장' }) */
  addLog(key, params = {}, kind = '') {
    this.entries.push({ key, params, kind, hour: this.hour ?? 0 });
    if (this.entries.length > 7) this.entries.shift();
    this.rerenderLog();
  }

  rerenderLog() {
    this.log.innerHTML = '';
    this.entries.forEach((e) => {
      const li = document.createElement('li');
      if (e.kind) li.className = e.kind;
      // 값이 함수면 렌더 시점에 계산한다 → 언어를 바꿔도 장독 이름·날씨가 함께 바뀐다.
      const params = {};
      Object.entries(e.params || {}).forEach(([k, v]) => { params[k] = typeof v === 'function' ? v() : v; });
      li.innerHTML = `<span class="t">${hhmm(e.hour)}</span><span class="m">${t(e.key, params)}</span>`;
      this.log.appendChild(li);
    });
  }

  setJars(jars) {
    jars.forEach((j, i) => {
      const row = this.jarRows[i];
      if (!row) return;
      const st = row.querySelector('.st');
      let cls = 'closed', label = t('stClosed');
      if (j.carried) { cls = 'busy'; label = t('stMoving'); }
      else if (j.openAmount > 0.85) { cls = 'open'; label = t('stOpen'); }
      else if (j.openAmount > 0.15) { cls = 'busy'; label = t('stWorking'); }
      if (row.className !== cls) row.className = cls;
      if (st.textContent !== label) st.textContent = label;
    });
  }

  setServos(arr) {
    arr.forEach((s, i) => {
      const row = this.servoRows[i];
      if (!row) return;
      const pct = Math.min(100, Math.abs(s.v) / (s.range || 180) * 100);
      row.querySelector('.bar i').style.width = `${pct.toFixed(0)}%`;
      row.querySelector('.v').textContent = `${s.v.toFixed(1)}°`;
    });
  }

  update(sim, jars, servos) {
    this.hour = sim.hour;
    this.last = { sim, jars, servos };
    this.el.rain.textContent = sim.rain.toFixed(1);
    this.el.hum.textContent = Math.round(sim.humidity);
    this.el.lux.textContent = (sim.lux / 1000).toFixed(1);
    this.el.temp.textContent = sim.temp.toFixed(1);
    const openCnt = jars.filter((j) => j.openAmount > 0.85).length;
    this.el.open.textContent = String(openCnt);
    this.el.clock.textContent = hhmm(sim.hour);
    this.el.timeReadout.textContent = hhmm(sim.hour);
    const wname = { clear: 'wClear', cloud: 'wCloud', rain: 'wRain', snow: 'wSnow' }[sim.weather] || 'wClear';
    this.el.weather.textContent = t(wname);
    this.el.mode.textContent = sim.mode === 'auto' ? t('modeAuto') : t('modeManual');
    this.el.modeDot.className = 'dot' + (sim.mode === 'auto' ? '' : ' manual');
    this.setJars(jars);
    if (servos) this.setServos(servos);
  }
}
