// ===== 电子衣橱 PWA 逻辑 + 本地存储 =====

// --- 全局错误捕获（真机排查用：出错时在页面顶部显示红色条）---
window.addEventListener('error', function (e) {
  try {
    var b = document.getElementById('jsErr');
    if (!b) {
      b = document.createElement('div');
      b.id = 'jsErr';
      b.style.cssText = 'position:fixed;top:0;left:0;right:0;z-index:99999;background:#B5564B;color:#fff;font-size:11px;padding:8px 12px;line-height:1.5;font-family:system-ui;';
      (document.body || document.documentElement).appendChild(b);
    }
    b.textContent = '⚠ JS 错误：' + (e.message || (e.error && e.error.message) || '未知');
  } catch (_) {}
});

// --- 安全存储封装：localStorage 不可用时自动降级，避免顶层崩溃 ---
const store = {
  get: function (k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } },
  set: function (k, v) { try { window.localStorage.setItem(k, v); return true; } catch (e) { return false; } },
  parse: function (k, fb) { var s = this.get(k); if (!s) return fb; try { return JSON.parse(s); } catch (e) { return fb; } }
};

// --- Service Worker 注册（离线/可安装）---
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  });
}

// --- 存储抽象：优先 IndexedDB，回退 localStorage ---
const USE_IDB = 'indexedDB' in window;
function openDB() {
  return new Promise((res, rej) => {
    const r = indexedDB.open('wardrobeDB', 1);
    r.onupgradeneeded = e => {
      const db = e.target.result;
      if (!db.objectStoreNames.contains('items')) db.createObjectStore('items', { keyPath: 'id' });
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
}
async function loadItems() {
  if (USE_IDB) {
    try {
      const db = await openDB();
      const arr = await new Promise((res, rej) => {
        const t = db.transaction('items', 'readonly');
        const rq = t.objectStore('items').getAll();
        rq.onsuccess = () => res(rq.result || []);
        rq.onerror = () => rej(rq.error);
        t.onerror = () => rej(t.error);
      });
      if (arr && arr.length) return arr;
    } catch (e) {}
  }
  // IndexedDB 为空/失败 → 回退 localStorage
  return store.parse('wcol_items', []);
}
async function saveItem(it) {
  let idbOk = false;
  if (USE_IDB) {
    try {
      const db = await openDB();
      await new Promise((res, rej) => {
        const t = db.transaction('items', 'readwrite');
        const rq = t.objectStore('items').put(it);
        rq.onsuccess = () => res();
        rq.onerror = () => rej(rq.error);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error('IndexedDB abort'));
      });
      idbOk = true;
    } catch (e) { idbOk = false; }
  }
  // 无论 IndexedDB 成败，都同步一份到 localStorage 兜底（超限则静默跳过，不阻塞）
  try {
    const arr = store.parse('wcol_items', []);
    const i = arr.findIndex(x => x.id === it.id);
    if (i >= 0) arr[i] = it; else arr.push(it);
    store.set('wcol_items', JSON.stringify(arr));
  } catch (e) {}
  return idbOk;
}
async function deleteItem(id) {
  if (USE_IDB) {
    try {
      const db = await openDB();
      await new Promise((res, rej) => {
        const t = db.transaction('items', 'readwrite');
        const rq = t.objectStore('items').delete(id);
        rq.onsuccess = () => res();
        rq.onerror = () => rej(rq.error);
        t.onerror = () => rej(t.error);
        t.onabort = () => rej(t.error || new Error('IndexedDB abort'));
      });
    } catch (e) {}
  }
  try {
    const arr = store.parse('wcol_items', []).filter(x => x.id !== id);
    store.set('wcol_items', JSON.stringify(arr));
  } catch (e) {}
}

// --- 演示种子数据（首次运行填充）---
const SEED = [
  { name: '米色针织毛衣', cat: '上衣', season: '秋/冬', scene: '工作·休闲', thick: '中等', color: '#D8C9A8', tags: ['通勤', '百搭'], price: 399, img: null, status: 'active' },
  { name: '白色衬衫', cat: '上衣', season: '春/秋', scene: '工作', thick: '薄', color: '#F4F1EA', tags: ['正式'], price: 259, img: null, status: 'active' },
  { name: '直筒牛仔裤', cat: '下装', season: '四季', scene: '百搭', thick: '中等', color: '#6B7B8C', tags: ['百搭'], price: 329, img: null, status: 'active' },
  { name: '黑色A字半裙', cat: '裙装', season: '春/夏', scene: '约会', thick: '薄', color: '#2E2B28', tags: ['温柔', '百搭'], price: 279, img: null, status: 'active' },
  { name: '西装外套', cat: '外套', season: '春/秋', scene: '正式', thick: '中等', color: '#3A3631', tags: ['正式'], price: 899, img: null, status: 'active' },
  { name: '棕色乐福鞋', cat: '鞋', season: '四季', scene: '通勤', thick: '-', color: '#8A5A3B', tags: ['通勤'], price: 599, img: null, status: 'active' },
  { name: '大象灰托特包', cat: '包', season: '四季', scene: '日常', thick: '-', color: '#9A9A92', tags: ['大容量'], price: 459, img: null, status: 'active' }
];
async function seedIfEmpty() {
  const items = await loadItems();
  if (items.length === 0) {
    for (const s of SEED) await saveItem({ id: 'seed-' + Math.random().toString(36).slice(2), ...s });
  }
}

// --- 工具 ---
const CATS = ['上衣', '下装', '裙装', '外套', '鞋', '包', '配饰'];
const TAGS = ['通勤', '温柔', '百搭', '正式', '大容量', '运动', '休闲', '复古'];
function activeItems() { return ALL.filter(i => i.status !== 'retired'); }
function retiredItems() { return ALL.filter(i => i.status === 'retired'); }
function fmtPrice(p) { p = Number(p) || 0; return p > 0 ? '¥' + p : '未填价'; }
function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
}
function dominantColor(dataUrl) {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => {
      try {
        const c = document.createElement('canvas'); c.width = 24; c.height = 24;
        const ctx = c.getContext('2d'); ctx.drawImage(img, 0, 0, 24, 24);
        const d = ctx.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; n++; }
        res(rgbToHex(Math.round(r / n), Math.round(g / n), Math.round(b / n)));
      } catch (e) { res('#CCCCCC'); }
    };
    img.onerror = () => res('#CCCCCC');
    img.src = dataUrl;
  });
}
function guessCat(name) {
  const n = (name || '').toLowerCase();
  if (/(shirt|衬衫|上衣|tee|t恤|卫衣|毛衣|针织|sweater|hoodie|polo)/.test(n)) return '上衣';
  if (/(skirt|裙|连衣裙|半身裙|长裙|短裙)/.test(n)) return '裙装';
  if (/(pant|裤|jean|牛仔|short|短裤)/.test(n)) return '下装';
  if (/(coat|外套|jacket|西装|风衣|大衣|blazer)/.test(n)) return '外套';
  if (/(shoe|鞋|boot|靴|sneaker|乐福|loafer|sandal)/.test(n)) return '鞋';
  if (/(bag|包|tote|背包|purse|handbag|双肩)/.test(n)) return '包';
  if (/(scarf|围巾|帽|hat|饰|belt|腰带|glasses|眼镜|首饰|jewelry|发带)/.test(n)) return '配饰';
  return '上衣';
}

