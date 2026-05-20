const QUESTS = [
  { id: 1, title: '거울 속에 비친 나를 보고 손가락 하트 날리기 🫶', requiresInput: false },
  { id: 2, title: '오늘 내가 한 일 중 가장 기특한 일 딱 1개 소리 내어 말하기 🗣️', requiresInput: false },
  { id: 3, title: '잠시 화면을 끄고 내 머리 쓰다듬어주기 💆', requiresInput: false },
  { id: 4, title: '눈 감고 깊게 숨 3번 쉬고 나는 충분해라고 말하기', requiresInput: false },
  { id: 5, title: '오늘 하루 잘 한 점 딱 하나만 생각해서 여기 적어보기', requiresInput: true },
  { id: 6, title: '양 손바닥 비벼서 따뜻하게 한 다음 눈 위에 올리기', requiresInput: false },
];

const app = document.getElementById('app');
const storageKey = 'daenamu-static-state-v1';
let questTimer = null;
let forestTimers = [];
let toastTimers = [];

const state = loadState();

function loadState() {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '{}');
  return {
    shieldPoints: Number.isFinite(saved.shieldPoints) ? saved.shieldPoints : 0,
    completedQuests: Array.isArray(saved.completedQuests) ? saved.completedQuests : [],
    activeTab: 'forest',
    showBanner: saved.showBanner !== false,
    toasts: [],
    forest: {
      text: '',
      status: 'idle',
      successMessage: '',
      monsterPhase: 'shaking',
      chomps: 0,
      particles: [],
      bottlePhase: 'floating',
    },
    quest: {
      activeQuest: null,
      timeLeft: 10,
      inputVal: '',
    },
  };
}

function saveState() {
  localStorage.setItem(storageKey, JSON.stringify({
    shieldPoints: state.shieldPoints,
    completedQuests: state.completedQuests,
    showBanner: state.showBanner,
  }));
}

function clampPoints(n) { return Math.max(0, Math.min(100, n)); }
function escapeHtml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}
function clearForestTimers() {
  forestTimers.forEach((timer) => {
    if (timer && timer.__interval) clearInterval(timer.id);
    else clearTimeout(timer);
  });
  forestTimers = [];
}
function clearQuestTimer() {
  if (questTimer) clearInterval(questTimer);
  questTimer = null;
}
function addShieldPoints(amount, title, description = '') {
  state.shieldPoints = clampPoints(state.shieldPoints + amount);
  saveState();
  pushToast('🛡️ ' + title, description);
}
function pushToast(title, description = '') {
  const id = Date.now() + Math.random();
  state.toasts.push({ id, title, description });
  render();
  const timer = setTimeout(() => {
    state.toasts = state.toasts.filter((toast) => toast.id !== id);
    render();
  }, 3000);
  toastTimers.push(timer);
}

function render() {
  app.innerHTML = `
    <div class="app-shell">
      ${state.shieldPoints >= 100 && state.showBanner ? renderBanner() : ''}
      ${renderHeader()}
      <main class="main">
        ${state.activeTab === 'forest' ? renderForest() : renderQuests()}
      </main>
      ${renderToasts()}
    </div>
  `;
  bindEvents();
}

function renderBanner() {
  return `
    <div class="top-banner">
      <div class="banner-inner">
        <p>🛡️ 마음 방어력 100% 달성! 오늘 하루도 정말 수고했어요.</p>
        <button type="button" data-action="close-banner">닫기</button>
      </div>
    </div>
  `;
}

function renderHeader() {
  return `
    <header class="header">
      <div class="header-main">
        <div class="brand">
          <span class="brand-icon">🎋💣</span>
          <h1>대나무숲</h1>
        </div>
        <div class="shield" aria-label="마음 방어력">
          <span class="shield-label">마음 방어력</span>
          <div class="shield-bar"><div class="shield-fill" style="width:${state.shieldPoints}%"></div></div>
          <span class="shield-points">${state.shieldPoints} SP</span>
        </div>
      </div>
      <nav class="tabs" aria-label="기능 선택">
        <button type="button" class="tab ${state.activeTab === 'forest' ? 'active' : ''}" data-tab="forest">폭파 작전</button>
        <button type="button" class="tab ${state.activeTab === 'quests' ? 'active' : ''}" data-tab="quests">칭찬 꿀꺽</button>
      </nav>
    </header>
  `;
}

