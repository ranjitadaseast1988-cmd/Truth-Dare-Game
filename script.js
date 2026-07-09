/* ==========================================================================
   TRUTH & DARE ULTIMATE — script.js
   Handles: game state, category/item selection, card flip, animated
   per-category canvas backgrounds, synthesized sound effects (Web Audio,
   no external audio files needed), favorites/history via localStorage,
   and settings.
   ========================================================================== */

(function(){
  'use strict';

  /* ---------------- STATE ---------------- */
  const STORAGE_KEYS = {
    favorites: 'tnd_favorites_v1',
    history: 'tnd_history_v1',
    settings: 'tnd_settings_v1',
  };

  const state = {
    currentGroup: null,      // 'truth' | 'dare'
    currentCategory: null,   // funnyTruth, seriousTruth, ...
    currentText: '',
    currentId: null,
    lastCategory: null,      // to avoid immediate repeat of same category twice in a row (soft)
    usedIndexPerCategory: {},// tracks recently used indices per category to avoid repeats
    isFlipped: false,
    favorites: [],
    history: [],
    settings: { music:false, sound:true, anim:true, light:false },
  };

  const CATEGORY_KEYS = ['funnyTruth','seriousTruth','darkTruth','funnyDare','seriousDare','darkDare'];

  /* ---------------- DOM REFS ---------------- */
  const $ = (sel) => document.querySelector(sel);
  const body = document.body;

  const el = {
    idleHero: $('#idle-hero'),
    cardScene: $('#card-scene'),
    categoryBadge: $('#category-badge'),
    badgeEmoji: $('#badge-emoji'),
    badgeLabel: $('#badge-label'),
    card: $('#tnd-card'),
    cardInner: $('#tnd-card-inner'),
    cardText: $('#card-text'),
    cardChip: $('#card-chip'),
    cardIndex: $('#card-index'),
    cardGlow: $('#card-glow'),
    loadingText: $('#loading-text'),
    favToggle: $('#btn-fav-toggle'),
    actionRow: $('#action-row'),
    nextBtn: $('#btn-next'),
    btnTruth: $('#btn-truth'),
    btnDare: $('#btn-dare'),
    btnCopy: $('#btn-copy'),
    btnShare: $('#btn-share'),
    btnHistoryInline: $('#btn-history-inline'),
    toast: $('#toast'),
    overlay: $('#overlay'),
    drawerHistory: $('#drawer-history'),
    drawerFavorites: $('#drawer-favorites'),
    drawerSettings: $('#drawer-settings'),
    historyList: $('#history-list'),
    favoritesList: $('#favorites-list'),
    btnResetHistory: $('#btn-reset-history'),
    toggleMusic: $('#toggle-music'),
    toggleSound: $('#toggle-sound'),
    toggleAnim: $('#toggle-anim'),
    toggleLight: $('#toggle-lightmode'),
  };

  /* ==========================================================================
     PERSISTENCE
     ========================================================================== */
  function loadStorage(){
    try{
      const f = localStorage.getItem(STORAGE_KEYS.favorites);
      state.favorites = f ? JSON.parse(f) : [];
    }catch(e){ state.favorites = []; }
    try{
      const h = localStorage.getItem(STORAGE_KEYS.history);
      state.history = h ? JSON.parse(h) : [];
    }catch(e){ state.history = []; }
    try{
      const s = localStorage.getItem(STORAGE_KEYS.settings);
      if (s) state.settings = Object.assign(state.settings, JSON.parse(s));
    }catch(e){ /* keep defaults */ }
  }
  function saveFavorites(){ localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(state.favorites)); }
  function saveHistory(){ localStorage.setItem(STORAGE_KEYS.history, JSON.stringify(state.history.slice(0,100))); }
  function saveSettings(){ localStorage.setItem(STORAGE_KEYS.settings, JSON.stringify(state.settings)); }

  /* ==========================================================================
     RANDOM SELECTION (avoids immediate repeats)
     ========================================================================== */
  function pickCategory(group){
    const pool = CATEGORY_KEYS.filter(k => TND_CATEGORY_META[k].group === group);
    let choice = pool[Math.floor(Math.random() * pool.length)];
    // soft avoid repeating same sub-category twice in a row if more than 1 option
    if (pool.length > 1 && choice === state.lastCategory){
      const alt = pool.filter(k => k !== choice);
      choice = alt[Math.floor(Math.random() * alt.length)];
    }
    return choice;
  }

  function pickItem(categoryKey){
    const arr = TND_DATA[categoryKey];
    if (!state.usedIndexPerCategory[categoryKey]) state.usedIndexPerCategory[categoryKey] = [];
    const used = state.usedIndexPerCategory[categoryKey];

    let idx;
    let attempts = 0;
    do{
      idx = Math.floor(Math.random() * arr.length);
      attempts++;
    } while (used.includes(idx) && attempts < 40);

    used.push(idx);
    // keep a rolling window so eventually items can repeat once pool is exhausted
    if (used.length > Math.min(arr.length - 1, 60)) used.shift();

    return { text: arr[idx], index: idx };
  }

  /* ==========================================================================
     SOUND (Web Audio API synthesized — no external files required)
     ========================================================================== */
  let audioCtx = null;
  function ctx(){
    if (!audioCtx){
      const AC = window.AudioContext || window.webkitAudioContext;
      audioCtx = new AC();
    }
    if (audioCtx.state === 'suspended') audioCtx.resume();
    return audioCtx;
  }

  function tone(freq, dur, type, gainVal, delay){
    if (!state.settings.sound) return;
    try{
      const c = ctx();
      const t0 = c.currentTime + (delay || 0);
      const osc = c.createOscillator();
      const gain = c.createGain();
      osc.type = type || 'sine';
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0, t0);
      gain.gain.linearRampToValueAtTime(gainVal || 0.15, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain).connect(c.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.05);
    }catch(e){ /* audio unsupported / blocked, fail silently */ }
  }

  const SFX = {
    click(){ tone(520, 0.08, 'sine', 0.12); },
    flip(){ tone(300, 0.12, 'triangle', 0.14); tone(460, 0.14, 'triangle', 0.10, 0.06); },
    funny(){ tone(660,0.1,'square',0.10); tone(880,0.12,'square',0.10,0.09); tone(990,0.14,'square',0.10,0.18); },
    serious(){ tone(392,0.25,'sine',0.12); tone(494,0.3,'sine',0.10,0.12); },
    dark(){ tone(120,0.4,'sawtooth',0.10); tone(90,0.5,'sawtooth',0.08,0.15); },
  };

  function playCategorySfx(categoryKey){
    if (categoryKey.startsWith('funny')) SFX.funny();
    else if (categoryKey.startsWith('serious')) SFX.serious();
    else SFX.dark();
  }

  /* --- background music: soft generative ambient pad loop --- */
  let musicNodes = null;
  function startMusic(){
    if (musicNodes) return;
    try{
      const c = ctx();
      const master = c.createGain();
      master.gain.value = 0.05;
      master.connect(c.destination);
      const o1 = c.createOscillator(); o1.type='sine'; o1.frequency.value=110;
      const o2 = c.createOscillator(); o2.type='sine'; o2.frequency.value=164.81;
      const lfo = c.createOscillator(); lfo.frequency.value = 0.08;
      const lfoGain = c.createGain(); lfoGain.gain.value = 0.02;
      lfo.connect(lfoGain).connect(master.gain);
      o1.connect(master); o2.connect(master);
      o1.start(); o2.start(); lfo.start();
      musicNodes = { master, o1, o2, lfo };
    }catch(e){ /* ignore */ }
  }
  function stopMusic(){
    if (!musicNodes) return;
    try{
      musicNodes.o1.stop(); musicNodes.o2.stop(); musicNodes.lfo.stop();
    }catch(e){}
    musicNodes = null;
  }

  /* ==========================================================================
     BACKGROUND CANVAS — per-category animated particle systems
     ========================================================================== */
  const canvas = document.getElementById('bg-canvas');
  const gfx = canvas.getContext('2d');
  let W, H, DPR;
  function resizeCanvas(){
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.width = window.innerWidth * DPR;
    H = canvas.height = window.innerHeight * DPR;
    canvas.style.width = window.innerWidth + 'px';
    canvas.style.height = window.innerHeight + 'px';
  }
  resizeCanvas();
  window.addEventListener('resize', resizeCanvas);

  let particles = [];
  let bgMode = 'lobby';
  let rafId = null;

  function seedParticles(mode){
    particles = [];
    const count = { lobby:40, funnyTruth:60, seriousTruth:36, darkTruth:44, funnyDare:55, seriousDare:40, darkDare:46 }[mode] || 40;
    for (let i=0;i<count;i++){
      particles.push(makeParticle(mode));
    }
  }

  function makeParticle(mode){
    const base = { x: Math.random()*W, y: Math.random()*H, life: Math.random() };
    if (mode === 'funnyTruth' || mode === 'funnyDare'){
      return Object.assign(base, {
        r: (Math.random()*5+3)*DPR,
        vy: (Math.random()*0.6+0.3)*DPR,
        vx: (Math.random()-0.5)*0.6*DPR,
        hue: mode === 'funnyTruth' ? [40,50][Math.floor(Math.random()*2)] : [195,25][Math.floor(Math.random()*2)],
        spin: Math.random()*360,
        spinSpeed: (Math.random()-0.5)*4,
      });
    }
    if (mode === 'seriousTruth' || mode === 'seriousDare'){
      return Object.assign(base, {
        r: (Math.random()*2+1)*DPR,
        vy: (Math.random()*0.15+0.05)*DPR,
        vx: (Math.random()-0.5)*0.1*DPR,
        alpha: Math.random()*0.5+0.2,
      });
    }
    // dark modes: embers / floating fog motes
    return Object.assign(base, {
      r: (Math.random()*2.4+0.6)*DPR,
      vy: -(Math.random()*0.35+0.08)*DPR,
      vx: (Math.random()-0.5)*0.25*DPR,
      alpha: Math.random()*0.6+0.15,
    });
  }

  function drawFrame(){
    gfx.clearRect(0,0,W,H);

    if (bgMode === 'lobby'){
      drawLobby();
    } else if (bgMode === 'funnyTruth' || bgMode === 'funnyDare'){
      drawConfetti(bgMode);
    } else if (bgMode === 'seriousTruth' || bgMode === 'seriousDare'){
      drawMinimalParticles(bgMode);
    } else {
      drawDarkAtmosphere(bgMode);
    }

    if (state.settings.anim) rafId = requestAnimationFrame(drawFrame);
  }

  function drawLobby(){
    for (const p of particles){
      p.y += 0.15*DPR; p.x += Math.sin(p.y*0.01)*0.2;
      if (p.y > H) { p.y = -10; p.x = Math.random()*W; }
      gfx.beginPath();
      gfx.fillStyle = 'rgba(255,255,255,0.06)';
      gfx.arc(p.x, p.y, 1.6*DPR, 0, Math.PI*2);
      gfx.fill();
    }
  }

  function drawConfetti(mode){
    const palette = mode === 'funnyTruth'
      ? ['#ffb020','#ff6b6b','#ffd166','#ff8a3d']
      : ['#2ec4f1','#ff8a3d','#4dd8ff','#ffb347'];
    for (const p of particles){
      p.y += p.vy; p.x += p.vx + Math.sin(p.y*0.02)*0.4; p.spin += p.spinSpeed;
      if (p.y > H + 10){ p.y = -10; p.x = Math.random()*W; }
      gfx.save();
      gfx.translate(p.x, p.y);
      gfx.rotate(p.spin * Math.PI/180);
      gfx.fillStyle = palette[Math.floor(p.hue) % palette.length] || palette[0];
      gfx.fillRect(-p.r/2, -p.r/2, p.r, p.r*1.6);
      gfx.restore();
    }
  }

  function drawMinimalParticles(mode){
    const color = mode === 'seriousTruth' ? '154,108,247' : '0,229,255';
    for (const p of particles){
      p.y += p.vy; p.x += p.vx;
      if (p.y > H) p.y = 0;
      if (p.y < 0) p.y = H;
      gfx.beginPath();
      gfx.fillStyle = `rgba(${color},${p.alpha})`;
      gfx.arc(p.x, p.y, p.r, 0, Math.PI*2);
      gfx.fill();
    }
    // subtle neon horizon lines for serious dare
    if (mode === 'seriousDare'){
      gfx.strokeStyle = 'rgba(0,229,255,0.10)';
      gfx.lineWidth = 1*DPR;
      for (let i=0;i<5;i++){
        const y = H*0.6 + i*22*DPR;
        gfx.beginPath(); gfx.moveTo(0,y); gfx.lineTo(W,y); gfx.stroke();
      }
    }
  }

  let glitchTimer = 0;
  function drawDarkAtmosphere(mode){
    const color = mode === 'darkTruth' ? '255,46,77' : '162,57,255';
    for (const p of particles){
      p.y += p.vy; p.x += p.vx + Math.sin(p.y*0.01)*0.3;
      if (p.y < -10) { p.y = H+10; p.x = Math.random()*W; }
      gfx.beginPath();
      gfx.fillStyle = `rgba(${color},${p.alpha})`;
      gfx.arc(p.x, p.y, p.r, 0, Math.PI*2);
      gfx.fill();
    }
    // occasional glitch flicker bar for dark dare
    if (mode === 'darkDare'){
      glitchTimer++;
      if (glitchTimer % 140 < 3){
        gfx.fillStyle = 'rgba(255,255,255,0.04)';
        const gy = Math.random()*H;
        gfx.fillRect(0, gy, W, 3*DPR);
      }
    }
  }

  function setBackground(mode){
    bgMode = mode;
    seedParticles(mode);
    if (rafId) cancelAnimationFrame(rafId);
    if (state.settings.anim) drawFrame();
    else { gfx.clearRect(0,0,W,H); }
  }

  /* ==========================================================================
     UI RENDERING
     ========================================================================== */
  const LOADING_MSGS = (typeof TND_LOADING_TEXTS !== 'undefined') ? TND_LOADING_TEXTS : ['सोच रहे हैं...'];

  function applyTheme(categoryKey){
    // remove old theme-* classes
    body.className = body.className.replace(/theme-[a-z-]+/g, '').trim();
    body.classList.add(TND_CATEGORY_META[categoryKey].theme);
    if (state.settings.light) body.classList.add('light-mode');
  }

  function showLoadingThenReveal(categoryKey, item){
    el.loadingText.textContent = LOADING_MSGS[Math.floor(Math.random()*LOADING_MSGS.length)];
    el.loadingText.classList.add('show');

    const delay = state.settings.anim ? 480 : 60;
    setTimeout(() => {
      el.loadingText.classList.remove('show');
      revealCard(categoryKey, item);
    }, delay);
  }

  function revealCard(categoryKey, item){
    const meta = TND_CATEGORY_META[categoryKey];
    state.currentCategory = categoryKey;
    state.currentText = item.text;
    state.currentId = categoryKey + ':' + item.index;
    state.lastCategory = categoryKey;

    applyTheme(categoryKey);
    setBackground(categoryKey);
    playCategorySfx(categoryKey);

    el.badgeEmoji.textContent = meta.emoji;
    el.badgeLabel.textContent = meta.label;
    el.categoryBadge.hidden = false;

    el.cardChip.textContent = meta.emoji + ' ' + meta.label;
    el.cardIndex.textContent = '#' + (item.index + 1);
    updateFavIcon();

    // reset flip state, then flip open
    el.card.classList.remove('flipped');
    void el.card.offsetWidth; // reflow to restart animation

    // typing animation for the card text
    typeText(el.cardText, item.text);

    requestAnimationFrame(() => {
      el.card.classList.add('flipped', 'pop');
      SFX.flip();
      setTimeout(() => el.card.classList.remove('pop'), 500);
    });

    // reveal UI chrome
    el.idleHero.hidden = true;
    el.cardScene.hidden = false;
    el.actionRow.hidden = false;
    el.nextBtn.hidden = false;

    addHistory(categoryKey, item.text, item.index);
  }

  let typingTimer = null;
  function typeText(node, text){
    clearTimeout(typingTimer);
    if (!state.settings.anim){
      node.textContent = text;
      node.classList.remove('typing');
      return;
    }
    node.textContent = '';
    node.classList.add('typing');
    let i = 0;
    const speed = Math.max(8, Math.min(22, Math.floor(600 / text.length)));
    (function step(){
      node.textContent = text.slice(0, i);
      i++;
      if (i <= text.length){
        typingTimer = setTimeout(step, speed);
      } else {
        node.classList.remove('typing');
      }
    })();
  }

  function updateFavIcon(){
    const isFav = state.favorites.some(f => f.id === state.currentId);
    el.favToggle.classList.toggle('active', isFav);
  }

  /* ==========================================================================
     GAME ACTIONS
     ========================================================================== */
  function draw(group){
    SFX.click();
    const categoryKey = pickCategory(group);
    const item = pickItem(categoryKey);
    showLoadingThenReveal(categoryKey, item);
  }

  function nextCard(){
    if (!state.currentCategory) return;
    SFX.click();
    const group = TND_CATEGORY_META[state.currentCategory].group;
    // 70% chance to stay in same broad group (truth/dare) as last main button press
    const categoryKey = pickCategory(group);
    const item = pickItem(categoryKey);
    showLoadingThenReveal(categoryKey, item);
  }

  function toggleFavorite(){
    if (!state.currentId) return;
    const idx = state.favorites.findIndex(f => f.id === state.currentId);
    if (idx >= 0){
      state.favorites.splice(idx,1);
      showToast('फेवरेट से हटाया गया');
    } else {
      state.favorites.unshift({ id: state.currentId, category: state.currentCategory, text: state.currentText, ts: Date.now() });
      showToast('फेवरेट में जोड़ा गया ❤️');
    }
    saveFavorites();
    updateFavIcon();
    renderFavorites();
  }

  function addHistory(categoryKey, text, index){
    state.history.unshift({ id: categoryKey+':'+index, category: categoryKey, text, ts: Date.now() });
    state.history = state.history.slice(0,100);
    saveHistory();
    renderHistory();
  }

  function copyCurrent(){
    if (!state.currentText) return;
    const doCopy = (text) => {
      if (navigator.clipboard && navigator.clipboard.writeText){
        navigator.clipboard.writeText(text).then(()=>showToast('कॉपी हो गया 📋')).catch(()=>fallbackCopy(text));
      } else fallbackCopy(text);
    };
    doCopy(state.currentText);
  }
  function fallbackCopy(text){
    const ta = document.createElement('textarea');
    ta.value = text; document.body.appendChild(ta); ta.select();
    try{ document.execCommand('copy'); showToast('कॉपी हो गया 📋'); }catch(e){}
    document.body.removeChild(ta);
  }

  function shareCurrent(){
    if (!state.currentText) return;
    const meta = TND_CATEGORY_META[state.currentCategory];
    const shareText = `${meta.emoji} ${meta.label}\n\n${state.currentText}\n\n— Truth & Dare Ultimate`;
    if (navigator.share){
      navigator.share({ text: shareText }).catch(()=>{});
    } else {
      fallbackCopy(shareText);
      showToast('शेयर टेक्स्ट कॉपी हो गया 📋');
    }
  }

  let toastTimer = null;
  function showToast(msg){
    el.toast.textContent = msg;
    el.toast.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(()=> el.toast.classList.remove('show'), 1800);
  }

  /* ==========================================================================
     DRAWER RENDERING
     ========================================================================== */
  function renderHistory(){
    if (!state.history.length){
      el.historyList.innerHTML = '<div class="empty-note">अभी तक कोई हिस्ट्री नहीं है। कार्ड खींचना शुरू करो!</div>';
      return;
    }
    el.historyList.innerHTML = state.history.map(h => {
      const meta = TND_CATEGORY_META[h.category];
      return `<div class="list-item">
        <div class="list-item-top">
          <span class="list-item-chip">${meta.emoji} ${meta.label}</span>
        </div>
        <div class="list-item-text">${escapeHtml(h.text)}</div>
      </div>`;
    }).join('');
  }

  function renderFavorites(){
    if (!state.favorites.length){
      el.favoritesList.innerHTML = '<div class="empty-note">अभी कोई फेवरेट नहीं। ❤️ आइकॉन दबाकर कार्ड सेव करो।</div>';
      return;
    }
    el.favoritesList.innerHTML = state.favorites.map(f => {
      const meta = TND_CATEGORY_META[f.category];
      return `<div class="list-item">
        <div class="list-item-top">
          <span class="list-item-chip">${meta.emoji} ${meta.label}</span>
          <button class="icon-btn fav-remove" data-id="${f.id}" aria-label="Remove">
            <svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" fill="none"/></svg>
          </button>
        </div>
        <div class="list-item-text">${escapeHtml(f.text)}</div>
      </div>`;
    }).join('');

    el.favoritesList.querySelectorAll('.fav-remove').forEach(btn => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-id');
        state.favorites = state.favorites.filter(f => f.id !== id);
        saveFavorites();
        renderFavorites();
        updateFavIcon();
      });
    });
  }

  function escapeHtml(str){
    return str.replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }

  /* ==========================================================================
     DRAWERS OPEN/CLOSE
     ========================================================================== */
  function openDrawer(drawer){
    el.overlay.classList.add('show');
    drawer.classList.add('open');
  }
  function closeAllDrawers(){
    el.overlay.classList.remove('show');
    [el.drawerHistory, el.drawerFavorites, el.drawerSettings].forEach(d => d.classList.remove('open'));
  }

  /* ==========================================================================
     SETTINGS UI SYNC
     ========================================================================== */
  function syncSettingsUI(){
    el.toggleMusic.checked = state.settings.music;
    el.toggleSound.checked = state.settings.sound;
    el.toggleAnim.checked = state.settings.anim;
    el.toggleLight.checked = state.settings.light;
    body.setAttribute('data-anim', state.settings.anim ? 'on' : 'off');
    body.setAttribute('data-sound', state.settings.sound ? 'on' : 'off');
    body.setAttribute('data-music', state.settings.music ? 'on' : 'off');
    body.classList.toggle('light-mode', state.settings.light);
  }

  /* ==========================================================================
     EVENT WIRING
     ========================================================================== */
  function init(){
    loadStorage();
    syncSettingsUI();
    renderHistory();
    renderFavorites();
    setBackground('lobby');

    el.btnTruth.addEventListener('click', () => draw('truth'));
    el.btnDare.addEventListener('click', () => draw('dare'));
    el.nextBtn.addEventListener('click', nextCard);
    el.card.addEventListener('click', () => { if(!el.card.classList.contains('flipped')) nextCard(); });

    el.favToggle.addEventListener('click', (e) => { e.stopPropagation(); toggleFavorite(); });
    el.btnCopy.addEventListener('click', copyCurrent);
    el.btnShare.addEventListener('click', shareCurrent);

    el.btnHistoryInline.addEventListener('click', () => openDrawer(el.drawerHistory));
    $('#btn-history').addEventListener('click', () => openDrawer(el.drawerHistory));
    $('#btn-favorites').addEventListener('click', () => openDrawer(el.drawerFavorites));
    $('#btn-settings').addEventListener('click', () => openDrawer(el.drawerSettings));

    el.overlay.addEventListener('click', closeAllDrawers);
    document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', closeAllDrawers));

    el.btnResetHistory.addEventListener('click', () => {
      state.history = [];
      saveHistory();
      renderHistory();
      showToast('हिस्ट्री रीसेट हो गई');
    });

    el.toggleMusic.addEventListener('change', () => {
      state.settings.music = el.toggleMusic.checked;
      saveSettings();
      body.setAttribute('data-music', state.settings.music ? 'on':'off');
      if (state.settings.music) startMusic(); else stopMusic();
    });
    el.toggleSound.addEventListener('change', () => {
      state.settings.sound = el.toggleSound.checked;
      saveSettings();
      body.setAttribute('data-sound', state.settings.sound ? 'on':'off');
    });
    el.toggleAnim.addEventListener('change', () => {
      state.settings.anim = el.toggleAnim.checked;
      saveSettings();
      body.setAttribute('data-anim', state.settings.anim ? 'on':'off');
      if (state.settings.anim) { setBackground(bgMode); }
      else if (rafId) { cancelAnimationFrame(rafId); }
    });
    el.toggleLight.addEventListener('change', () => {
      state.settings.light = el.toggleLight.checked;
      saveSettings();
      body.classList.toggle('light-mode', state.settings.light);
    });

    // Keyboard accessibility: Enter/Space triggers focused buttons already works natively.
    // Unlock audio context on first user gesture (mobile browsers require this)
    document.addEventListener('click', function unlock(){
      ctx();
      document.removeEventListener('click', unlock);
    }, { once:true });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