// --- 天气模块（Open-Meteo，免 Key）---
// 文档: https://open-meteo.com/en/docs ；免费、无需注册、无需 API Key
const WX_DEFAULTS = { city: '' };
const WMO_TEXT = {
  0:'晴',1:'晴间多云',2:'多云',3:'阴',45:'雾',48:'雾凇',51:'毛毛雨',53:'毛毛雨',55:'毛毛雨',
  61:'小雨',63:'中雨',65:'大雨',66:'冻雨',67:'冻雨',71:'小雪',73:'中雪',75:'大雪',77:'雪粒',
  80:'阵雨',81:'阵雨',82:'强阵雨',85:'阵雪',86:'强阵雪',95:'雷阵雨',96:'雷阵雨伴冰雹',99:'雷阵雨伴冰雹'
};
function wmoText(code) { return WMO_TEXT[code] || '多云'; }
function wmoIcon(code) {
  if (code === 0 || code === 1) return '100';
  if (code === 2) return '102';
  if (code === 3) return '104';
  if (code >= 95) return '302';
  if (code >= 80) return '301';
  if (code >= 71) return '401';
  if (code >= 51) return '303';
  return '101';
}
// 把 Open-Meteo 的天气码映射成图标码，供原有 wxEmoji 使用
const WX = {
  get city() { return store.get('wcol_wx_city') || WX_DEFAULTS.city; },
  save(k, host, city) {
    // 兼容旧设置：不再需要 key/host，仅保留城市
    store.set('wcol_wx_key', '');
    store.set('wcol_wx_host', '');
    store.set('wcol_wx_city', city || '');
  },
  cache: store.parse('wcol_wx_cache', null),
  locate() {
    return new Promise(res => {
      if (!navigator.geolocation) return res(null);
      navigator.geolocation.getCurrentPosition(
        p => res({ lat: p.coords.latitude, lon: p.coords.longitude }),
        () => res(null), { timeout: 6000, maximumAge: 600000 });
    });
  },
  // 把用户填的位置（"城市,国家" 或 "经纬度"）转成坐标：优先浏览器定位
  async coords() {
    const g = await this.locate();
    if (g) return g;
    const c = this.city.trim();
    const m = c.match(/^(-?\d+(?:\.\d+)?)\s*[,，]\s*(-?\d+(?:\.\d+)?)$/);
    if (m) return { lat: parseFloat(m[1]), lon: parseFloat(m[2]) };
    if (c) {
      try {
        const r = await fetch('https://geocoding-api.open-meteo.com/v1/search?name=' + encodeURIComponent(c) + '&count=1&language=zh&format=json');
        const j = await r.json();
        if (j.results && j.results.length) return { lat: j.results[0].latitude, lon: j.results[0].longitude };
      } catch (e) {}
    }
    return { lat: 39.92, lon: 116.41 }; // 默认北京
  },
  async fetchNow() {
    const { lat, lon } = await this.coords();
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&current=temperature_2m,apparent_temperature,weather_code&timezone=auto';
    const r = await fetch(url);
    const j = await r.json();
    if (j.current && j.current.temperature_2m != null) {
      const c = j.current;
      return {
        temp: Math.round(c.temperature_2m),
        feels: Math.round(c.apparent_temperature != null ? c.apparent_temperature : c.temperature_2m),
        text: wmoText(c.weather_code), icon: wmoIcon(c.weather_code),
        loc: lat.toFixed(2) + ',' + lon.toFixed(2), ts: Date.now()
      };
    }
    throw new Error('WX_ERR');
  },
  // 明日天气预报（Open-Meteo daily，索引 1 为明天）
  async fetchTomorrow() {
    const { lat, lon } = await this.coords();
    const url = 'https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lon +
      '&daily=weather_code,temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=3';
    const r = await fetch(url);
    const j = await r.json();
    if (j.daily && j.daily.time && j.daily.time.length > 1) {
      const d = j.daily;
      const code = d.weather_code[1];
      const tmax = Math.round(d.temperature_2m_max[1]);
      const tmin = Math.round(d.temperature_2m_min[1]);
      return {
        temp: tmax, tempMin: tmin,
        text: wmoText(code),
        feels: tmin + '~' + tmax,
        icon: wmoIcon(code),
        date: d.time[1], loc: lat.toFixed(2) + ',' + lon.toFixed(2), ts: Date.now()
      };
    }
    throw new Error('WX_FORECAST_ERR');
  },
  async getTomorrow() {
    try {
      const d = await this.fetchTomorrow();
      store.set('wcol_wx_tomorrow', JSON.stringify(d));
      return d;
    } catch (e) {
      const cached = store.parse('wcol_wx_tomorrow', null);
      if (cached && cached.ts && Date.now() - cached.ts < 24 * 3600 * 1000) return cached;
      throw e;
    }
  },
  async get(force) {
    if (!force && this.cache && this.cache.ts && (Date.now() - this.cache.ts < 10 * 60 * 1000)) return this.cache;
    try {
      const d = await this.fetchNow();
      this.cache = d; store.set('wcol_wx_cache', JSON.stringify(d));
      return d;
    } catch (e) {
      if (this.cache) return this.cache;
      throw e;
    }
  }
};

// --- 天气 → 穿搭规则引擎 ---
const DEFAULT_WX = { temp: 18, text: '多云', feels: '16', icon: '101', loc: '' };
let currentWx = Object.assign({}, DEFAULT_WX, WX.cache || {});
let currentScene = '工作';

function wxRule(wx, scene) {
  const t = wx.temp, cond = wx.text || '';
  const r = { season: [], thick: [], prefer: [], avoid: [], scene: scene, tip: '' };
  if (t <= 5) { r.season = ['冬', '秋/冬', '四季']; r.thick = ['厚', '中等']; r.tip = '严寒，注意保暖'; }
  else if (t <= 12) { r.season = ['秋/冬', '冬', '四季']; r.thick = ['厚', '中等']; r.tip = '偏冷，穿厚外套'; }
  else if (t <= 18) { r.season = ['秋/冬', '春/秋', '四季']; r.thick = ['中等', '薄']; r.tip = '微凉，可加薄外套'; }
  else if (t <= 25) { r.season = ['春/秋', '夏', '四季']; r.thick = ['薄', '中等']; r.tip = '舒适，长袖为主'; }
  else { r.season = ['夏', '四季']; r.thick = ['薄']; r.tip = '炎热，穿轻薄透气'; }
  if (/雨|雷|阵|毛毛|冻雨/.test(cond)) { r.prefer.push('防水'); r.avoid.push('浅色'); r.tip += '，有雨带伞'; }
  if (/雪|冰|霰/.test(cond)) { r.thick = ['厚']; r.prefer.push('防滑'); r.tip += '，下雪防滑'; }
  if (/风/.test(cond)) { r.prefer.push('防风'); r.avoid.push('裙装', '飘逸'); r.tip += '，注意防风'; }
  if (/晴/.test(cond)) { r.prefer.push('亮色'); }
  return r;
}
function seasonOk(itSeason, ruleSeasons) {
  if (!itSeason) return true;
  return ruleSeasons.some(s => itSeason.indexOf(s) >= 0);
}
function thickOk(itThick, ruleThicks) {
  if (!itThick || itThick === '-' || itThick === '—') return true;
  return ruleThicks.some(t => itThick.indexOf(t) >= 0);
}
function sceneOk(itScene, ruleScene) {
  if (!itScene) return true;
  if (itScene.indexOf('百搭') >= 0) return true;
  return ruleScene === '' || itScene.indexOf(ruleScene) >= 0;
}
// 三套差异化风格（正式 / 温柔 / 随性）
const STYLES = [
  { title: '通勤干练风', tags: ['通勤', '正式'] },
  { title: '温柔休闲风', tags: ['温柔', '休闲'] },
  { title: '随性日常风', tags: ['百搭', '运动'] }
];
function scoreItem(it, rule, style) {
  let s = 0;
  if (seasonOk(it.season, rule.season)) s += 3; else s -= 2;
  if (thickOk(it.thick, rule.thick)) s += 3; else s -= 1;
  if (sceneOk(it.scene, rule.scene)) s += 2;
  if (style.tags.some(t => (it.tags || []).indexOf(t) >= 0)) s += 2;
  const nm = (it.name || '') + ',' + (it.cat || '') + ',' + (it.tags || []).join(',');
  rule.prefer.forEach(p => { if (nm.indexOf(p) >= 0) s += 2; });
  rule.avoid.forEach(a => { if (nm.indexOf(a) >= 0) s -= 2; });
  return s;
}

// --- 全局数据 ---
let ALL = [];
let editingId = null;       // 编辑中的单品 id
let studioOutfits = [];     // 工坊当前搭配
let studioByCat = {};       // 工坊可用单品（按类）
let swapCtx = null;         // 换装上下文 {slide, index}

