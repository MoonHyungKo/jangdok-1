import { CFG } from './config.js';
import { hhmm } from './util.js';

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
    this.lastLog = 0;
    this._buildJars();
    this._buildServos();
  }

  _buildJars() {
    this.jarList.innerHTML = '';
    CFG.jars.forEach((j, i) => {
      const li = document.createElement('li');
      li.className = 'closed';
      li.dataset.idx = i;
      li.innerHTML = `<span class="led"></span><span class="nm">${String(i + 1).padStart(2, '0')} ${j.name} <em>D+${j.days}</em></span><span class="st">닫힘</span>`;
      this.jarList.appendChild(li);
      this.jarRows.push(li);
    });
  }

  _buildServos() {
    this.servoList.innerHTML = '';
    ['S1', 'S2', 'S3', 'S4', 'S5'].forEach((n, i) => {
      const d = document.createElement('div');
      d.className = 'servo';
      d.innerHTML = `<span>${n}</span><span class="bar"><i></i></span><span class="v">0°</span>`;
      this.servoList.appendChild(d);
      this.servoRows.push(d);
    });
  }

  caption(ko, en) {
    const c = document.getElementById('caption');
    document.getElementById('caption-ko').textContent = ko;
    document.getElementById('caption-en').textContent = en || '';
    c.classList.add('show');
    clearTimeout(this._capT);
    this._capT = setTimeout(() => c.classList.remove('show'), 4200);
  }

  addLog(msg, kind = '') {
    const li = document.createElement('li');
    if (kind) li.className = kind;
    li.innerHTML = `<span class="t">${hhmm(this.hour ?? 0)}</span><span class="m">${msg}</span>`;
    this.log.appendChild(li);
    while (this.log.children.length > 7) this.log.removeChild(this.log.firstChild);
  }

  setJars(jars) {
    jars.forEach((j, i) => {
      const row = this.jarRows[i];
      const st = row.querySelector('.st');
      let cls = 'closed', label = '닫힘';
      if (j.carried) { cls = 'busy'; label = '이동'; }
      else if (j.openAmount > 0.85) { cls = 'open'; label = '열림'; }
      else if (j.openAmount > 0.15) { cls = 'busy'; label = '작동'; }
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
      row.querySelector('.v').textContent = `${s.v >= 0 ? '' : ''}${s.v.toFixed(1)}°`;
    });
  }

  update(sim, jars, servos) {
    this.hour = sim.hour;
    this.el.rain.textContent = sim.rain.toFixed(1);
    this.el.hum.textContent = Math.round(sim.humidity);
    this.el.lux.textContent = (sim.lux / 1000).toFixed(1);
    this.el.temp.textContent = sim.temp.toFixed(1);
    const openCnt = jars.filter((j) => j.openAmount > 0.85).length;
    this.el.open.textContent = String(openCnt);
    this.el.clock.textContent = hhmm(sim.hour);
    this.el.timeReadout.textContent = hhmm(sim.hour);
    const wname = { clear: '맑음', cloud: '흐림', rain: '비', snow: '눈' }[sim.weather] || '맑음';
    this.el.weather.textContent = wname;
    this.el.mode.textContent = sim.mode === 'auto' ? '자동 운전' : '수동 조작';
    this.el.modeDot.className = 'dot' + (sim.mode === 'auto' ? '' : ' manual');
    this.setJars(jars);
    if (servos) this.setServos(servos);
  }
}