function renderForest() {
  const f = state.forest;
  const isActionable = f.text.length >= 20 && f.status === 'idle';
  if (f.status === 'idle') {
    return `
      <section class="panel">
        <div class="section-title">
          <h2>대나무숲 폭파 작전</h2>
          <p>마음속에 쌓인 킹받는 감정을 털어놓으세요. 여기서는 뭐든 괜찮아요.</p>
        </div>
        <textarea id="forest-text" placeholder="여기에 적어주세요...">${escapeHtml(f.text)}</textarea>
        <div class="counter"><span>${f.text.length}자 / 최소 20자</span></div>
        <div class="action-row">
          <button type="button" class="btn btn-primary btn-lg" data-action="boom" ${isActionable ? '' : 'disabled'}>폭파! (BOOM!)</button>
          <button type="button" class="btn btn-outline btn-lg" data-action="drift" ${isActionable ? '' : 'disabled'}>유리병에 흘려보내기 🌊</button>
        </div>
      </section>
    `;
  }
  if (f.status === 'exploding') {
    return `
      <section class="panel">
        <div class="section-title">
          <h2>스트레스 몬스터 소환 중</h2>
          <p>당신의 걱정 조각들이 몬스터 입속으로 빨려 들어가고 있어요.</p>
        </div>
        ${renderMonsterCanvas(f)}
      </section>
    `;
  }
  if (f.status === 'exploded') {
    return `
      <section class="panel">
        <div class="result-card">
          <p>${escapeHtml(f.successMessage)}</p>
          <button type="button" class="reset-link" data-action="reset-forest">Reset — 다시 쓰기</button>
        </div>
      </section>
    `;
  }
  return `
    <section class="panel">
      <div class="section-title">
        <h2>감정 흘려보내기</h2>
        <p>병에 담긴 감정이 멀리 흘러가도록 잠시 바라보세요.</p>
      </div>
      <div class="drift-caption">감정을 담은 유리병이 바다를 건너가고 있어요...</div>
      ${renderBottleCanvas(f.bottlePhase)}
      ${f.status === 'bottled' ? `
        <div class="result-card" style="margin-top:24px">
          <p>${escapeHtml(f.successMessage)}</p>
          <button type="button" class="reset-link" data-action="reset-forest">Reset — 다시 쓰기</button>
        </div>
      ` : ''}
    </section>
  `;
}

function renderQuests() {
  return `
    <section class="panel">
      <div class="section-title">
        <h2>칭찬 꿀꺽</h2>
        <p>나를 위한 작은 행동으로 마음 방어력을 채워보세요.</p>
      </div>
      <div class="quest-grid">
        ${QUESTS.map(renderQuestCard).join('')}
      </div>
    </section>
  `;
}

function renderQuestCard(quest) {
  const isCompleted = state.completedQuests.includes(quest.id);
  const isActive = state.quest.activeQuest === quest.id;
  const canStart = state.quest.activeQuest === null;
  return `
    <article class="quest-card ${isCompleted ? 'completed' : ''} ${isActive ? 'active' : ''}">
      <div class="quest-inner">
        <div style="flex:1">
          <h3 class="quest-title ${isCompleted ? 'done' : ''}">${escapeHtml(quest.title)}</h3>
          ${isActive && quest.requiresInput ? `
            <div style="margin-top:14px">
              <textarea id="quest-input" class="textarea-small" placeholder="최소 5자 이상 적어주세요...">${escapeHtml(state.quest.inputVal)}</textarea>
            </div>
          ` : ''}
        </div>
        <div class="quest-action">
          ${isCompleted ? `
            <div class="completed-box">
              <div class="completed-pill">✓ <span>완료</span></div>
              <button type="button" class="mini-link" data-reset-quest="${quest.id}">다시 하기</button>
            </div>
          ` : isActive ? renderActiveQuestAction(quest) : `
            <button type="button" class="btn btn-tab-outline" data-start-quest="${quest.id}" ${canStart ? '' : 'disabled'}>미션 시작</button>
          `}
        </div>
      </div>
    </article>
  `;
}