// --- 渲染：衣橱计数 / 最近 / 回收仓数 ---
async function refreshAll() {
  ALL = await loadItems();
  if (ALL.length === 0) { await seedIfEmpty(); ALL = await loadItems(); }
  const byCat = {};
  activeItems().forEach(it => { byCat[it.cat] = (byCat[it.cat] || 0) + 1; });
  document.querySelectorAll('.cat[data-cat]').forEach(c => {
    const n = byCat[c.dataset.cat] || 0;
    c.querySelector('[data-ct]').textContent = n + ' 件';
  });
  const rec = document.getElementById('recents');
  rec.innerHTML = '';
  activeItems().slice(-8).reverse().forEach(it => {
    const d = document.createElement('div');
    d.className = 'r';
    if (it.img) d.style.backgroundImage = `url(${it.img})`;
    else d.style.background = it.color || '#ccc';
    rec.appendChild(d);
  });
  const ret = retiredItems().length;
  document.getElementById('recycleBtn').textContent = `♻️ 回收仓（${ret}）`;
  if (document.getElementById('p-recycle').classList.contains('show')) renderRecycle();
  if (document.getElementById('p-catdetail').classList.contains('show')) renderCat(currentCat);
  buildStudio();
}

// --- 导航切换 ---
const navItems = document.querySelectorAll('.nav a');
function setActive(el) { navItems.forEach(n => n.classList.remove('on')); if (el) el.classList.add('on'); }
function show(id, navEl) {
  document.querySelectorAll('.panel').forEach(p => p.classList.remove('show'));
  document.getElementById(id).classList.add('show');
  if (navEl) setActive(navEl);
}
navItems.forEach(a => a.addEventListener('click', () => show(a.dataset.target, a)));

function toast(msg) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show');
  clearTimeout(t._t); t._t = setTimeout(() => t.classList.remove('show'), 1200);
}

// --- OOTD 拼贴卡渲染（参考图风格：左模特区 + 右单品竖排 + 红标题红箭头）---
const CAT_EMOJI = { '上衣':'👚', '下装':'👖', '裙装':'👗', '外套':'🧥', '鞋':'👟', '包':'👜', '配饰':'🧣' };
const BADGE_POS = {
  '配饰': { top:'12%', left:'26%' },
  '外套': { top:'26%', left:'50%' },
  '上衣': { top:'42%', left:'50%' },
  '包':   { top:'52%', left:'85%' },
  '下装': { top:'64%', left:'50%' },
  '裙装': { top:'64%', left:'50%' },
  '鞋':   { top:'88%', left:'50%' }
};
const SIL_SVG = `<svg class="sil" viewBox="0 0 120 260" preserveAspectRatio="xMidYMid meet"><g fill="none" stroke="#D8CCB8" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><circle cx="60" cy="30" r="15"/><path d="M60 48 C60 60 60 68 60 88"/><path d="M60 54 C48 62 40 74 36 90"/><path d="M60 54 C72 62 80 74 84 90"/><path d="M60 88 L46 150"/><path d="M60 88 L74 150"/><path d="M46 150 L42 188"/><path d="M74 150 L78 188"/></g><ellipse cx="60" cy="198" rx="34" ry="6" fill="#EEE7DA"/></svg>`;

function ootdThumb(it) { return it.img ? `background-image:url(${it.img})` : `background:${it.color || '#ddd'}`; }
function ootdEmoji(it) { return it.img ? '' : (CAT_EMOJI[it.cat] || '🧷'); }

function renderOotd(container, set, opts) {
  opts = opts || {};
  const items = (set && set.items) || [];
  const model = items.map(it => {
    const p = BADGE_POS[it.cat] || { top:'50%', left:'50%' };
    return `<div class="ootd-badge" data-id="${it.id}" style="top:${p.top};left:${p.left};${ootdThumb(it)}">${ootdEmoji(it)}</div>`;
  }).join('');
  const list = items.map((it, idx) => `
    <div class="ootd-item" data-idx="${idx}">
      <div class="ootd-thumb" style="${ootdThumb(it)}">${ootdEmoji(it)}</div>
      <span class="arr"><svg width="15" height="15" viewBox="0 0 16 16"><path d="M13 3 Q4 5 3 11 M3 11 L1 8 M3 11 L5 9" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>
      <div class="ootd-label">${it.name}<small>${it.cat}${it.price ? ' · ¥' + it.price : ''}</small></div>
      ${opts.swap ? `<span class="ootd-swap" data-idx="${idx}">换</span>` : ''}
    </div>`).join('');
  container.innerHTML = `
    <div class="ootd">
      <div class="ootd-head">
        <div class="ootd-title">OOTD</div>
        <div class="ootd-right">
          ${set && set.title ? `<div class="ootd-style">${set.title}</div>` : ''}
          ${set && set.reason ? `<div class="ootd-reason">☁ ${currentWx.temp}°${currentWx.text ? ' ' + currentWx.text : ''} · ${set.reason}</div>` : ''}
        </div>
      </div>
      <div class="ootd-body">
        <div class="ootd-model">${SIL_SVG}${model}</div>
        <div class="ootd-items">${list}</div>
      </div>
    </div>`;
  const canSwap = opts.swap && opts.slideIndex != null;
  container.querySelectorAll('.ootd-item').forEach(el => {
    const idx = +el.dataset.idx;
    el.onclick = () => openZoom(items[idx], canSwap ? (() => { closeZoom(); openSwap(opts.slideIndex, idx); }) : null);
  });
  container.querySelectorAll('.ootd-badge').forEach(el => {
    const it = items.find(x => x.id === el.dataset.id);
    if (it) el.onclick = () => openZoom(it, canSwap ? (() => { closeZoom(); openSwap(opts.slideIndex, items.indexOf(it)); }) : null);
  });
  if (opts.swap) {
    container.querySelectorAll('.ootd-swap').forEach(el => {
      const idx = +el.dataset.idx;
      el.onclick = (e) => { e.stopPropagation(); openSwap(opts.slideIndex, idx); };
    });
  }
}

// --- 首页 换一套 / 保存 ---
let hi = parseInt(store.get('wcol_home') || '0', 10) || 0;
function renderHome() {
  const box = document.getElementById('homeOotd');
  const n = studioOutfits.length || 1;
  const set = studioOutfits[hi % n];
  if (!set || !set.items || set.items.length === 0) {
    box.innerHTML = `<div class="ootd"><div class="ootd-head"><div class="ootd-title">OOTD</div></div><div style="font-size:12px;color:var(--muted);text-align:center;padding:24px 0;">暂无单品，请先到衣橱添加</div></div>`;
    return;
  }
  renderOotd(box, set, {});
}
document.getElementById('homeChange').addEventListener('click', () => {
  hi = (hi + 1) % (studioOutfits.length || 1); renderHome(); store.set('wcol_home', String(hi));
});
document.getElementById('homeSave').addEventListener('click', () => {
  store.set('wcol_home', String(hi));
  const set = studioOutfits[hi % (studioOutfits.length||1)];
  if (set && set.items){
    store.set('wcol_save_'+todayStr(), JSON.stringify({
      items: set.items.map(it => ({ name: it.name, cat: it.cat, scene: set.title, temp: (currentWx&&currentWx.temp!=null)?(currentWx.temp+'°'):'' })),
      scene: set.title, ts: Date.now()
    }));
  }
  renderCalendar();
  toast('已保存到今日穿搭');
});

// --- 衣橱 → 添加 / 回收仓 ---
const addNav = document.querySelector('.nav a.add');
const wardrobeNav = document.querySelector('.nav a[data-target="p-wardrobe"]');
addNav.addEventListener('click', () => openAdd(null, addNav));
document.getElementById('wardrobeAdd').addEventListener('click', () => openAdd(null, addNav));
document.getElementById('recycleBtn').addEventListener('click', () => { renderRecycle(); show('p-recycle', wardrobeNav); });
document.getElementById('recycleBack').addEventListener('click', () => show('p-wardrobe', wardrobeNav));

// --- 分类详情 ---
let currentCat = null;
document.querySelectorAll('.cat[data-cat]').forEach(c => {
  c.addEventListener('click', () => { currentCat = c.dataset.cat; renderCat(currentCat); show('p-catdetail', wardrobeNav); });
});
document.getElementById('catBack').addEventListener('click', () => show('p-wardrobe', wardrobeNav));

