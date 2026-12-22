(function () {
  const STORAGE_KEY = 'dk_mobile_dashboard_state_v1';
  const ENSO_CIRCUMFERENCE = 2 * Math.PI * 29;
  const POMO_CIRCUMFERENCE = 2 * Math.PI * 78;
  const BASE_TITLE = 'DK 的 Mobile Dashboard';

  const TEXTURE_MODES = [
    { id: 'washi', label: '和紙' },
    { id: 'linen', label: '亞麻' },
    { id: 'sand', label: '砂紋' }
  ];

  const PRESET_QUOTES = [
    { text: '把此刻的事做好，心便安定了。', author: '靜心筆記' },
    { text: '行到水窮處，坐看雲起時。', author: '王維' },
    { text: '一念放下，萬般自在；慢一點，反而更快。', author: '日常修行' },
    { text: '好好吃飯，好好呼吸，今日便值得感謝。', author: '生活禪' },
    { text: '不急不徐，在自己的節奏裡完成每一件小事。', author: '今日提醒' }
  ];

  function getTodayKey() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function normalizeTexture(val) {
    return TEXTURE_MODES.some(t => t.id === val) ? val : 'washi';
  }

  function normalizeTheme(val) {
    return ['auto', 'light', 'dark'].includes(val) ? val : 'auto';
  }

  function createDefaultWifePhoto() {
    return {
      dataUrl: '',
      caption: '心安之處 · My Favorite Person',
      position: 'center',
      useAsBackdrop: false
    };
  }

  function normalizeWifePhoto(rawPhoto) {
    const def = createDefaultWifePhoto();
    if (!rawPhoto || typeof rawPhoto !== 'object') return def;
    const pos = ['top', 'center', 'bottom'].includes(rawPhoto.position) ? rawPhoto.position : 'center';
    return {
      dataUrl: typeof rawPhoto.dataUrl === 'string' ? rawPhoto.dataUrl : '',
      caption: typeof rawPhoto.caption === 'string' && rawPhoto.caption.trim() ? rawPhoto.caption : def.caption,
      position: pos,
      useAsBackdrop: Boolean(rawPhoto.useAsBackdrop)
    };
  }

  function createDefaultPomodoro() {
    return {
      mode: 'focus',
      durations: { focus: 25, short: 5, long: 15 },
      sound: true,
      completedToday: 0,
      completedDate: getTodayKey(),
      linkedTaskId: ''
    };
  }

  function normalizePomodoro(rawPomo) {
    const def = createDefaultPomodoro();
    if (!rawPomo || typeof rawPomo !== 'object') return def;
    const today = getTodayKey();
    const durations = {
      focus: Math.min(90, Math.max(1, Number(rawPomo.durations && rawPomo.durations.focus) || def.durations.focus)),
      short: Math.min(45, Math.max(1, Number(rawPomo.durations && rawPomo.durations.short) || def.durations.short)),
      long: Math.min(60, Math.max(1, Number(rawPomo.durations && rawPomo.durations.long) || def.durations.long))
    };
    const mode = ['focus', 'short', 'long'].includes(rawPomo.mode) ? rawPomo.mode : 'focus';
    const isSameDay = rawPomo.completedDate === today;
    return {
      mode,
      durations,
      sound: typeof rawPomo.sound === 'boolean' ? rawPomo.sound : true,
      completedToday: isSameDay ? Math.max(0, Number(rawPomo.completedToday) || 0) : 0,
      completedDate: today,
      linkedTaskId: typeof rawPomo.linkedTaskId === 'string' ? rawPomo.linkedTaskId : ''
    };
  }

  function createDefaultState() {
    return {
      clock24h: true,
      theme: 'auto',
      texture: 'washi',
      activeView: 'overview',
      activeListTab: 'work',
      hideTodayDone: false,
      wifePhoto: createDefaultWifePhoto(),
      quote: {
        text: '把此刻的事做好，心便安定了。',
        author: '靜心筆記'
      },
      pomodoro: createDefaultPomodoro(),
      tasks: [
        { id: 't1', title: '專注完成本週核心報告與回覆訊息', category: 'work', inToday: true, done: false },
        { id: 't2', title: '梳理今日會議重點與優先順序', category: 'work', inToday: true, done: true },
        { id: 't3', title: '買新鮮蔬果、燕麥奶與茶葉', category: 'home', inToday: true, done: false },
        { id: 't4', title: '午後散步十五分鐘並多喝溫水', category: 'today', inToday: true, done: false },
        { id: 't5', title: '歸檔本週專案資料夾與清出桌面留白', category: 'work', inToday: false, done: false },
        { id: 't6', title: '更換床單並整理陽台植栽', category: 'home', inToday: false, done: false },
        { id: 't7', title: '處理本月水電與網路帳單', category: 'home', inToday: false, done: false }
      ],
      foods: [
        { id: 'f1', slot: '午餐', name: '炙烤鮭魚茶泡飯＋胡麻菠菜', note: '清淡暖胃，少油少鹽', eaten: false },
        { id: 'f2', slot: '下午茶', name: '現沖焙茶＋原味核桃幾顆', note: '三點半小憩一下', eaten: false },
        { id: 'f3', slot: '晚餐', name: '慢燉山藥雞湯＋糙米飯', note: '晚上吃得溫熱舒心', eaten: false },
        { id: 'f4', slot: '早餐', name: '無糖豆漿＋烤地瓜與水煮蛋', note: '晨間元氣', eaten: true }
      ]
    };
  }

  let state = loadState();
  let editingTaskId = null;
  let toastTimer = null;
  let breathTimers = [];
  let breathActive = false;
  let deferredInstallPrompt = null;

  // Pomodoro runtime state
  let pomoRunning = false;
  let pomoEndTime = null;
  let pomoRemainingMs = state.pomodoro.durations[state.pomodoro.mode] * 60 * 1000;
  let pomoTicker = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      const parsed = JSON.parse(raw);
      const defaults = createDefaultState();
      return {
        ...defaults,
        ...parsed,
        theme: normalizeTheme(parsed.theme),
        texture: normalizeTexture(parsed.texture),
        wifePhoto: normalizeWifePhoto(parsed.wifePhoto),
        quote: parsed.quote && typeof parsed.quote.text === 'string' ? parsed.quote : defaults.quote,
        pomodoro: normalizePomodoro(parsed.pomodoro),
        tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
        foods: Array.isArray(parsed.foods) ? parsed.foods : defaults.foods
      };
    } catch (err) {
      return createDefaultState();
    }
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (err) {
      // Ignore storage quota errors gracefully
    }
  }

  function uid(prefix) {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2000);
  }

  // ---- Theme & Texture ----
  function getEffectiveTheme() {
    if (state.theme === 'light' || state.theme === 'dark') return state.theme;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function renderTheme() {
    const root = document.documentElement;
    if (state.theme === 'auto') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', state.theme);

    const eff = getEffectiveTheme();
    document.getElementById('toggle-theme-btn').textContent = eff === 'dark' ? '夜' : '日';
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) metaTheme.setAttribute('content', eff === 'dark' ? '#171614' : '#f4f1ea');
  }

  function renderTexture() {
    const texId = normalizeTexture(state.texture);
    document.body.dataset.texture = texId;
    const meta = TEXTURE_MODES.find(t => t.id === texId) || TEXTURE_MODES[0];
    document.getElementById('cycle-texture-btn').textContent = meta.label;
  }

  // ---- Clock & Date ----
  const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'];

  function updateClock() {
    const now = new Date();
    const year = now.getFullYear();
    const month = now.getMonth() + 1;
    const day = now.getDate();
    const weekday = WEEKDAYS[now.getDay()];

    const hours = now.getHours();
    const minutes = String(now.getMinutes()).padStart(2, '0');
    const seconds = String(now.getSeconds()).padStart(2, '0');

    let greeting = '暮色靜好 · 晚安';
    let note = '收斂心神，準備安歇';
    if (hours >= 5 && hours < 11) {
      greeting = '晨光微明 · 早安';
      note = '一日之始，從容啟程';
    } else if (hours >= 11 && hours < 14) {
      greeting = '日正當中 · 午安';
      note = '小憩片刻，細品午膳';
    } else if (hours >= 14 && hours < 18) {
      greeting = '午後微風 · 安好';
      note = '專注當下，不疾不徐';
    } else if (hours >= 18 && hours < 22) {
      greeting = '暮色漸濃 · 晚安';
      note = '放下繁忙，回到生活';
    } else {
      greeting = '夜靜心安 · 夜深了';
      note = '萬籟俱寂，早些歇息';
    }

    const ampmEl = document.getElementById('ampm-display');
    if (state.clock24h) {
      document.getElementById('time-display').textContent = String(hours).padStart(2, '0') + ':' + minutes;
      ampmEl.classList.add('hidden');
      document.getElementById('toggle-clock-format').textContent = '24H';
    } else {
      const period = hours >= 12 ? 'PM' : 'AM';
      const h12 = hours % 12 || 12;
      document.getElementById('time-display').textContent = String(h12).padStart(2, '0') + ':' + minutes;
      ampmEl.textContent = period;
      ampmEl.classList.remove('hidden');
      document.getElementById('toggle-clock-format').textContent = '12H';
    }

    document.getElementById('seconds-display').textContent = ':' + seconds;
    document.getElementById('greeting-text').textContent = greeting;
    document.getElementById('zen-day-note').textContent = note;
    document.getElementById('date-display').textContent = `${year}年${month}月${day}日 · ${weekday}`;
  }

  // ---- Wife Photo Frame ----
  function renderWifePhoto() {
    const photo = state.wifePhoto;
    const emptyView = document.getElementById('photo-empty-view');
    const filledView = document.getElementById('photo-filled-view');
    const imgEl = document.getElementById('wife-photo-img');
    const captionBtn = document.getElementById('photo-caption-display');
    const posBtn = document.getElementById('photo-pos-btn');
    const backdropBtn = document.getElementById('photo-backdrop-btn');
    const ambientBg = document.getElementById('photo-ambient-bg');

    if (photo.dataUrl) {
      emptyView.classList.add('hidden');
      filledView.classList.remove('hidden');
      if (imgEl.src !== photo.dataUrl) imgEl.src = photo.dataUrl;

      const posMap = { top: '50% 18%', center: '50% 50%', bottom: '50% 82%' };
      const posLabelMap = { top: '靠上', center: '置中', bottom: '靠下' };
      imgEl.style.objectPosition = posMap[photo.position] || '50% 50%';
      posBtn.textContent = posLabelMap[photo.position] || '置中';
      captionBtn.textContent = photo.caption || '心安之處';

      if (photo.useAsBackdrop) {
        ambientBg.style.backgroundImage = `url("${photo.dataUrl}")`;
        document.body.classList.add('has-photo-backdrop');
        backdropBtn.classList.add('pill-btn--active');
      } else {
        ambientBg.style.backgroundImage = '';
        document.body.classList.remove('has-photo-backdrop');
        backdropBtn.classList.remove('pill-btn--active');
      }
    } else {
      emptyView.classList.remove('hidden');
      filledView.classList.add('hidden');
      imgEl.removeAttribute('src');
      ambientBg.style.backgroundImage = '';
      document.body.classList.remove('has-photo-backdrop');
    }
  }

  function compressAndSaveWifePhoto(file) {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxDim = 960;
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        state.wifePhoto.dataUrl = canvas.toDataURL('image/jpeg', 0.84);
        saveState();
        renderWifePhoto();
        showToast('已放上老婆的照片');
      };
      img.onerror = () => showToast('無法讀取此圖片檔案');
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  }

  // ---- Daily Quote ----
  function renderQuote() {
    document.getElementById('quote-text').textContent = state.quote.text || '點擊此處，寫下今日留給自己的話。';
    document.getElementById('quote-author').textContent = state.quote.author ? `— ${state.quote.author}` : '';
  }

  function openQuoteEditor() {
    document.getElementById('quote-display-view').classList.add('hidden');
    document.getElementById('quote-view-actions').classList.add('hidden');
    document.getElementById('quote-edit-form').classList.remove('hidden');
    const input = document.getElementById('quote-input');
    const authorInput = document.getElementById('quote-author-input');
    input.value = state.quote.text || '';
    authorInput.value = state.quote.author || '';
    input.focus();
    input.setSelectionRange(input.value.length, input.value.length);
  }

  function closeQuoteEditor() {
    document.getElementById('quote-edit-form').classList.add('hidden');
    document.getElementById('quote-display-view').classList.remove('hidden');
    document.getElementById('quote-view-actions').classList.remove('hidden');
  }

  // ---- Pomodoro Timer ----
  function playZenChime() {
    if (!state.pomodoro.sound) return;
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const now = ctx.currentTime;
      [396, 594].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now);
        const peak = i === 0 ? 0.14 : 0.05;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.08);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 2.4);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 2.45);
      });
      setTimeout(() => {
        if (ctx.state !== 'closed') ctx.close();
      }, 2600);
    } catch (err) {
      // Ignore audio errors
    }
  }

  function formatPomoTime(ms) {
    const totalSec = Math.max(0, Math.ceil(ms / 1000));
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }

  function getPomoModeMeta(mode) {
    if (mode === 'short') return { name: '短休', idleCaption: '短暫歇息', runCaption: '舒緩片刻中', startBtn: '開始短休' };
    if (mode === 'long') return { name: '長休', idleCaption: '深層放鬆', runCaption: '靜心長休中', startBtn: '開始長休' };
    return { name: '專注', idleCaption: '準備專注', runCaption: '靜心專注中', startBtn: '開始專注' };
  }

  function syncPomodoroDate() {
    const today = getTodayKey();
    if (state.pomodoro.completedDate !== today) {
      state.pomodoro.completedDate = today;
      state.pomodoro.completedToday = 0;
      saveState();
    }
  }

  function renderPomodoro() {
    syncPomodoroDate();
    const pomo = state.pomodoro;
    const mode = pomo.mode;
    const meta = getPomoModeMeta(mode);
    const totalMs = pomo.durations[mode] * 60 * 1000;
    const clampedMs = Math.max(0, Math.min(totalMs, pomoRemainingMs));
    const timeStr = formatPomoTime(clampedMs);

    document.getElementById('pomo-today-count').textContent = `今日 ${pomo.completedToday} 顆`;
    document.getElementById('pomo-sound-btn').textContent = pomo.sound ? '鐘聲 開' : '鐘聲 關';
    document.getElementById('pomo-label-focus').textContent = `${pomo.durations.focus}m`;
    document.getElementById('pomo-label-short').textContent = `${pomo.durations.short}m`;
    document.getElementById('pomo-label-long').textContent = `${pomo.durations.long}m`;

    document.querySelectorAll('.pomo-mode-tab').forEach(tab => {
      const isActive = tab.dataset.pomoMode === mode;
      tab.setAttribute('aria-selected', isActive ? 'true' : 'false');
      tab.classList.toggle('is-active', isActive);
    });

    document.getElementById('pomo-time-display').textContent = timeStr;
    const isPausedMidway = !pomoRunning && clampedMs < totalMs && clampedMs > 0;
    document.getElementById('pomo-phase-caption').textContent = pomoRunning
      ? meta.runCaption
      : (isPausedMidway ? '暫停片刻' : meta.idleCaption);

    const ratio = totalMs > 0 ? clampedMs / totalMs : 0;
    const maxArc = POMO_CIRCUMFERENCE * 0.955;
    const arc = document.getElementById('pomo-progress-arc');
    arc.style.strokeDasharray = `${POMO_CIRCUMFERENCE}`;
    arc.style.strokeDashoffset = `${POMO_CIRCUMFERENCE - maxArc * ratio}`;

    const cycleFilled = pomo.completedToday === 0 ? 0 : ((pomo.completedToday - 1) % 4) + 1;
    document.querySelectorAll('#pomo-cycle-pips .pomo-pip').forEach((pip, idx) => {
      pip.style.backgroundColor = idx < cycleFilled
        ? 'var(--foreground)'
        : 'color-mix(in srgb, var(--foreground) 18%, transparent)';
    });

    document.getElementById('pomo-duration-controls').classList.toggle('is-disabled', pomoRunning);

    const toggleBtn = document.getElementById('pomo-toggle-btn');
    if (pomoRunning) toggleBtn.textContent = '暫停';
    else if (isPausedMidway) toggleBtn.textContent = '繼續';
    else toggleBtn.textContent = meta.startBtn;

    const selectEl = document.getElementById('pomo-task-select');
    const openTodayTasks = state.tasks.filter(t => (t.inToday || t.category === 'today') && !t.done);
    const validLinked = openTodayTasks.some(t => t.id === pomo.linkedTaskId) ? pomo.linkedTaskId : '';
    if (validLinked !== pomo.linkedTaskId) pomo.linkedTaskId = validLinked;
    const taskSig = validLinked + '|' + openTodayTasks.map(t => `${t.id}:${t.title}`).join('\u0001');
    if (selectEl.dataset.sig !== taskSig) {
      selectEl.dataset.sig = taskSig;
      selectEl.innerHTML = `<option value="">專注項目：自由靜心專注</option>` +
        openTodayTasks.map(t => `<option value="${t.id}" ${t.id === pomo.linkedTaskId ? 'selected' : ''}>專注：${escapeHtml(t.title)}</option>`).join('');
    }

    document.title = pomoRunning ? `${timeStr} · ${meta.name} — ${BASE_TITLE}` : BASE_TITLE;
  }

  function stopPomoTicker() {
    if (pomoTicker) {
      clearInterval(pomoTicker);
      pomoTicker = null;
    }
    pomoRunning = false;
    pomoEndTime = null;
  }

  function finishPomodoroPhase(skipped) {
    stopPomoTicker();
    const prevMode = state.pomodoro.mode;
    if (!skipped) playZenChime();

    if (prevMode === 'focus') {
      if (!skipped) {
        syncPomodoroDate();
        state.pomodoro.completedToday += 1;
      }
      const isLongBreak = state.pomodoro.completedToday > 0 && state.pomodoro.completedToday % 4 === 0 && !skipped;
      state.pomodoro.mode = isLongBreak ? 'long' : 'short';
      showToast(skipped ? '已切換至短休' : (isLongBreak ? '完成一輪 4 顆番茄，進入長休吧' : '完成 1 顆番茄，歇息片刻'));
    } else {
      state.pomodoro.mode = 'focus';
      showToast(skipped ? '已回到專注模式' : '休息結束，準備下一段專注');
    }

    pomoRemainingMs = state.pomodoro.durations[state.pomodoro.mode] * 60 * 1000;
    saveState();
    renderPomodoro();
  }

  function startPomodoro() {
    if (pomoRunning) return;
    if (pomoRemainingMs <= 0) {
      pomoRemainingMs = state.pomodoro.durations[state.pomodoro.mode] * 60 * 1000;
    }
    pomoRunning = true;
    pomoEndTime = Date.now() + pomoRemainingMs;
    renderPomodoro();
    pomoTicker = setInterval(() => {
      const left = pomoEndTime - Date.now();
      if (left <= 0) {
        pomoRemainingMs = 0;
        finishPomodoroPhase(false);
      } else {
        pomoRemainingMs = left;
        renderPomodoro();
      }
    }, 250);
  }

  function pausePomodoro() {
    if (!pomoRunning) return;
    pomoRemainingMs = Math.max(0, pomoEndTime - Date.now());
    stopPomoTicker();
    renderPomodoro();
  }

  function resetPomodoro() {
    stopPomoTicker();
    pomoRemainingMs = state.pomodoro.durations[state.pomodoro.mode] * 60 * 1000;
    renderPomodoro();
  }

  function switchPomodoroMode(mode) {
    stopPomoTicker();
    state.pomodoro.mode = mode;
    pomoRemainingMs = state.pomodoro.durations[mode] * 60 * 1000;
    saveState();
    renderPomodoro();
  }

  function adjustPomodoroDuration(deltaMins) {
    if (pomoRunning) return;
    const mode = state.pomodoro.mode;
    const maxMin = mode === 'focus' ? 90 : (mode === 'long' ? 60 : 45);
    const nextVal = Math.min(maxMin, Math.max(1, state.pomodoro.durations[mode] + deltaMins));
    state.pomodoro.durations[mode] = nextVal;
    pomoRemainingMs = nextVal * 60 * 1000;
    saveState();
    renderPomodoro();
  }

  // ---- Tasks (Today, Work, Home) ----
  function categoryLabel(cat) {
    if (cat === 'work') return '工作';
    if (cat === 'home') return '家裡';
    return '今日';
  }

  function categoryTintClass(cat) {
    if (cat === 'work') return 'zen-tint-stone';
    if (cat === 'home') return 'zen-tint-moss';
    return 'zen-tint-ink';
  }

  function renderProgress() {
    const todayTasks = state.tasks.filter(t => t.inToday || t.category === 'today');
    const total = todayTasks.length;
    const completed = todayTasks.filter(t => t.done).length;
    const ratio = total === 0 ? 0 : completed / total;

    document.getElementById('today-progress-label').textContent = `${completed}/${total}`;
    const arc = document.getElementById('enso-progress-arc');
    const maxArc = ENSO_CIRCUMFERENCE * 0.94;
    arc.style.strokeDasharray = `${ENSO_CIRCUMFERENCE}`;
    arc.style.strokeDashoffset = `${ENSO_CIRCUMFERENCE - maxArc * ratio}`;
  }

  const CHECK_SVG = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>';
  const TRASH_SVG = '<svg class="svg-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path></svg>';
  const X_SVG = '<svg class="svg-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18"></path><path d="m6 6 12 12"></path></svg>';

  function renderTodayTasks() {
    const listEl = document.getElementById('today-task-list');
    const emptyEl = document.getElementById('today-empty-state');
    const allToday = state.tasks.filter(t => t.inToday || t.category === 'today');
    const remaining = allToday.filter(t => !t.done).length;

    document.getElementById('today-remaining-badge').textContent = remaining > 0 ? `餘 ${remaining} 項` : '皆已完成';
    document.getElementById('toggle-today-done-btn').textContent = state.hideTodayDone ? '顯示已完成' : '收起已完成';

    const visible = allToday
      .filter(t => (state.hideTodayDone ? !t.done : true))
      .sort((a, b) => Number(a.done) - Number(b.done));

    if (visible.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    listEl.innerHTML = visible.map(task => {
      const isEditing = editingTaskId === `today:${task.id}`;
      return `
        <li class="zen-row ${task.done ? 'is-done' : ''}">
          <button type="button" data-action="toggle-task" data-id="${task.id}" aria-label="${task.done ? '標記為未完成' : '標記為已完成'}" class="zen-check ${task.done ? 'is-checked' : ''}">
            ${task.done ? CHECK_SVG : ''}
          </button>
          <div class="row-main">
            ${
              isEditing
                ? `<input type="text" data-edit-input="task" data-id="${task.id}" value="${escapeHtml(task.title)}" class="zen-field zen-inset" />`
                : `<button type="button" data-action="start-edit-task" data-scope="today" data-id="${task.id}" class="row-title-btn break-words ${task.done ? 'is-done' : ''}">${escapeHtml(task.title)}</button>`
            }
            <div class="row-sub">
              <span class="zen-tag ${categoryTintClass(task.category)}">${categoryLabel(task.category)}</span>
            </div>
          </div>
          <div class="row-actions">
            ${
              task.category !== 'today'
                ? `<button type="button" data-action="unpin-today" data-id="${task.id}" title="移出今日清單" aria-label="移出今日清單" class="icon-btn">${X_SVG}</button>`
                : `<button type="button" data-action="delete-task" data-id="${task.id}" title="刪除任務" aria-label="刪除任務" class="icon-btn icon-btn--danger">${TRASH_SVG}</button>`
            }
          </div>
        </li>
      `;
    }).join('');
  }

  function renderCategoryLists() {
    const activeCat = state.activeListTab;
    const workTab = document.getElementById('tab-work');
    const homeTab = document.getElementById('tab-home');
    const workRemaining = state.tasks.filter(t => t.category === 'work' && !t.done).length;
    const homeRemaining = state.tasks.filter(t => t.category === 'home' && !t.done).length;

    document.getElementById('work-count-badge').textContent = `(${workRemaining})`;
    document.getElementById('home-count-badge').textContent = `(${homeRemaining})`;

    workTab.classList.toggle('is-active', activeCat === 'work');
    workTab.setAttribute('aria-selected', activeCat === 'work' ? 'true' : 'false');
    homeTab.classList.toggle('is-active', activeCat === 'home');
    homeTab.setAttribute('aria-selected', activeCat === 'home' ? 'true' : 'false');
    document.getElementById('list-add-input').placeholder = activeCat === 'work' ? '記下一件工作事項…' : '記下一件家裡事項…';

    const listEl = document.getElementById('category-task-list');
    const emptyEl = document.getElementById('category-empty-state');
    const items = state.tasks
      .filter(t => t.category === activeCat)
      .sort((a, b) => Number(a.done) - Number(b.done));

    if (items.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    listEl.innerHTML = items.map(task => {
      const isEditing = editingTaskId === `cat:${task.id}`;
      return `
        <li class="zen-row zen-row--center ${task.done ? 'is-done' : ''}">
          <button type="button" data-action="toggle-task" data-id="${task.id}" aria-label="${task.done ? '標記為未完成' : '標記為已完成'}" class="zen-check ${task.done ? 'is-checked' : ''}">
            ${task.done ? CHECK_SVG : ''}
          </button>
          <div class="row-main">
            ${
              isEditing
                ? `<input type="text" data-edit-input="task" data-id="${task.id}" value="${escapeHtml(task.title)}" class="zen-field zen-inset" />`
                : `<button type="button" data-action="start-edit-task" data-scope="cat" data-id="${task.id}" class="row-title-btn break-words ${task.done ? 'is-done' : ''}">${escapeHtml(task.title)}</button>`
            }
          </div>
          <div class="row-actions">
            <button type="button" data-action="toggle-pin-today" data-id="${task.id}" class="pill-btn ${task.inToday ? 'pill-btn--active' : ''}">
              ${task.inToday ? '今日中' : '+今日'}
            </button>
            <button type="button" data-action="delete-task" data-id="${task.id}" title="刪除任務" aria-label="刪除任務" class="icon-btn icon-btn--danger">
              ${TRASH_SVG}
            </button>
          </div>
        </li>
      `;
    }).join('');
  }

  // ---- Food List ----
  function renderFoods() {
    const listEl = document.getElementById('food-list');
    const emptyEl = document.getElementById('food-empty-state');
    const bannerEl = document.getElementById('next-meal-banner');

    const uneaten = state.foods.filter(f => !f.eaten);
    const eaten = state.foods.filter(f => f.eaten);
    const ordered = [...uneaten, ...eaten];

    document.getElementById('food-remaining-badge').textContent = uneaten.length > 0 ? `預定 ${uneaten.length} 餐` : '尚無排定';

    if (uneaten.length > 0) {
      const next = uneaten[0];
      bannerEl.classList.remove('hidden');
      document.getElementById('next-meal-slot').textContent = next.slot;
      document.getElementById('next-meal-name').textContent = next.name;
      const noteEl = document.getElementById('next-meal-note');
      if (next.note) {
        noteEl.textContent = next.note;
        noteEl.classList.remove('hidden');
      } else {
        noteEl.textContent = '';
        noteEl.classList.add('hidden');
      }
      document.getElementById('next-meal-eat-btn').dataset.id = next.id;
    } else {
      bannerEl.classList.add('hidden');
    }

    if (ordered.length === 0) {
      listEl.innerHTML = '';
      emptyEl.classList.remove('hidden');
      return;
    }
    emptyEl.classList.add('hidden');

    listEl.innerHTML = ordered.map(food => {
      const uneatenIdx = uneaten.findIndex(item => item.id === food.id);
      const canMoveUp = !food.eaten && uneatenIdx > 0;
      const canMoveDown = !food.eaten && uneatenIdx !== -1 && uneatenIdx < uneaten.length - 1;
      const isNext = !food.eaten && uneatenIdx === 0;

      return `
        <li class="zen-row ${food.eaten ? 'is-done' : ''}">
          <button type="button" data-action="toggle-food" data-id="${food.id}" aria-label="${food.eaten ? '標記為未享用' : '標記為已享用'}" class="zen-check ${food.eaten ? 'is-checked' : ''}">
            ${food.eaten ? CHECK_SVG : ''}
          </button>
          <div class="row-main">
            <div class="food-line">
              <span class="zen-tag ${isNext ? 'zen-tint-sand' : 'zen-tint-ink'}">${escapeHtml(food.slot)}</span>
              <span class="food-title break-words ${food.eaten ? 'is-done' : ''}">${escapeHtml(food.name)}</span>
            </div>
            ${food.note ? `<p class="food-note break-words">${escapeHtml(food.note)}</p>` : ''}
          </div>
          <div class="row-actions">
            ${
              !food.eaten
                ? `
                  <button type="button" data-action="move-food" data-dir="up" data-id="${food.id}" ${canMoveUp ? '' : 'disabled'} title="往前排" aria-label="往前排" class="icon-btn">
                    <svg class="svg-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="18 15 12 9 6 15"></polyline></svg>
                  </button>
                  <button type="button" data-action="move-food" data-dir="down" data-id="${food.id}" ${canMoveDown ? '' : 'disabled'} title="往後排" aria-label="往後排" class="icon-btn">
                    <svg class="svg-sm" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg>
                  </button>
                `
                : ''
            }
            <button type="button" data-action="delete-food" data-id="${food.id}" title="刪除項目" aria-label="刪除食物項目" class="icon-btn icon-btn--danger">
              ${TRASH_SVG}
            </button>
          </div>
        </li>
      `;
    }).join('');
  }

  // ---- View Switching ----
  function renderView() {
    const view = state.activeView;
    const map = {
      'section-photo': view === 'overview',
      'section-quote': view === 'overview',
      'section-pomodoro': view === 'overview' || view === 'pomodoro',
      'section-today': view === 'overview' || view === 'tasks',
      'section-lists': view === 'overview' || view === 'tasks',
      'section-food': view === 'overview' || view === 'food'
    };

    Object.entries(map).forEach(([id, show]) => {
      document.getElementById(id).classList.toggle('hidden', !show);
    });

    document.querySelectorAll('.nav-item').forEach(btn => {
      btn.classList.toggle('is-active', btn.dataset.view === view);
    });
  }

  function renderAll() {
    renderTheme();
    renderTexture();
    renderWifePhoto();
    updateClock();
    renderQuote();
    renderPomodoro();
    renderProgress();
    renderTodayTasks();
    renderCategoryLists();
    renderFoods();
    renderView();
    focusActiveEditInput();
  }

  function focusActiveEditInput() {
    if (!editingTaskId) return;
    const input = document.querySelector('[data-edit-input="task"]');
    if (input) {
      input.focus();
      input.setSelectionRange(input.value.length, input.value.length);
    }
  }

  function commitTaskEdit(id, newTitle) {
    const trimmed = newTitle.trim();
    editingTaskId = null;
    if (trimmed) {
      const task = state.tasks.find(t => t.id === id);
      if (task) {
        task.title = trimmed;
        saveState();
      }
    }
    renderAll();
  }

  // ---- Breathing Pause ----
  function clearBreathTimers() {
    breathTimers.forEach(id => clearTimeout(id));
    breathTimers = [];
  }

  function runBreathCycle() {
    if (!breathActive) return;
    const orb = document.getElementById('breath-orb');
    const phase = document.getElementById('breath-phase');
    phase.textContent = '吸氣';
    orb.style.transitionDuration = '4s';
    orb.style.transform = 'scale(1.18)';

    breathTimers.push(setTimeout(() => {
      if (!breathActive) return;
      phase.textContent = '停頓';
      breathTimers.push(setTimeout(() => {
        if (!breathActive) return;
        phase.textContent = '呼氣';
        orb.style.transitionDuration = '6s';
        orb.style.transform = 'scale(0.8)';
        breathTimers.push(setTimeout(runBreathCycle, 6000));
      }, 4000));
    }, 4000));
  }

  function openBreathModal() {
    breathActive = true;
    document.getElementById('breath-modal').classList.remove('hidden');
    clearBreathTimers();
    const orb = document.getElementById('breath-orb');
    orb.style.transitionDuration = '0.3s';
    orb.style.transform = 'scale(0.8)';
    document.getElementById('breath-phase').textContent = '準備';
    breathTimers.push(setTimeout(runBreathCycle, 500));
  }

  function closeBreathModal() {
    breathActive = false;
    clearBreathTimers();
    document.getElementById('breath-modal').classList.add('hidden');
  }

  // ---- PWA Install Prompt & Service Worker ----
  function triggerPwaInstall() {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    deferredInstallPrompt.userChoice.then((choice) => {
      if (choice && choice.outcome === 'accepted') {
        showToast('正在安裝 DK Dashboard...');
      }
      deferredInstallPrompt = null;
      document.getElementById('pwa-install-banner').classList.add('hidden');
      document.getElementById('settings-install-btn').classList.add('hidden');
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    document.getElementById('pwa-install-banner').classList.remove('hidden');
    document.getElementById('settings-install-btn').classList.remove('hidden');
  });

  window.addEventListener('appinstalled', () => {
    deferredInstallPrompt = null;
    document.getElementById('pwa-install-banner').classList.add('hidden');
    document.getElementById('settings-install-btn').classList.add('hidden');
    showToast('已成功安裝到手機桌面');
  });

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    });
  }

  // ---- Event Listeners ----
  document.getElementById('pwa-install-btn').addEventListener('click', triggerPwaInstall);
  document.getElementById('settings-install-btn').addEventListener('click', triggerPwaInstall);

  document.getElementById('cycle-texture-btn').addEventListener('click', () => {
    const idx = TEXTURE_MODES.findIndex(t => t.id === state.texture);
    const next = TEXTURE_MODES[(idx + 1) % TEXTURE_MODES.length];
    state.texture = next.id;
    saveState();
    renderTexture();
    showToast(`背景紋理：${next.label}`);
  });

  document.getElementById('toggle-theme-btn').addEventListener('click', () => {
    const eff = getEffectiveTheme();
    state.theme = eff === 'dark' ? 'light' : 'dark';
    saveState();
    renderTheme();
    showToast(state.theme === 'dark' ? '切換至夜間墨石主題' : '切換至日間和紙主題');
  });

  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (state.theme === 'auto') renderTheme();
    });
  }

  document.getElementById('open-breath-btn').addEventListener('click', openBreathModal);
  document.getElementById('close-breath-btn').addEventListener('click', closeBreathModal);
  document.getElementById('breath-modal').addEventListener('click', (e) => {
    if (e.target.id === 'breath-modal') closeBreathModal();
  });

  document.getElementById('toggle-clock-format').addEventListener('click', () => {
    state.clock24h = !state.clock24h;
    saveState();
    updateClock();
  });

  // Photo frame events
  const wifePhotoInput = document.getElementById('wife-photo-input');
  document.getElementById('photo-upload-btn').addEventListener('click', () => wifePhotoInput.click());
  document.getElementById('photo-replace-btn').addEventListener('click', () => wifePhotoInput.click());
  wifePhotoInput.addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    compressAndSaveWifePhoto(file);
    e.target.value = '';
  });

  document.getElementById('photo-pos-btn').addEventListener('click', () => {
    const order = ['top', 'center', 'bottom'];
    state.wifePhoto.position = order[(order.indexOf(state.wifePhoto.position) + 1) % order.length];
    saveState();
    renderWifePhoto();
  });

  document.getElementById('photo-backdrop-btn').addEventListener('click', () => {
    state.wifePhoto.useAsBackdrop = !state.wifePhoto.useAsBackdrop;
    saveState();
    renderWifePhoto();
    showToast(state.wifePhoto.useAsBackdrop ? '已開啟柔光背景' : '已關閉柔光背景');
  });

  document.getElementById('photo-remove-btn').addEventListener('click', () => {
    state.wifePhoto.dataUrl = '';
    state.wifePhoto.useAsBackdrop = false;
    saveState();
    renderWifePhoto();
    showToast('已移除照片');
  });

  const photoCaptionDisplay = document.getElementById('photo-caption-display');
  const photoCaptionInput = document.getElementById('photo-caption-input');
  function commitPhotoCaptionEdit() {
    if (photoCaptionInput.classList.contains('hidden')) return;
    state.wifePhoto.caption = photoCaptionInput.value.trim() || '心安之處';
    photoCaptionInput.classList.add('hidden');
    photoCaptionDisplay.classList.remove('hidden');
    saveState();
    renderWifePhoto();
  }
  photoCaptionDisplay.addEventListener('click', () => {
    photoCaptionDisplay.classList.add('hidden');
    photoCaptionInput.classList.remove('hidden');
    photoCaptionInput.value = state.wifePhoto.caption || '';
    photoCaptionInput.focus();
    photoCaptionInput.setSelectionRange(photoCaptionInput.value.length, photoCaptionInput.value.length);
  });
  photoCaptionInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      commitPhotoCaptionEdit();
    } else if (e.key === 'Escape') {
      photoCaptionInput.classList.add('hidden');
      photoCaptionDisplay.classList.remove('hidden');
    }
  });
  photoCaptionInput.addEventListener('blur', commitPhotoCaptionEdit);

  // Quote events
  document.getElementById('quote-edit-btn').addEventListener('click', openQuoteEditor);
  document.getElementById('quote-display-view').addEventListener('click', openQuoteEditor);
  document.getElementById('quote-display-view').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      openQuoteEditor();
    }
  });
  document.getElementById('quote-cancel-btn').addEventListener('click', closeQuoteEditor);
  document.getElementById('quote-edit-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const text = document.getElementById('quote-input').value.trim();
    const author = document.getElementById('quote-author-input').value.trim();
    if (!text) {
      showToast('請寫下今日一語');
      return;
    }
    state.quote = { text, author };
    saveState();
    renderQuote();
    closeQuoteEditor();
    showToast('已記下今日一語');
  });
  document.getElementById('quote-input').addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') document.getElementById('quote-edit-form').requestSubmit();
    else if (e.key === 'Escape') closeQuoteEditor();
  });
  document.getElementById('quote-shuffle-btn').addEventListener('click', () => {
    const others = PRESET_QUOTES.filter(q => q.text !== state.quote.text);
    const pick = others[Math.floor(Math.random() * others.length)] || PRESET_QUOTES[0];
    state.quote = { ...pick };
    saveState();
    renderQuote();
    showToast('已換一句靜心語');
  });

  // Pomodoro events
  document.getElementById('pomo-toggle-btn').addEventListener('click', () => {
    if (pomoRunning) pausePomodoro();
    else startPomodoro();
  });
  document.getElementById('pomo-reset-btn').addEventListener('click', () => {
    resetPomodoro();
    showToast('已重設番茄鐘');
  });
  document.getElementById('pomo-skip-btn').addEventListener('click', () => finishPomodoroPhase(true));
  document.getElementById('pomo-sound-btn').addEventListener('click', () => {
    state.pomodoro.sound = !state.pomodoro.sound;
    saveState();
    renderPomodoro();
    if (state.pomodoro.sound) playZenChime();
    showToast(state.pomodoro.sound ? '已開啟提示鐘聲' : '已關閉提示鐘聲');
  });
  document.querySelectorAll('.pomo-mode-tab').forEach(tab => {
    tab.addEventListener('click', () => switchPomodoroMode(tab.dataset.pomoMode));
  });
  document.querySelectorAll('[data-pomo-delta]').forEach(btn => {
    btn.addEventListener('click', () => adjustPomodoroDuration(Number(btn.dataset.pomoDelta)));
  });
  document.getElementById('pomo-task-select').addEventListener('change', (e) => {
    state.pomodoro.linkedTaskId = e.target.value;
    saveState();
  });

  // Tasks & Food forms
  document.getElementById('today-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('today-add-input');
    const title = input.value.trim();
    if (!title) return;
    state.tasks.unshift({
      id: uid('t'),
      title,
      category: document.getElementById('today-add-category').value,
      inToday: true,
      done: false
    });
    input.value = '';
    saveState();
    renderAll();
  });

  document.getElementById('toggle-today-done-btn').addEventListener('click', () => {
    state.hideTodayDone = !state.hideTodayDone;
    saveState();
    renderTodayTasks();
  });

  document.getElementById('tab-work').addEventListener('click', () => {
    state.activeListTab = 'work';
    saveState();
    renderCategoryLists();
  });

  document.getElementById('tab-home').addEventListener('click', () => {
    state.activeListTab = 'home';
    saveState();
    renderCategoryLists();
  });

  document.getElementById('list-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const input = document.getElementById('list-add-input');
    const title = input.value.trim();
    if (!title) return;
    state.tasks.unshift({
      id: uid('t'),
      title,
      category: state.activeListTab,
      inToday: false,
      done: false
    });
    input.value = '';
    saveState();
    renderAll();
  });

  document.getElementById('clear-list-done-btn').addEventListener('click', () => {
    const before = state.tasks.length;
    state.tasks = state.tasks.filter(t => !(t.category === state.activeListTab && t.done));
    if (state.tasks.length < before) {
      saveState();
      renderAll();
      showToast('已整理完成項目');
    } else {
      showToast('目前無已完成項目');
    }
  });

  document.getElementById('food-add-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const slot = document.getElementById('food-slot-select').value;
    const nameInput = document.getElementById('food-name-input');
    const noteInput = document.getElementById('food-note-input');
    const name = nameInput.value.trim();
    const note = noteInput.value.trim();
    if (!name) return;

    const firstEatenIdx = state.foods.findIndex(f => f.eaten);
    const newItem = { id: uid('f'), slot, name, note, eaten: false };
    if (firstEatenIdx === -1) state.foods.push(newItem);
    else state.foods.splice(firstEatenIdx, 0, newItem);

    nameInput.value = '';
    noteInput.value = '';
    saveState();
    renderFoods();
  });

  document.getElementById('next-meal-eat-btn').addEventListener('click', (e) => {
    const food = state.foods.find(f => f.id === e.currentTarget.dataset.id);
    if (!food) return;
    food.eaten = true;
    saveState();
    renderFoods();
    showToast(`已享用「${food.name}」`);
  });

  document.getElementById('clear-eaten-btn').addEventListener('click', () => {
    const before = state.foods.length;
    state.foods = state.foods.filter(f => !f.eaten);
    if (state.foods.length < before) {
      saveState();
      renderFoods();
      showToast('已整理享用紀錄');
    } else {
      showToast('目前無已享用項目');
    }
  });

  // Delegated list clicks
  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn) return;
    const { action, id } = btn.dataset;

    if (action === 'toggle-task') {
      const task = state.tasks.find(t => t.id === id);
      if (task) {
        task.done = !task.done;
        saveState();
        renderAll();
      }
    } else if (action === 'start-edit-task') {
      editingTaskId = `${btn.dataset.scope}:${id}`;
      renderAll();
    } else if (action === 'unpin-today') {
      const task = state.tasks.find(t => t.id === id);
      if (task) {
        task.inToday = false;
        saveState();
        renderAll();
        showToast('已移出今日代辦');
      }
    } else if (action === 'toggle-pin-today') {
      const task = state.tasks.find(t => t.id === id);
      if (task) {
        task.inToday = !task.inToday;
        saveState();
        renderAll();
        showToast(task.inToday ? '已排入今日代辦' : '已移出今日代辦');
      }
    } else if (action === 'delete-task') {
      state.tasks = state.tasks.filter(t => t.id !== id);
      saveState();
      renderAll();
    } else if (action === 'toggle-food') {
      const food = state.foods.find(f => f.id === id);
      if (food) {
        food.eaten = !food.eaten;
        saveState();
        renderFoods();
      }
    } else if (action === 'delete-food') {
      state.foods = state.foods.filter(f => f.id !== id);
      saveState();
      renderFoods();
    } else if (action === 'move-food') {
      const uneaten = state.foods.filter(f => !f.eaten);
      const eaten = state.foods.filter(f => f.eaten);
      const idx = uneaten.findIndex(f => f.id === id);
      if (idx === -1) return;
      const targetIdx = btn.dataset.dir === 'up' ? idx - 1 : idx + 1;
      if (targetIdx < 0 || targetIdx >= uneaten.length) return;
      const [moved] = uneaten.splice(idx, 1);
      uneaten.splice(targetIdx, 0, moved);
      state.foods = [...uneaten, ...eaten];
      saveState();
      renderFoods();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && breathActive) {
      closeBreathModal();
      return;
    }
    const input = e.target.closest('[data-edit-input="task"]');
    if (!input) return;
    if (e.key === 'Enter') {
      e.preventDefault();
      commitTaskEdit(input.dataset.id, input.value);
    } else if (e.key === 'Escape') {
      editingTaskId = null;
      renderAll();
    }
  });

  document.addEventListener('focusout', (e) => {
    const input = e.target.closest('[data-edit-input="task"]');
    if (!input) return;
    commitTaskEdit(input.dataset.id, input.value);
  });

  // Bottom nav
  document.querySelectorAll('.nav-item').forEach(btn => {
    btn.addEventListener('click', () => {
      state.activeView = btn.dataset.view;
      saveState();
      renderView();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });

  // Settings modal
  const settingsModal = document.getElementById('settings-modal');
  document.getElementById('open-settings-btn').addEventListener('click', () => settingsModal.classList.remove('hidden'));
  document.getElementById('close-settings-btn').addEventListener('click', () => settingsModal.classList.add('hidden'));
  settingsModal.addEventListener('click', (e) => {
    if (e.target === settingsModal) settingsModal.classList.add('hidden');
  });

  document.getElementById('export-data-btn').addEventListener('click', () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dk-mobile-dashboard-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已下載備份檔案');
  });

  document.getElementById('import-data-input').addEventListener('change', (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        const defaults = createDefaultState();
        stopPomoTicker();
        state = {
          ...defaults,
          ...parsed,
          theme: normalizeTheme(parsed.theme),
          texture: normalizeTexture(parsed.texture),
          wifePhoto: normalizeWifePhoto(parsed.wifePhoto),
          quote: parsed.quote && typeof parsed.quote.text === 'string' ? parsed.quote : defaults.quote,
          pomodoro: normalizePomodoro(parsed.pomodoro),
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : defaults.tasks,
          foods: Array.isArray(parsed.foods) ? parsed.foods : defaults.foods
        };
        pomoRemainingMs = state.pomodoro.durations[state.pomodoro.mode] * 60 * 1000;
        saveState();
        renderAll();
        settingsModal.classList.add('hidden');
        showToast('已還原備份資料');
      } catch (err) {
        showToast('備份檔案格式不正確');
      }
      e.target.value = '';
    };
    reader.readAsText(file);
  });

  document.getElementById('reset-demo-btn').addEventListener('click', () => {
    stopPomoTicker();
    state = createDefaultState();
    pomoRemainingMs = state.pomodoro.durations[state.pomodoro.mode] * 60 * 1000;
    saveState();
    renderAll();
    settingsModal.classList.add('hidden');
    showToast('已重設為禪意範例');
  });

  renderAll();
  setInterval(updateClock, 1000);
})();