function renderActiveQuestAction(quest) {
  if (state.quest.timeLeft > 0) {
    const dashOffset = 176 * (1 - state.quest.timeLeft / 10);
    return `
      <div class="timer-wrap">
        <div class="timer-circle">
          <svg viewBox="0 0 64 64" aria-hidden="true">
            <circle cx="32" cy="32" r="28" stroke="#f3f4f6" stroke-width="4" fill="none"></circle>
            <circle cx="32" cy="32" r="28" stroke="#dc2626" stroke-width="4" fill="none" stroke-dasharray="176" stroke-dashoffset="${dashOffset}"></circle>
          </svg>
          <span>${state.quest.timeLeft}</span>
        </div>
      </div>
    `;
  }
  const disabled = quest.requiresInput && state.quest.inputVal.length < 5;
  return `<button type="button" class="btn btn-primary" data-complete-quest="${quest.id}" ${disabled ? 'disabled' : ''}>오글거림 참고 완료! ❤️</button>`;
}

function renderToasts() {
  if (!state.toasts.length) return '';
  return `<div class="toast-zone">${state.toasts.map((toast) => `
    <div class="toast">${escapeHtml(toast.title)}${toast.description ? `<small>${escapeHtml(toast.description)}</small>` : ''}</div>
  `).join('')}</div>`;
}

function bindEvents() {
  document.querySelector('[data-action="close-banner"]')?.addEventListener('click', () => {
    state.showBanner = false;
    saveState();
    render();
  });
  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', () => {
      state.activeTab = button.dataset.tab;
      render();
    });
  });
  const forestTextarea = document.getElementById('forest-text');
  if (forestTextarea) {
    forestTextarea.addEventListener('input', (event) => {
      state.forest.text = event.target.value;
      render();
      const next = document.getElementById('forest-text');
      if (next) {
        next.focus();
        next.selectionStart = next.selectionEnd = next.value.length;
      }
    });
  }
  document.querySelector('[data-action="boom"]')?.addEventListener('click', startBoom);
  document.querySelector('[data-action="drift"]')?.addEventListener('click', startDrift);
  document.querySelector('[data-action="reset-forest"]')?.addEventListener('click', resetForest);

  document.querySelectorAll('[data-start-quest]').forEach((button) => {
    button.addEventListener('click', () => startQuest(Number(button.dataset.startQuest)));
  });
  document.querySelectorAll('[data-reset-quest]').forEach((button) => {
    button.addEventListener('click', () => resetQuest(Number(button.dataset.resetQuest)));
  });
  document.querySelectorAll('[data-complete-quest]').forEach((button) => {
    button.addEventListener('click', () => completeQuest(Number(button.dataset.completeQuest)));
  });
  const questInput = document.getElementById('quest-input');
  if (questInput) {
    questInput.addEventListener('input', (event) => {
      state.quest.inputVal = event.target.value;
      render();
      const next = document.getElementById('quest-input');
      if (next) {
        next.focus();
        next.selectionStart = next.selectionEnd = next.value.length;
      }
    });
  }
}