function itemCard(it, context) {
  const card = document.createElement('div');
  card.className = 'item-card';
  const thumb = document.createElement('div');
  thumb.className = 'item-thumb';
  if (it.img) thumb.style.backgroundImage = `url(${it.img})`;
  else thumb.style.background = it.color || '#ccc';
  const info = document.createElement('div');
  info.className = 'item-info';
  info.innerHTML = `<div class="item-name">${it.name}</div>
    <div class="item-meta">${it.cat} · ${it.season || '—'} · ${it.scene || '—'}</div>
    <div class="item-price">${fmtPrice(it.price)}</div>`;
  card.appendChild(thumb); card.appendChild(info);
  const acts = document.createElement('div');
  acts.className = 'item-acts';
  if (context === 'cat') {
    const e = document.createElement('div'); e.className = 'btn sm ghost'; e.textContent = '编辑';
    e.onclick = () => openAdd(it, wardrobeNav);
    const t = document.createElement('div'); t.className = 'btn sm danger'; t.textContent = '淘汰';
    t.onclick = () => retire(it.id);
    acts.appendChild(e); acts.appendChild(t);
  } else {
    const r = document.createElement('div'); r.className = 'btn sm ghost'; r.textContent = '恢复';
    r.onclick = () => restore(it.id);
    const d = document.createElement('div'); d.className = 'btn sm danger'; d.textContent = '删除';
    d.onclick = () => destroy(it.id);
    acts.appendChild(r); acts.appendChild(d);
  }
  card.appendChild(acts);
  return card;
}
function renderCat(cat) {
  document.getElementById('catTitle').textContent = cat;
  const list = document.getElementById('catList');
  const items = activeItems().filter(i => i.cat === cat);
  document.getElementById('catSub').textContent = items.length + ' 件单品';
  list.innerHTML = '';
  document.getElementById('catEmpty').style.display = items.length ? 'none' : 'block';
  items.forEach(it => list.appendChild(itemCard(it, 'cat')));
}
function renderRecycle() {
  const list = document.getElementById('recycleList');
  const items = retiredItems();
  list.innerHTML = '';
  document.getElementById('recycleEmpty').style.display = items.length ? 'none' : 'block';
  items.forEach(it => list.appendChild(itemCard(it, 'recycle')));
}
async function retire(id) { const it = ALL.find(x => x.id === id); if (!it) return; it.status = 'retired'; await saveItem(it); toast('已移入回收仓'); refreshAll(); }
async function restore(id) { const it = ALL.find(x => x.id === id); if (!it) return; it.status = 'active'; await saveItem(it); toast('已恢复'); refreshAll(); }
async function destroy(id) { await deleteItem(id); toast('已彻底删除'); refreshAll(); }

// --- 图片压缩（降低 IndexedDB/localStorage 存储压力，避免 quota 超限导致数据丢失）---
function compressImage(dataUrl, maxW, q) {
  maxW = maxW || 900; q = q || 0.82;
  return new Promise(res => {
    try {
      const img = new Image();
      img.onload = () => {
        try {
          const w = img.naturalWidth, h = img.naturalHeight;
          if (!w || !h) return res(dataUrl);
          const scale = Math.min(1, maxW / Math.max(w, h));
          if (scale >= 1 && dataUrl.length < 400 * 1024) return res(dataUrl); // 原图已够小，不处理
          const cw = Math.max(1, Math.round(w * scale)), ch = Math.max(1, Math.round(h * scale));
          const cv = document.createElement('canvas');
          cv.width = cw; cv.height = ch;
          const ctx = cv.getContext('2d');
          ctx.drawImage(img, 0, 0, cw, ch);
          let out;
          try { out = cv.toDataURL('image/jpeg', q); } catch (e) { out = dataUrl; }
          res(out && out.length && out.length < dataUrl.length ? out : dataUrl);
        } catch (e) { res(dataUrl); }
      };
      img.onerror = () => res(dataUrl);
      img.src = dataUrl;
    } catch (e) { res(dataUrl); }
  });
}

// --- 添加 / 编辑单品 ---
const capInput = document.getElementById('capInput');
const capCamera = document.getElementById('capCamera');
const capture = document.getElementById('capture');
let captureImg = null;
async function handleCapFile(f) {
  if (!f) return;
  const raw = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result); rd.onerror = () => r(null); rd.readAsDataURL(f); });
  if (!raw) return;
  captureImg = await compressImage(raw);
  capture.querySelectorAll('span').forEach(s => s.style.display = 'none');
  let im = capture.querySelector('img'); if (!im) { im = document.createElement('img'); capture.appendChild(im); } im.src = captureImg;
}
capture.addEventListener('click', () => capInput.click());          // 大区域点击 → 相册（系统可选拍照/相册/文件）
document.getElementById('capGallery').addEventListener('click', () => capInput.click());
document.getElementById('capShoot').addEventListener('click', () => capCamera.click());
capInput.addEventListener('change', () => { handleCapFile(capInput.files[0]); capInput.value = ''; });
capCamera.addEventListener('change', () => { handleCapFile(capCamera.files[0]); capCamera.value = ''; });
const catChips = document.getElementById('catChips');
catChips.querySelectorAll('.chip').forEach(c => c.addEventListener('click', () => {
  catChips.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); c.classList.add('on');
}));
const fColor = document.getElementById('f-color'), fHex = document.getElementById('f-colorhex');
fColor.addEventListener('input', () => fHex.textContent = fColor.value.toUpperCase());
document.querySelectorAll('#tagRow .tag').forEach(t => t.addEventListener('click', () => t.classList.toggle('sel')));

function openAdd(it, navEl) {
  editingId = it ? it.id : null;
  document.getElementById('addTitle').textContent = it ? '编辑单品' : '添加单品';
  document.getElementById('addSub').textContent = it ? '修改信息后保存' : '拍照/上传 · 自动识别标签';
  document.getElementById('f-name').value = it ? it.name : '';
  document.getElementById('f-season').value = it ? (it.season || '') : '';
  document.getElementById('f-scene').value = it ? (it.scene || '') : '';
  document.getElementById('f-thick').value = it ? (it.thick || '') : '';
  document.getElementById('f-price').value = it ? (it.price || '') : '';
  const col = it ? (it.color || '#D8C9A8') : '#D8C9A8';
  fColor.value = col; fHex.textContent = col.toUpperCase();
  captureImg = it ? it.img : null;
  capture.querySelectorAll('span').forEach(s => s.style.display = it && it.img ? 'none' : '');
  let im = capture.querySelector('img');
  if (it && it.img) { if (!im) { im = document.createElement('img'); capture.appendChild(im); } im.src = it.img; }
  else if (im) im.remove();
  catChips.querySelectorAll('.chip').forEach(x => x.classList.toggle('on', it && x.dataset.c === it.cat));
  document.querySelectorAll('#tagRow .tag').forEach(t => t.classList.toggle('sel', it && (it.tags || []).includes(t.dataset.t)));
  show('p-add', navEl);
}
document.getElementById('addBack').addEventListener('click', () => show('p-wardrobe', wardrobeNav));
document.getElementById('toBatch').addEventListener('click', () => show('p-batch', null));
document.getElementById('addSave').addEventListener('click', async () => {
  const selCat = catChips.querySelector('.chip.on');
  const data = {
    name: document.getElementById('f-name').value || '未命名单品',
    cat: selCat ? selCat.dataset.c : '上衣',
    season: document.getElementById('f-season').value,
    scene: document.getElementById('f-scene').value,
    thick: document.getElementById('f-thick').value,
    price: parseFloat(document.getElementById('f-price').value) || 0,
    color: fColor.value,
    tags: Array.from(document.querySelectorAll('#tagRow .tag.sel')).map(t => t.dataset.t),
    img: captureImg
  };
  if (editingId) { const old = ALL.find(x => x.id === editingId); Object.assign(old, data); await saveItem(old); toast('已更新单品'); }
  else { await saveItem({ id: 'it-' + Date.now() + Math.random().toString(36).slice(2, 6), status: 'active', ...data }); toast('单品已录入衣橱'); }
  editingId = null; captureImg = null;
  show('p-wardrobe', wardrobeNav); refreshAll();
});

// --- 批量录入 ---
const batchInput = document.getElementById('batchInput');
const batchDrop = document.getElementById('batchDrop');
let batchRows = [];
batchDrop.addEventListener('click', () => batchInput.click());
batchInput.addEventListener('change', async () => {
  const files = Array.from(batchInput.files || []);
  for (const f of files) {
    const raw = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result); rd.onerror = () => r(null); rd.readAsDataURL(f); });
    if (!raw) continue;
    const dataUrl = await compressImage(raw);
    const base = f.name.replace(/\.[^.]+$/, '');
    const cat = guessCat(base);
    const color = await dominantColor(dataUrl);
    batchRows.push({ img: dataUrl, name: base, cat, color, season: '四季', scene: '', price: 0, tags: [] });
  }
  batchInput.value = '';
  renderBatch();
});
function renderBatch() {
  const list = document.getElementById('batchList');
  list.innerHTML = '';
  document.getElementById('batchSave').style.display = batchRows.length ? 'block' : 'none';
  batchRows.forEach((row, idx) => {
    const el = document.createElement('div'); el.className = 'batch-row';
    const catsHtml = CATS.map(c => `<span class="chip ${c === row.cat ? 'on' : ''}" data-i="${idx}" data-c="${c}">${c}</span>`).join('');
    el.innerHTML = `
      <div class="batch-thumb" style="${row.img ? `background-image:url(${row.img})` : 'background:' + row.color}"></div>
      <div class="batch-fields">
        <input class="v b-name" data-i="${idx}" value="${row.name}">
        <div class="chips b-cat" style="margin:6px 0;">${catsHtml}</div>
        <div class="b-2col">
          <input class="v b-season" data-i="${idx}" placeholder="季节" value="${row.season}">
          <input class="v b-scene" data-i="${idx}" placeholder="场景" value="${row.scene}">
        </div>
        <div class="b-2col">
          <input class="v b-price" data-i="${idx}" inputmode="decimal" placeholder="价格¥" value="${row.price || ''}">
          <div class="b-color"><input type="color" class="b-colorin" data-i="${idx}" value="${row.color}"><span>${row.color}</span></div>
        </div>
        <div class="b-del" data-i="${idx}">移除</div>
      </div>`;
    list.appendChild(el);
  });
  // 绑定
  list.querySelectorAll('.b-name,.b-season,.b-scene,.b-price').forEach(inp => inp.addEventListener('input', e => {
    const i = +e.target.dataset.i; batchRows[i][e.target.className.includes('b-name') ? 'name' : e.target.className.includes('b-season') ? 'season' : e.target.className.includes('b-scene') ? 'scene' : 'price'] = e.target.value;
  }));
  list.querySelectorAll('.b-colorin').forEach(inp => inp.addEventListener('input', e => {
    const i = +e.target.dataset.i; batchRows[i].color = e.target.value; e.target.nextElementSibling.textContent = e.target.value.toUpperCase();
  }));
  list.querySelectorAll('.b-cat .chip').forEach(c => c.addEventListener('click', e => {
    const i = +c.dataset.i; batchRows[i].cat = c.dataset.c;
    e.target.parentElement.querySelectorAll('.chip').forEach(x => x.classList.remove('on')); c.classList.add('on');
  }));
  list.querySelectorAll('.b-del').forEach(d => d.addEventListener('click', e => { batchRows.splice(+e.target.dataset.i, 1); renderBatch(); }));
}
document.getElementById('batchBack').addEventListener('click', () => show('p-add', addNav));
document.getElementById('batchSave').addEventListener('click', async () => {
  for (const row of batchRows) {
    await saveItem({ id: 'it-' + Date.now() + Math.random().toString(36).slice(2, 6), status: 'active',
      name: row.name || '未命名', cat: row.cat, season: row.season, scene: row.scene,
      thick: '', price: parseFloat(row.price) || 0, color: row.color, tags: [], img: row.img });
  }
  toast(`已录入 ${batchRows.length} 件`);
  batchRows = []; renderBatch();
  show('p-wardrobe', wardrobeNav); refreshAll();
});

// --- 工坊：数据驱动 + 换装 ---
const car = document.getElementById('studioCar');
const sdots = document.getElementById('studioDots');
const NEED = ['上衣', '鞋', '包'];
const BOTTOM = ['下装', '裙装'];
function buildStudio(randomize) {
  const acts = activeItems();
  studioByCat = {};
  acts.forEach(i => { (studioByCat[i.cat] = studioByCat[i.cat] || []).push(i); });
  const cats = NEED.filter(c => studioByCat[c] && studioByCat[c].length);
  const bottomPool = BOTTOM.reduce((acc, c) => acc.concat(studioByCat[c] || []), []);
  const rule = wxRule(currentWx, currentScene);
  const score = (it, style) => scoreItem(it, rule, style) + (randomize ? Math.random() * 1.2 : 0);
  studioOutfits = [];
  for (let o = 0; o < 3; o++) {
    const style = STYLES[o] || STYLES[2];
    const set = { title: style.title, items: [], reason: rule.tip };
    cats.forEach(c => {
      const arr = studioByCat[c];
      let best = null, bestS = -1e9;
      arr.forEach(it => {
        const s = score(it, style);
        if (s > bestS) { bestS = s; best = it; }
      });
      if (best) set.items.push({ ...best, slot: c });
    });
    // 下半身：下装 / 裙装 二选一
    if (bottomPool.length) {
      let best = null, bestS = -1e9;
      bottomPool.forEach(it => {
        const s = score(it, style);
        if (s > bestS) { bestS = s; best = it; }
      });
      if (best) set.items.push({ ...best, slot: best.cat });
    }
    studioOutfits.push(set);
  }
  renderAllOutfits();
}
function renderAllOutfits() { renderHome(); renderStudio(); }