function startBoom() {
  if (state.forest.text.length < 20 || state.forest.status !== 'idle') return;
  clearForestTimers();
  state.forest.status = 'exploding';
  state.forest.monsterPhase = 'shaking';
  state.forest.chomps = 0;
  state.forest.particles = makeParticles(state.forest.text);
  addShieldPoints(20, '+20 SP');
  render();

  forestTimers.push(setTimeout(() => {
    state.forest.monsterPhase = 'eating';
    render();
  }, 400));
  const chompTimer = setInterval(() => {
    state.forest.chomps += 1;
    if (state.forest.status === 'exploding') render();
  }, 280);
  forestTimers.push({ __interval: true, id: chompTimer });
  forestTimers.push(setTimeout(() => {
    clearInterval(chompTimer);
    state.forest.monsterPhase = 'burping';
    render();
  }, 3200));
  forestTimers.push(setTimeout(() => {
    clearInterval(chompTimer);
    state.forest.status = 'exploded';
    state.forest.successMessage = '💥 SYSTEM: 스트레스 몬스터가 당신의 걱정을 완전히 씹어 삼켰습니다! 잔여물 0%!';
    render();
  }, 4600));
}

function startDrift() {
  if (state.forest.text.length < 20 || state.forest.status !== 'idle') return;
  clearForestTimers();
  state.forest.status = 'bottling';
  state.forest.bottlePhase = 'floating';
  addShieldPoints(10, '+10 SP');
  render();
  forestTimers.push(setTimeout(() => {
    state.forest.bottlePhase = 'fading';
    render();
  }, 4200));
  forestTimers.push(setTimeout(() => {
    state.forest.status = 'bottled';
    state.forest.bottlePhase = 'done';
    state.forest.successMessage = '🌊 SYSTEM: 유리병은 바다 멀리 평온하게 흘러가고 있습니다. 다 잊어버리세요!';
    render();
  }, 5400));
}

function resetForest() {
  clearForestTimers();
  state.forest = {
    text: '',
    status: 'idle',
    successMessage: '',
    monsterPhase: 'shaking',
    chomps: 0,
    particles: [],
    bottlePhase: 'floating',
  };
  render();
}

function makeParticles(text) {
  const colors = ['#DC2626', '#1D4ED8', '#D97706', '#7C3AED', '#065F46'];
  return (text || '스트레스').slice(0, 24).split('').map((char, index) => ({
    id: index,
    char,
    startX: 2 + Math.random() * 25,
    startY: 15 + Math.random() * 65,
    delay: index * 90,
    size: 12 + Math.random() * 7,
    color: colors[index % colors.length],
    py: Math.round((Math.random() - 0.5) * 70),
  }));
}

function startQuest(id) {
  clearQuestTimer();
  state.quest.activeQuest = id;
  state.quest.timeLeft = 10;
  state.quest.inputVal = '';
  render();
  questTimer = setInterval(() => {
    if (state.quest.activeQuest === null) {
      clearQuestTimer();
      return;
    }
    state.quest.timeLeft = Math.max(0, state.quest.timeLeft - 1);
    render();
    if (state.quest.timeLeft <= 0) clearQuestTimer();
  }, 1000);
}

function completeQuest(id) {
  const quest = QUESTS.find((q) => q.id === id);
  if (!quest) return;
  if (quest.requiresInput && state.quest.inputVal.length < 5) return;
  if (!state.completedQuests.includes(id)) state.completedQuests.push(id);
  state.quest.activeQuest = null;
  state.quest.timeLeft = 10;
  state.quest.inputVal = '';
  clearQuestTimer();
  addShieldPoints(30, '+30 SP 획득!', '오글거림을 이겨냈어요. 대단해요!');
  saveState();
  render();
}

function resetQuest(id) {
  state.completedQuests = state.completedQuests.filter((questId) => questId !== id);
  saveState();
  render();
}

function renderBottleCanvas(phase) {
  return `
    <div class="bottle-canvas-wrap">
      <svg viewBox="0 0 100 30" preserveAspectRatio="none" class="bottle-waves" aria-hidden="true">
        <defs>
          <linearGradient id="waveGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#DBEAFE"></stop>
            <stop offset="100%" stop-color="#BFDBFE"></stop>
          </linearGradient>
        </defs>
        <rect width="100" height="30" fill="url(#waveGrad)"></rect>
        <path d="M0,14 C10,10 20,18 30,14 C40,10 50,18 60,14 C70,10 80,18 90,14 C95,12 98,13 100,14 L100,30 L0,30 Z" fill="#93C5FD" opacity="0.5"></path>
        <path d="M0,17 C8,13 18,21 28,17 C38,13 48,21 58,17 C68,13 78,21 88,17 C94,14 97,16 100,17 L100,30 L0,30 Z" fill="#3B82F6" opacity="0.25"></path>
        <path d="M0,22 C12,19 22,25 34,22 C46,19 56,25 68,22 C80,19 90,25 100,22 L100,30 L0,30 Z" fill="#DC2626" opacity="0.15"></path>
      </svg>
      <div class="bottle-floater" style="opacity:${phase === 'fading' ? 0 : 1}" aria-label="유리병 애니메이션">
        <svg width="72" height="96" viewBox="0 0 72 96" fill="none" xmlns="http://www.w3.org/2000/svg" class="bottle-bob-svg">
          <g stroke-linecap="round" stroke-linejoin="round">
            <rect x="29" y="2" width="14" height="8" rx="2" stroke="#374151" stroke-width="2" fill="none"></rect>
            <path d="M25 10 C20 16 18 22 18 30 L18 78 C18 84 22 88 28 88 L44 88 C50 88 54 84 54 78 L54 30 C54 22 52 16 47 10 Z" stroke="#374151" stroke-width="2" fill="rgba(186,230,253,0.35)"></path>
            <path d="M18 50 L54 50" stroke="#374151" stroke-width="1" stroke-dasharray="3 2" opacity="0.3"></path>
            <path d="M21 30 C21 30 26 34 36 34 C46 34 51 30 51 30" stroke="#60A5FA" stroke-width="1.5" fill="none" opacity="0.6"></path>
            <path d="M19.5 60 C19.5 60 25 64 36 64 C47 64 52.5 60 52.5 60" stroke="#60A5FA" stroke-width="1" fill="none" opacity="0.4"></path>
            <g transform="translate(27, 38)">
              <rect x="0" y="0" width="18" height="22" rx="2" fill="#FEF3C7" stroke="#D97706" stroke-width="1.5"></rect>
              <path d="M4 6 L14 6" stroke="#D97706" stroke-width="1.2"></path>
              <path d="M4 10 L14 10" stroke="#D97706" stroke-width="1.2"></path>
              <path d="M4 14 L10 14" stroke="#D97706" stroke-width="1.2"></path>
              <path d="M9 0 C9 0 9 -3 9 -5 Q9 -8 12 -8 Q15 -8 15 -5" stroke="#D97706" stroke-width="1.2" fill="none"></path>
            </g>
          </g>
        </svg>
      </div>
    </div>
  `;
}

function renderMonsterCanvas(f) {
  const phase = f.monsterPhase;
  const mouthOpen = f.chomps % 2 === 0;
  return `
    <div class="monster-canvas-wrap">
      <div class="monster-scene">
        ${phase === 'eating' ? f.particles.map((p) => `
          <div class="monster-particle" style="left:${p.startX}%; top:${p.startY}%; font-size:${p.size}px; color:${p.color}; animation-delay:${p.delay}ms; --py:${p.py}px;">${escapeHtml(p.char)}</div>
        `).join('') : ''}
        ${phase === 'shaking' ? '<div class="monster-shockwave"></div>' : ''}
        <div class="monster-body ${phase === 'shaking' ? 'monster-shake' : ''} ${phase === 'burping' ? 'monster-burp' : ''}">
          ${monsterSvg(phase, mouthOpen)}
        </div>
        ${phase === 'burping' ? '<div class="monster-bubble"><span>꺼억~! 맛있었어요 😈</span></div>' : ''}
      </div>
    </div>
  `;
}