// ===== 明日穿搭：每晚按明日天气生成次日推荐 =====
const TM = {
  hour: store.get('wcol_tm_hour') || '20:00',
  scene: store.get('wcol_tm_scene') || '工作',
  enableNotify: store.parse('wcol_tm_notify', false),
  outfits: store.parse('wcol_tm_outfits', null),
  date: store.get('wcol_tm_date') || '',
  wx: store.parse('wcol_wx_tomorrow', null),
  doneKey: store.get('wcol_tm_done') || ''
};
function todayStr(d) {
  d = d || new Date();
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function tomorrowStr() {
  const d = new Date(); d.setDate(d.getDate() + 1); return todayStr(d);
}
function hourNow() {
  const d = new Date(); return d.getHours() + ':' + String(d.getMinutes()).padStart(2, '0');
}
function isEvening() {
  const [h, m] = TM.hour.split(':').map(Number);
  const now = new Date();
  return (now.getHours() * 60 + now.getMinutes()) >= (h * 60 + (m || 0));
}
function persistTomorrow() {
  store.set('wcol_tm_outfits', JSON.stringify(TM.outfits || []));
  store.set('wcol_tm_date', TM.date || '');
  store.set('wcol_tm_scene', TM.scene || '工作');
  store.set('wcol_tm_hour', TM.hour || '20:00');
  store.set('wcol_tm_notify', TM.enableNotify ? '1' : '0');
}
// 用指定天气构建 3 套明日搭配（与工坊同款规则，但基于明日预报）
function buildTomorrowOutfits(wx, scene, randomize) {
  const acts = activeItems();
  const byCat = {};
  acts.forEach(i => { (byCat[i.cat] = byCat[i.cat] || []).push(i); });
  const cats = NEED.filter(c => byCat[c] && byCat[c].length);
  const bottomPool = BOTTOM.reduce((acc, c) => acc.concat(byCat[c] || []), []);
  const rule = wxRule(wx, scene);
  const score = (it, style) => scoreItem(it, rule, style) + (randomize ? Math.random() * 1.2 : 0);
  const outfits = [];
  for (let o = 0; o < 3; o++) {
    const style = STYLES[o] || STYLES[2];
    const set = { title: style.title, items: [], reason: rule.tip };
    cats.forEach(c => {
      let best = null, bestS = -1e9;
      byCat[c].forEach(it => { const s = score(it, style); if (s > bestS) { bestS = s; best = it; } });
      if (best) set.items.push({ ...best, slot: c });
    });
    if (bottomPool.length) {
      let best = null, bestS = -1e9;
      bottomPool.forEach(it => { const s = score(it, style); if (s > bestS) { bestS = s; best = it; } });
      if (best) set.items.push({ ...best, slot: best.cat });
    }
    outfits.push(set);
  }
  return outfits;
}
async function generateTomorrow(opts) {
  opts = opts || {};
  if (!activeItems().length) { toast('请先到衣橱添加单品'); return null; }
  let wx = null;
  try {
    wx = await TM.getWx();
  } catch (e) {
    if (!opts.silent) toast('明日天气获取失败，暂用今日天气');
    wx = Object.assign({}, WX.cache || DEFAULT_WX);
  }
  TM.wx = wx;
  TM.outfits = buildTomorrowOutfits(wx, TM.scene, !!opts.randomize);
  TM.date = tomorrowStr();
  persistTomorrow();
  renderTomorrow();
  if (!opts.silent) toast('已生成明日穿搭');
  return TM.outfits;
}
TM.getWx = async function () {
  try { return await WX.getTomorrow(); }
  catch (e) { return Object.assign({}, WX.cache || DEFAULT_WX, { ts: Date.now() }); }
};
function renderTomorrow() {
  const sub = document.getElementById('tmSub');
  if (sub) sub.textContent = TM.date ? (TM.date + ' · 每晚 ' + TM.hour + ' 自动推荐') : '每晚自动按明日天气推荐';
  const wt = document.getElementById('tmWxTemp');
  const wd = document.getElementById('tmWxDesc');
  if (wt && wd) {
    if (TM.wx) {
      wt.textContent = TM.wx.temp + '°';
      wd.innerHTML = '明日 ' + (TM.wx.text || '') + ' · ' + (TM.wx.tempMin != null ? TM.wx.tempMin + '~' + TM.wx.tempMax + '°' : '') + '<br>' + (TM.date || '');
    } else {
      wt.textContent = '--°'; wd.textContent = '明日天气 · 点此设置城市';
    }
  }
  const box = document.getElementById('tmOotd');
  if (!box) return;
  if (!TM.outfits || !TM.outfits.length || TM.date !== tomorrowStr()) {
    box.innerHTML = '<div class="ootd"><div class="ootd-head"><div class="ootd-title">明日 OOTD</div></div><div style="font-size:12px;color:var(--muted);text-align:center;padding:24px 0;">' + (isEvening() ? '正在准备明日推荐…' : '每晚 ' + TM.hour + ' 后自动生成，也可点下方按钮立即生成') + '</div></div>';
    return;
  }
  const set = TM.outfits[0];
  box.innerHTML = '';
  const slide = document.createElement('div');
  // 明日卡复用工坊同款渲染，但 reason 用明日天气（临时覆盖 currentWx 展示）
  const savedWx = currentWx;
  currentWx = TM.wx || currentWx;
  renderOotd(slide, set, { swap: false });
  currentWx = savedWx;
  box.appendChild(slide);
  const more = document.createElement('div');
  more.className = 'hint'; more.textContent = '还有 ' + Math.max(0, TM.outfits.length - 1) + ' 套备选 · 到工坊可按当前天气换装';
  box.appendChild(more);
}
// 提醒（PWA 本地通知，需用户授权；无法后台定时，App 打开/回前台时到点触发）
async function notifyTomorrow() {
  if (!TM.enableNotify) return;
  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
  const key = 'wcol_tm_notified_' + todayStr();
  if (store.get(key)) return;
  try {
    new Notification('明日穿搭已备好 🌙', {
      body: '已按明日天气为你推荐 ' + (TM.date || '明天') + ' 的穿搭，打开「明日」查看。',
      icon: 'icon-192.png', tag: 'wardrobe-tomorrow'
    });
    store.set(key, '1');
  } catch (e) {}
}
// 晚间自动任务：到点后生成明日穿搭并提醒（每天一次）
async function nightlyCheck() {
  if (!isEvening()) return;
  const key = 'wcol_tm_done_' + todayStr();
  if (store.get(key) === '1' && TM.date === tomorrowStr() && TM.outfits) { await notifyTomorrow(); return; }
  await generateTomorrow({ silent: true });
  if (TM.outfits && TM.outfits.length) {
    store.set(key, '1');
    await notifyTomorrow();
  }
}
function renderStudio() {
  car.innerHTML = ''; sdots.innerHTML = '';
  if (studioOutfits.length === 0) {
    car.innerHTML = '<div class="slide"><div class="ootd"><div class="ootd-head"><div class="ootd-title">OOTD</div></div><div style="font-size:12px;color:var(--muted);text-align:center;padding:24px 0;">暂无单品，请先到衣橱添加</div></div></div>';
    return;
  }
  studioOutfits.forEach((set, si) => {
    const slide = document.createElement('div'); slide.className = 'slide';
    renderOotd(slide, set, { swap: true, slideIndex: si });
    car.appendChild(slide);
    const dot = document.createElement('span'); dot.className = 'dot' + (si === 0 ? ' on' : '');
    dot.onclick = () => car.scrollTo({ left: si * car.clientWidth, behavior: 'smooth' });
    sdots.appendChild(dot);
  });
}
car.addEventListener('scroll', () => {
  const i = Math.round(car.scrollLeft / car.clientWidth);
  sdots.querySelectorAll('.dot').forEach((d, k) => d.classList.toggle('on', k === i));
});
document.getElementById('studioGen').addEventListener('click', (e) => { e.stopPropagation(); buildStudio(true); toast('已重新生成搭配'); });
document.getElementById('studioSave').addEventListener('click', () => toast('搭配已保存'));

// --- 换装弹层 ---
const swapMask = document.getElementById('swapMask');
function openSwap(slide, index) {
  const it = studioOutfits[slide].items[index];
  swapCtx = { slide, index };
  document.getElementById('swapTitle').textContent = '换一件 · ' + it.slot;
  const list = document.getElementById('swapList'); list.innerHTML = '';
  const pool = (studioByCat[it.slot] || []).filter(x => x.id !== it.id);
  if (pool.length === 0) { list.innerHTML = '<div class="empty">该分类没有其他单品</div>'; }
  pool.forEach(x => {
    const row = document.createElement('div'); row.className = 'swap-item';
    const th = document.createElement('div'); th.className = 'swap-thumb';
    if (x.img) th.style.backgroundImage = `url(${x.img})`; else th.style.background = x.color;
    const nm = document.createElement('div'); nm.className = 'swap-name'; nm.textContent = x.name + ' · ' + fmtPrice(x.price);
    row.appendChild(th); row.appendChild(nm);
    row.onclick = () => {
      studioOutfits[slide].items[index] = { ...x, slot: it.slot };
      renderAllOutfits(); closeSwap(); toast('已替换');
    };
    list.appendChild(row);
  });
  swapMask.classList.add('show');
}
function closeSwap() { swapMask.classList.remove('show'); swapCtx = null; }
document.getElementById('swapClose').addEventListener('click', closeSwap);
swapMask.addEventListener('click', e => { if (e.target === swapMask) closeSwap(); });

// --- 单品放大查看 ---
const zoomMask = document.getElementById('zoomMask');
let zoomSwapCb = null;
function openZoom(it, swapCb) {
  zoomSwapCb = swapCb || null;
  const zi = document.getElementById('zoomImg');
  zi.style.cssText = it.img ? `background-image:url(${it.img})` : `background:${it.color || '#eee'}`;
  zi.innerHTML = it.img ? '' : (CAT_EMOJI[it.cat] || '🧷');
  document.getElementById('zoomName').textContent = it.name || '';
  document.getElementById('zoomMeta').innerHTML =
    (it.cat || '') + (it.season ? ' · ' + it.season : '') + (it.scene ? ' · ' + it.scene : '') + (it.thick && it.thick !== '-' ? ' · ' + it.thick : '');
  document.getElementById('zoomPrice').textContent = fmtPrice(it.price);
  document.getElementById('zoomSwap').style.display = zoomSwapCb ? '' : 'none';
  zoomMask.classList.add('show');
}
function closeZoom() { zoomMask.classList.remove('show'); zoomSwapCb = null; }
document.getElementById('zoomClose').addEventListener('click', closeZoom);
document.getElementById('zoomDone').addEventListener('click', closeZoom);
document.getElementById('zoomSwap').addEventListener('click', () => { const cb = zoomSwapCb; closeZoom(); if (cb) cb(); });
zoomMask.addEventListener('click', e => { if (e.target === zoomMask) closeZoom(); });

// --- 日历 选中（持久化）---
const calSel = new Set(store.parse('wcol_cal', []));
function applyCal() {
  document.querySelectorAll('#calGrid .day').forEach(d => {
    if (d.classList.contains('emp')) return;
    d.classList.toggle('sel', calSel.has(d.textContent));
  });
}
applyCal();
document.querySelectorAll('#calGrid .day').forEach(d => {
  if (d.classList.contains('emp')) return;
  d.addEventListener('click', () => {
    const n = d.textContent;
    if (calSel.has(n)) calSel.delete(n); else calSel.add(n);
    store.set('wcol_cal', JSON.stringify([...calSel])); applyCal();
  });
});

// --- 天气 UI：渲染 + 设置 + 活动切换 ---
function wxEmoji(icon) {
  const c = String(icon || '');
  if (c === '100' || c === '150') return '☀️';
  if (c === '104') return '☁️';
  if (/^30|^31/.test(c)) return '🌧️';
  if (/^40/.test(c)) return '❄️';
  return '⛅';
}
function renderWeather() {
  const rule = wxRule(currentWx, currentScene);
  const ht = document.getElementById('wxTemp');
  const hd = document.getElementById('wxDesc');
  if (ht) ht.textContent = (currentWx.temp != null ? currentWx.temp + '°' : '--°');
  if (hd) hd.innerHTML = (currentWx.text || '') + ' · 体感' + (currentWx.feels || '—') + '°<br>' + rule.tip;
  const st = document.getElementById('studioWx');
  const sd = document.getElementById('studioWxD');
  if (st) st.textContent = wxEmoji(currentWx.icon) + ' ' + (currentWx.temp != null ? currentWx.temp + '°' : '--°') + ' ' + (currentWx.text || '') + ' · ' + currentScene;
  if (sd) sd.textContent = rule.tip;
}
function openWxSetting() {
  document.getElementById('wxCity').value = WX.city;
  document.getElementById('wxMask').classList.add('show');
}
function closeWxSetting() { document.getElementById('wxMask').classList.remove('show'); }
document.getElementById('wxClose').addEventListener('click', closeWxSetting);
document.getElementById('wxMask').addEventListener('click', e => { if (e.target.id === 'wxMask') closeWxSetting(); });
document.getElementById('wxSave').addEventListener('click', async () => {
  const city = document.getElementById('wxCity').value.trim();
  WX.save('', '', city);
  closeWxSetting();
  toast('正在获取天气…');
  await loadWeather(true);
});
// 首页活动切换
document.querySelectorAll('#homeChips .chip').forEach(c => {
  c.addEventListener('click', () => {
    document.querySelectorAll('#homeChips .chip').forEach(x => x.classList.remove('on'));
    c.classList.add('on');
    currentScene = c.textContent;
    renderWeather(); buildStudio(false);
  });
});
// 天气卡片点击 → 打开设置
document.getElementById('homeWx').addEventListener('click', openWxSetting);
document.getElementById('studioWxBox').addEventListener('click', openWxSetting);

async function loadWeather(force) {
  try {
    const d = await WX.get(force);
    currentWx = d;
  } catch (e) {
    toast('天气获取失败，将使用默认天气');
  }
  renderWeather();
  buildStudio(false);
}

// --- 明日穿搭：UI 事件 ---
document.getElementById('tmHour').value = TM.hour;
document.getElementById('tmHour').addEventListener('change', e => {
  TM.hour = e.target.value || '20:00'; persistTomorrow();
  renderTomorrow(); toast('提醒时间已设为每晚 ' + TM.hour);
});
document.getElementById('tmWxBox').addEventListener('click', openWxSetting);
document.getElementById('tmGen').addEventListener('click', () => generateTomorrow({}));
document.getElementById('tmNotify').addEventListener('click', async () => {
  if (typeof Notification === 'undefined') { toast('此浏览器不支持通知'); return; }
  if (Notification.permission === 'granted') {
    TM.enableNotify = !TM.enableNotify; persistTomorrow();
    document.getElementById('tmNotify').textContent = TM.enableNotify ? '关闭提醒' : '开启提醒';
    toast(TM.enableNotify ? '已开启每晚提醒（需保持 App 打开）' : '已关闭提醒');
  } else {
    const p = await Notification.requestPermission();
    if (p === 'granted') {
      TM.enableNotify = true; persistTomorrow();
      document.getElementById('tmNotify').textContent = '关闭提醒';
      toast('已开启每晚提醒（需保持 App 打开）');
    } else toast('未获得通知权限');
  }
});
document.getElementById('tmNotify').textContent = TM.enableNotify ? '关闭提醒' : '开启提醒';
document.querySelectorAll('#tmChips .chip').forEach(c => {
  c.addEventListener('click', () => {
    document.querySelectorAll('#tmChips .chip').forEach(x => x.classList.remove('on'));
    c.classList.add('on');
    TM.scene = c.textContent; persistTomorrow();
    if (TM.outfits && TM.outfits.length) { TM.outfits = buildTomorrowOutfits(TM.wx, TM.scene, false); persistTomorrow(); renderTomorrow(); }
  });
});
// 同步已保存的场景到界面
document.querySelectorAll('#tmChips .chip').forEach(c => c.classList.toggle('on', c.textContent === TM.scene));

// 晚间定时任务：启动检查一次；App 开着时每分钟检查；回到前台再检查
setTimeout(() => nightlyCheck(), 1500);
setInterval(() => nightlyCheck(), 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) nightlyCheck(); });

// =====================================================================
// 身材档案：身高 / 体重 / 三围 + 我的照片（全部本地存储）
// =====================================================================
let BODY = store.parse('wcol_body', { height:'', weight:'', bust:'', waist:'', hip:'', photo:null });
function persistBody(){ store.set('wcol_body', JSON.stringify(BODY)); }
function bmiOf(b){
  const h = parseFloat(b.height)/100, w = parseFloat(b.weight);
  if (!(h>0 && w>0)) return null;
  return Math.round(w/(h*h)*10)/10;
}
function bodyTypeOf(bmi){
  if (bmi==null) return '未填写身高体重';
  if (bmi < 18.5) return '偏瘦';
  if (bmi < 24) return '正常';
  if (bmi < 28) return '偏胖';
  return '肥胖';
}
// 供推荐使用的穿衣建议（粗略，不涉及真实试衣）
function bodyAdvice(){
  const bmi = bmiOf(BODY), t = bodyTypeOf(bmi);
  if (bmi==null) return '';
  if (t==='偏瘦') return '体型偏瘦，可多选有层次/宽松版型，避免过于紧身';
  if (t==='偏胖') return '体型偏胖，建议选修身利落版型、深色系更显瘦';
  if (t==='肥胖') return '建议选宽松垂坠面料、避免紧身与横向膨胀元素';
  const w = parseFloat(BODY.waist), hp = parseFloat(BODY.hip);
  if (w>0 && hp>0 && hp-w>25) return '腰臀比明显，可强调腰线、上短下长';
  return '体型匀称，版型选择空间较大';
}
function renderBodyPanel(){
  document.getElementById('b-height').value = BODY.height || '';
  document.getElementById('b-weight').value = BODY.weight || '';
  document.getElementById('b-bust').value   = BODY.bust || '';
  document.getElementById('b-waist').value  = BODY.waist || '';
  document.getElementById('b-hip').value    = BODY.hip || '';
  document.getElementById('b-photoState').textContent = BODY.photo ? '已上传 ✓' : '未上传';
  const bmi = bmiOf(BODY), t = bodyTypeOf(bmi);
  const wh = (parseFloat(BODY.waist)>0 && parseFloat(BODY.height)>0)
    ? Math.round(parseFloat(BODY.waist)/parseFloat(BODY.height)*1000)/10 : null;
  const lines = [
    'BMI：<b>' + (bmi!=null ? bmi : '—') + '</b>　体型：<b>' + t + '</b>',
    '腰高比：<b>' + (wh!=null ? wh : '—') + (wh!=null ? (wh<0.5?'（较理想）':'（偏高，注意腰线）') : '') + '</b>',
    '三围：' + ([BODY.bust,BODY.waist,BODY.hip].filter(x=>x).join(' / ') || '未填'),
    '穿衣建议：' + bodyAdvice()
  ];
  document.getElementById('b-summary').innerHTML = lines.join('<br>');
}
document.getElementById('b-save').addEventListener('click', async () => {
  BODY = {
    height: document.getElementById('b-height').value.trim(),
    weight: document.getElementById('b-weight').value.trim(),
    bust:   document.getElementById('b-bust').value.trim(),
    waist:  document.getElementById('b-waist').value.trim(),
    hip:    document.getElementById('b-hip').value.trim(),
    photo:  BODY.photo
  };
  persistBody(); renderBodyPanel();
  // 让已生成的穿搭理由带上体型建议
  if (TM.outfits && TM.outfits.length) { TM.outfits.forEach(s => s.reason = baseAdviceOf(s) ); persistTomorrow(); renderTomorrow(); }
  toast('身材档案已保存');
});
// 我的照片上传（压缩后本地保存，用于穿搭卡剪影）
const bPhotoInput = document.getElementById('b-photoInput');
document.getElementById('b-photoBtn').addEventListener('click', () => bPhotoInput.click());
bPhotoInput.addEventListener('change', async () => {
  const f = bPhotoInput.files && bPhotoInput.files[0];
  if (!f) return;
  toast('正在处理照片…');
  const raw = await new Promise(r => { const rd = new FileReader(); rd.onload = () => r(rd.result); rd.onerror = () => r(null); rd.readAsDataURL(f); });
  if (!raw) return;
  BODY.photo = await compressImage(raw, 700, 0.8);
  persistBody(); renderBodyPanel();
  toast('照片已保存，穿搭卡将显示你的剪影');
});
// 记录无身材建议时的原始理由，避免重复拼接
function baseAdviceOf(set){
  const a = bodyAdvice();
  const r = set.reason || '';
  if (!a) return r.replace(/　·　.*体型.*$/, '');
  return r.indexOf(a) >= 0 ? r : (r.replace(/　·　.*体型.*$/, '') + '　·　' + a);
}