function monsterSvg(phase, mouthOpen) {
  const brows = phase !== 'burping'
    ? '<path d="M40 42 L60 49" stroke="#0D0D0D" stroke-width="4.5" stroke-linecap="round"></path><path d="M110 42 L90 49" stroke="#0D0D0D" stroke-width="4.5" stroke-linecap="round"></path>'
    : '<path d="M40 45 Q50 40 60 46" stroke="#0D0D0D" stroke-width="3.5" stroke-linecap="round" fill="none"></path><path d="M110 45 Q100 40 90 46" stroke="#0D0D0D" stroke-width="3.5" stroke-linecap="round" fill="none"></path>';
  const mouth = mouthOpen
    ? '<g><path d="M58 86 Q75 106 92 86" fill="#1A0A00" stroke="#0D0500" stroke-width="2"></path><path d="M62 86 L65 96 L68 86" fill="#F5F5DC"></path><path d="M72 88 L75 99 L78 88" fill="#F5F5DC"></path><path d="M82 88 L85 96 L88 86" fill="#F5F5DC"></path><ellipse cx="75" cy="98" rx="10" ry="6" fill="#CC3344"></ellipse></g>'
    : '<path d="M60 88 Q75 95 90 88" stroke="#8B1111" stroke-width="2.5" stroke-linecap="round" fill="none"></path>';
  const stars = phase === 'burping'
    ? '<g><text x="110" y="30" font-size="16" class="burp-star-1">✨</text><text x="22" y="28" font-size="14" class="burp-star-2">⭐</text><text x="65" y="12" font-size="13" class="burp-star-3">💫</text></g>'
    : '';
  return `
    <svg width="155" height="210" viewBox="0 0 155 210" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="6" y="30" width="9" height="85" rx="4" fill="#7C4A1E" stroke="#4A2C0A" stroke-width="1.5"></rect>
      <path d="M6 55 L15 55 M6 63 L15 63 M6 71 L15 71 M6 79 L15 79" stroke="#5C3010" stroke-width="2" stroke-linecap="round"></path>
      <circle cx="10" cy="26" r="22" fill="#6B6B6B" stroke="#3A3A3A" stroke-width="2"></circle>
      <circle cx="10" cy="26" r="15" fill="#7E7E7E" stroke="#4A4A4A" stroke-width="1.5"></circle>
      <circle cx="10" cy="26" r="8" fill="#8C8C8C"></circle>
      <polygon points="10,0 6,14 14,14" fill="#9B9B9B" stroke="#555" stroke-width="1"></polygon>
      <polygon points="32,26 18,22 18,30" fill="#9B9B9B" stroke="#555" stroke-width="1"></polygon>
      <polygon points="10,52 6,38 14,38" fill="#9B9B9B" stroke="#555" stroke-width="1"></polygon>
      <polygon points="28,6 16,14 20,20" fill="#9B9B9B" stroke="#555" stroke-width="1"></polygon>
      <polygon points="28,46 20,32 16,38" fill="#9B9B9B" stroke="#555" stroke-width="1"></polygon>
      <circle cx="10" cy="26" r="5" fill="#AAA" stroke="#555" stroke-width="1"></circle>

      <path d="M52 162 L46 163 L42 200 L62 200 L62 162" fill="#3A2E1A" stroke="#221A0A" stroke-width="1.5"></path>
      <path d="M38 196 C34 196 30 198 30 204 C30 208 35 210 48 210 C61 210 66 207 66 203 L66 196 Z" fill="#2A1A08" stroke="#140C02" stroke-width="1.5"></path>
      <rect x="46" y="198" width="10" height="6" rx="1" fill="#B8860B" stroke="#8B6914" stroke-width="1"></rect>
      <path d="M97 162 L103 163 L107 200 L87 200 L87 162" fill="#3A2E1A" stroke="#221A0A" stroke-width="1.5"></path>
      <path d="M83 196 L83 203 C83 207 88 210 101 210 C114 210 119 208 119 204 C119 198 115 196 111 196 Z" fill="#2A1A08" stroke="#140C02" stroke-width="1.5"></path>
      <rect x="90" y="198" width="10" height="6" rx="1" fill="#B8860B" stroke="#8B6914" stroke-width="1"></rect>

      <path d="M32 95 C27 105 25 135 28 158 L75 165 L122 158 C125 135 123 105 118 95 Z" fill="#C41E1E" stroke="#8B1111" stroke-width="2"></path>
      <path d="M75 100 L75 140" stroke="#8B1111" stroke-width="2" stroke-linecap="round" opacity="0.4"></path>
      <path d="M45 115 Q75 125 105 115" stroke="#8B1111" stroke-width="1.5" stroke-linecap="round" opacity="0.35"></path>
      <path d="M44 130 Q75 140 106 130" stroke="#8B1111" stroke-width="1.5" stroke-linecap="round" opacity="0.3"></path>
      <rect x="28" y="148" width="96" height="16" rx="4" fill="#7C4A1E" stroke="#4A2C0A" stroke-width="2"></rect>
      <circle cx="42" cy="156" r="3" fill="#B8860B" stroke="#8B6914" stroke-width="1"></circle>
      <circle cx="108" cy="156" r="3" fill="#B8860B" stroke="#8B6914" stroke-width="1"></circle>
      <rect x="67" y="150" width="18" height="12" rx="3" fill="#D4A017" stroke="#8B6914" stroke-width="1.5"></rect>
      <rect x="70" y="153" width="12" height="6" rx="1" fill="#B8860B"></rect>

      <path d="M32 98 C20 90 12 80 11 68" stroke="#C41E1E" stroke-width="18" stroke-linecap="round" fill="none"></path>
      <path d="M11 68 C10 54 10 44 10 36" stroke="#C41E1E" stroke-width="14" stroke-linecap="round" fill="none"></path>
      <rect x="3" y="84" width="16" height="13" rx="6" fill="#C41E1E" stroke="#8B1111" stroke-width="1.5"></rect>
      <rect x="3" y="95" width="16" height="5" rx="2" fill="#7C4A1E" stroke="#4A2C0A" stroke-width="1"></rect>
      <path d="M118 98 C130 90 138 110 136 128" stroke="#C41E1E" stroke-width="18" stroke-linecap="round" fill="none"></path>
      <path d="M136 128 C136 140 134 150 133 158" stroke="#C41E1E" stroke-width="14" stroke-linecap="round" fill="none"></path>
      <ellipse cx="133" cy="162" rx="10" ry="9" fill="#C41E1E" stroke="#8B1111" stroke-width="1.5"></ellipse>
      <rect x="123" y="166" width="20" height="5" rx="2" fill="#7C4A1E" stroke="#4A2C0A" stroke-width="1"></rect>
      <ellipse cx="30" cy="94" rx="16" ry="10" fill="#4A2C0A" stroke="#2A1405" stroke-width="1.5" transform="rotate(-25 30 94)"></ellipse>
      <polygon points="18,82 22,73 26,82" fill="#8C8C8C" stroke="#444" stroke-width="1"></polygon>
      <polygon points="28,79 32,70 36,79" fill="#8C8C8C" stroke="#444" stroke-width="1"></polygon>
      <ellipse cx="120" cy="94" rx="16" ry="10" fill="#4A2C0A" stroke="#2A1405" stroke-width="1.5" transform="rotate(25 120 94)"></ellipse>
      <polygon points="114,79 118,70 122,79" fill="#8C8C8C" stroke="#444" stroke-width="1"></polygon>
      <polygon points="124,82 128,73 132,82" fill="#8C8C8C" stroke="#444" stroke-width="1"></polygon>

      <path d="M63 84 L66 96 L84 96 L87 84" fill="#C41E1E" stroke="#8B1111" stroke-width="1.5"></path>
      <ellipse cx="75" cy="55" rx="40" ry="38" fill="#C41E1E" stroke="#8B1111" stroke-width="2.5"></ellipse>
      <path d="M45 68 Q46 92 56 96 Q75 104 94 96 Q104 92 105 68" fill="#C41E1E" stroke="#8B1111" stroke-width="2"></path>
      <path d="M44 34 C36 18 42 2 50 14 L52 34" fill="#1A1A1A" stroke="#0D0D0D" stroke-width="1.5" stroke-linejoin="round"></path>
      <ellipse cx="47" cy="16" rx="6" ry="10" fill="#1A1A1A" stroke="#0D0D0D" stroke-width="1.5" transform="rotate(-10 47 16)"></ellipse>
      <path d="M106 34 C114 18 108 2 100 14 L98 34" fill="#1A1A1A" stroke="#0D0D0D" stroke-width="1.5" stroke-linejoin="round"></path>
      <ellipse cx="103" cy="16" rx="6" ry="10" fill="#1A1A1A" stroke="#0D0D0D" stroke-width="1.5" transform="rotate(10 103 16)"></ellipse>
      <path d="M36 52 C28 46 26 60 32 65 L40 61" fill="#C41E1E" stroke="#8B1111" stroke-width="1.5"></path>
      <path d="M114 52 C122 46 124 60 118 65 L110 61" fill="#C41E1E" stroke="#8B1111" stroke-width="1.5"></path>
      <circle cx="29" cy="60" r="4.5" fill="none" stroke="#D4A017" stroke-width="2.5"></circle>
      ${brows}
      <ellipse cx="58" cy="57" rx="11" ry="10" fill="#FF4500"></ellipse>
      <ellipse cx="92" cy="57" rx="11" ry="10" fill="#FF4500"></ellipse>
      <circle cx="60" cy="58" r="6" fill="#1A0A00"></circle>
      <circle cx="94" cy="58" r="6" fill="#1A0A00"></circle>
      <circle cx="62" cy="55" r="2" fill="white" opacity="0.8"></circle>
      <circle cx="96" cy="55" r="2" fill="white" opacity="0.8"></circle>
      <ellipse cx="58" cy="57" rx="11" ry="10" fill="none" stroke="#FF6B00" stroke-width="2" opacity="0.6"></ellipse>
      <ellipse cx="92" cy="57" rx="11" ry="10" fill="none" stroke="#FF6B00" stroke-width="2" opacity="0.6"></ellipse>
      <path d="M67 72 Q75 78 83 72" stroke="#8B1111" stroke-width="2.5" stroke-linecap="round" fill="none"></path>
      <ellipse cx="69" cy="71" rx="4" ry="3" fill="#8B1111" opacity="0.45"></ellipse>
      <ellipse cx="81" cy="71" rx="4" ry="3" fill="#8B1111" opacity="0.45"></ellipse>
      <path d="M62 88 L56 105 L64 100" fill="#F5DEB3" stroke="#C8B840" stroke-width="1.2" stroke-linejoin="round"></path>
      <path d="M88 88 L94 105 L86 100" fill="#F5DEB3" stroke="#C8B840" stroke-width="1.2" stroke-linejoin="round"></path>
      ${mouth}
      <path d="M46 54 L40 62" stroke="#DC2626" stroke-width="2.5" stroke-linecap="round" opacity="0.8"></path>
      <path d="M50 56 L46 62" stroke="#DC2626" stroke-width="1.5" stroke-linecap="round" opacity="0.6"></path>
      <path d="M104 54 L110 62" stroke="#DC2626" stroke-width="2.5" stroke-linecap="round" opacity="0.8"></path>
      <path d="M100 56 L104 62" stroke="#DC2626" stroke-width="1.5" stroke-linecap="round" opacity="0.6"></path>
      <ellipse cx="75" cy="207" rx="45" ry="4" fill="#8B1111" opacity="0.25"></ellipse>
      ${stars}
    </svg>
  `;
}

render();