// =====================================================================
// 自动抠图：@imgly/background-removal（浏览器本地运行，免 Key，照片不上传）
// 首次使用从 CDN 下载约 40MB 模型并缓存；离线复用，无需 API Key。
// 注意：该库为 AGPL 许可，商用需自行评估；个人分享使用无碍。
// =====================================================================
let removeBgFn = null;
async function ensureRemoveBg(){
  if (removeBgFn) return removeBgFn;
  const tip = document.getElementById('cutoutTip');
  tip.style.display = 'block';
  tip.textContent = '正在加载抠图模型（首次约 40MB，之后离线可用）…';
  try {
    const mod = await import('https://cdn.jsdelivr.net/npm/@imgly/background-removal@1.7.0/+esm');
    removeBgFn = mod.removeBackground || mod.default;
    tip.textContent = '模型已就绪';
    setTimeout(() => { tip.style.display = 'none'; }, 1500);
    return removeBgFn;
  } catch (e) {
    tip.textContent = '抠图模型加载失败：' + (e && e.message ? e.message : e) + '（需联网首次加载）';
    throw e;
  }
}
// 把本地图片 dataURL 抠成透明 PNG；失败时回退原图
async function cutoutDataUrl(dataUrl){
  const fn = await ensureRemoveBg();
  // dataURL → Blob
  const blob = await (await fetch(dataUrl)).blob();
  const out = await fn(blob, { model: 'small', output: { format: 'image/png', quality: 0.9 } });
  return await new Promise(res => {
    const rd = new FileReader(); rd.onload = () => res(rd.result); rd.onerror = () => res(dataUrl); rd.readAsDataURL(out);
  });
}
document.getElementById('capCutout').addEventListener('click', async () => {
  if (!captureImg) { toast('请先选择或拍摄一张衣服照片'); return; }
  if (captureImg.indexOf('data:image/png') === 0 && captureImg.length > 200000) { toast('这张图可能已经抠过图了'); return; }
  toast('正在抠图，请稍候…');
  try {
    const r = await cutoutDataUrl(captureImg);
    captureImg = r;
    const im = capture.querySelector('img'); if (im) im.src = captureImg;
    toast('抠图完成（透明背景）');
  } catch (e) { toast('抠图失败，请检查网络后重试'); }
});

// 穿搭卡：把默认剪影换成用户上传的照片
const _origRenderOotd = renderOotd;
renderOotd = function(container, set, opts){
  _origRenderOotd(container, set, opts);
  if (BODY.photo) {
    const modelBox = container.querySelector('.ootd-model');
    if (modelBox) {
      const sil = modelBox.querySelector('.sil'); if (sil) sil.style.display = 'none';
      const img = document.createElement('img');
      img.className = 'my-model'; img.src = BODY.photo; img.alt = '我的剪影';
      modelBox.insertBefore(img, modelBox.firstChild);
    }
  }
};
// 明日/今日穿搭理由带上体型建议
function decorateReasons(){
  if (TM.outfits && TM.outfits.length) TM.outfits.forEach(s => { s.reason = baseAdviceOf(s); });
}

// --- 动态日期：今天 / 日历，随系统日期每天更新 ---
const WD = ['日','一','二','三','四','五','六'];
function fmtCN(d){ return (d.getMonth()+1)+'月'+d.getDate()+'日 周'+WD[d.getDay()]; }
function renderTodayDate(){
  const el = document.getElementById('homeDate');
  if (el) el.textContent = fmtCN(new Date()) + ' · 自动推荐';
}
let calCursor = new Date(); calCursor.setDate(1);
function renderCalendar(){
  const y = calCursor.getFullYear(), m = calCursor.getMonth();
  const label = y+'年'+(m+1)+'月';
  const sub = document.getElementById('calSub'); if (sub) sub.textContent = label;
  const mon = document.getElementById('calMonth'); if (mon) mon.textContent = label;
  const grid = document.getElementById('calGrid'); if (!grid) return;
  const firstDow = (new Date(y,m,1).getDay()+6)%7; // 周一=0
  const days = new Date(y,m+1,0).getDate();
  const t = new Date();
  const isCurMonth = (t.getFullYear()===y && t.getMonth()===m);
  let html = '';
  for (let i=0;i<firstDow;i++) html += '<div class="day emp"></div>';
  for (let d=1; d<=days; d++){
    const cls = ['day'];
    if (isCurMonth && d===t.getDate()) cls.push('today');
    const key = y+'-'+String(m+1).padStart(2,'0')+'-'+String(d).padStart(2,'0');
    const rec = store.parse('wcol_save_'+key, null);
    if (rec) cls.push('saved');
    html += '<div class="'+cls.join(' ')+'" data-day="'+d+'" data-key="'+key+'">'+d+(rec?'<span class="thumb"></span>':'')+'</div>';
  }
  grid.innerHTML = html;
  grid.querySelectorAll('.day[data-key]').forEach(cell => {
    cell.addEventListener('click', () => showCalDetail(cell.dataset.key, +cell.dataset.day));
  });
  const nav = document.getElementById('calNav');
  if (nav && !nav.dataset.ready){
    nav.dataset.ready = '1';
    nav.innerHTML = '<span id="calPrev" style="cursor:pointer;padding:0 6px;">‹</span> 本月 <span id="calNext" style="cursor:pointer;padding:0 6px;">›</span>';
    document.getElementById('calPrev').onclick = () => { calCursor.setMonth(calCursor.getMonth()-1); renderCalendar(); };
    document.getElementById('calNext').onclick = () => { calCursor.setMonth(calCursor.getMonth()+1); renderCalendar(); };
  }
  // 标题默认显示今天
  const todayKey = todayStr();
  showCalDetail(todayKey, t.getDate());
}
function showCalDetail(key, day){
  const title = document.getElementById('calDetailTitle');
  const box = document.getElementById('calDetail');
  if (!title || !box) return;
  const [y,m] = key.split('-');
  title.textContent = (+m)+'月'+day+'日 · 已搭配';
  const rec = store.parse('wcol_save_'+key, null);
  if (rec && rec.items && rec.items.length){
    box.innerHTML = rec.items.map(it => '<div class="strip" style="margin:4px;"><div class="nm" style="font-size:13px;">'+(it.name||'单品')+'</div><div class="meta">'+(it.scene||'')+(it.temp?(' · '+it.temp):'')+'</div></div>').join('');
  } else {
    box.innerHTML = '<div class="strip" style="margin:4px;"><div class="nm" style="font-size:12px;color:var(--muted);">这一天还没有保存搭配。到「今日 / 明日」点保存后会记录到这里。</div></div>';
  }
}

// --- 启动 ---
refreshAll();
renderWeather();
loadWeather(false);
renderTomorrow();
renderBodyPanel();
decorateReasons();
renderTodayDate();
renderCalendar();
// 身材档案快捷入口（今日页顶部）
const bodyEntry = document.getElementById('bodyEntry');
if (bodyEntry) bodyEntry.addEventListener('click', () => {
  const nav = document.querySelector('.nav a[data-target="p-body"]');
  show('p-body', nav);
});
// 跨天时自动刷新日期（每 60 秒比对一次）
let _lastDay = new Date().getDate();
setInterval(() => {
  const d = new Date();
  if (d.getDate() !== _lastDay){ _lastDay = d.getDate(); renderTodayDate(); renderCalendar(); }
}, 60*1000);
