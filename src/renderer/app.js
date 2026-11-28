(function () {
  const petWrap = document.getElementById('pet-wrap');
  const petHit = document.getElementById('pet-hit');
  const speechBubble = document.getElementById('speech-bubble');
  const particlesLayer = document.getElementById('particles-layer');

  const btnChat = document.getElementById('btn-chat');
  const btnVoice = document.getElementById('btn-voice');
  const btnBell = document.getElementById('btn-bell');
  const bellBadge = document.getElementById('bell-badge');

  const chatPopover = document.getElementById('chat-popover');
  const notifPopover = document.getElementById('notif-popover');
  const agStatusDot = document.getElementById('ag-status-dot');
  const agStatusText = document.getElementById('ag-status-text');
  const skinToggleBtn = document.getElementById('skin-toggle-btn');

  const promptForm = document.getElementById('prompt-form');
  const promptInput = document.getElementById('prompt-input');
  const modelSelect = document.getElementById('model-select');
  const promptHint = document.getElementById('prompt-hint');
  const sendPromptBtn = document.getElementById('send-prompt-btn');
  const refreshChatsBtn = document.getElementById('refresh-chats-btn');
  const recentList = document.getElementById('recent-list');

  const notifList = document.getElementById('notif-list');
  const clearNotifsBtn = document.getElementById('clear-notifs-btn');
  const waveBars = Array.from(document.querySelectorAll('.wb'));

  let currentSkin = 'cloud-cli';
  let currentState = 'idle';
  let isDragging = false;
  let ignoreMouse = true;
  let activePopover = null;
  let stateResetTimer = null;
  let sleepTimer = null;
  let bubbleTimer = null;
  let isListening = false;
  let audioStream = null;
  let analyserRaf = null;

  const PET_PHRASES = [
    'Привет! Чем помочь?',
    'Мур-р, я на связи!',
    'Готов к коду >_',
    'Ты лучший разработчик!',
    'Полетели в Antigravity!',
  ];

  // ---------- Mouse Click-Through ----------
  function setIgnoreMouse(ignore) {
    if (ignoreMouse === ignore) return;
    ignoreMouse = ignore;
    window.petApi.setIgnoreMouse(ignore);
  }

  window.addEventListener('mousemove', (e) => {
    if (isDragging) {
      setIgnoreMouse(false);
      return;
    }
    const el = document.elementFromPoint(e.clientX, e.clientY);
    const overInteractive = Boolean(el && el.closest('.interactive'));
    setIgnoreMouse(!overInteractive);
  });

  document.addEventListener('mouseleave', () => {
    if (!isDragging && !activePopover) {
      setIgnoreMouse(true);
    }
  });

  // ---------- Rendering & State ----------
  function renderPet() {
    petWrap.innerHTML = window.PetSkins.render(currentSkin, currentState);
    petWrap.className = `pet-wrap state-${currentState}`;
  }

  function showBubble(text, ms = 2800) {
    clearTimeout(bubbleTimer);
    if (!text) {
      speechBubble.classList.add('hidden');
      return;
    }
    speechBubble.textContent = text;
    speechBubble.classList.remove('hidden');
    if (ms > 0) {
      bubbleTimer = setTimeout(() => {
        speechBubble.classList.add('hidden');
      }, ms);
    }
  }

  function spawnParticles(chars, color, count = 4) {
    for (let i = 0; i < count; i += 1) {
      const span = document.createElement('span');
      span.className = 'particle';
      span.textContent = chars[i % chars.length];
      span.style.color = color;
      span.style.left = `${45 + Math.random() * 120}px`;
      span.style.bottom = `${55 + Math.random() * 35}px`;
      span.style.setProperty('--tx1', `${(Math.random() - 0.5) * 26}px`);
      span.style.setProperty('--tx2', `${(Math.random() - 0.5) * 44}px`);
      span.style.animationDelay = `${i * 75}ms`;
      particlesLayer.appendChild(span);
      setTimeout(() => span.remove(), 1200);
    }
  }

  function scheduleIdleAndSleep() {
    clearTimeout(sleepTimer);
    sleepTimer = setTimeout(() => {
      if (!isDragging && !activePopover && currentState === 'idle') {
        setLocalState('sleeping', 'zZz…', 0);
        spawnParticles(['z', 'Z', 'z'], '#93c5fd', 3);
      }
    }, 60000);
  }

  function setLocalState(state, bubbleText = '', revertMs = 3500) {
    currentState = state;
    renderPet();
    if (bubbleText) showBubble(bubbleText, revertMs || 3000);

    clearTimeout(stateResetTimer);
    if (revertMs > 0 && state !== 'idle' && state !== 'sleeping') {
      stateResetTimer = setTimeout(() => {
        currentState = 'idle';
        renderPet();
        scheduleIdleAndSleep();
      }, revertMs);
    } else if (state === 'idle') {
      scheduleIdleAndSleep();
    }
  }

  function updateConnectionStatus(status) {
    const apiConnected = Boolean(status && (status.apiConnected ?? status.connected));
    const hooksConnected = Boolean(status && status.hooksConnected);
    agStatusDot.classList.toggle('connected', apiConnected);
    agStatusDot.classList.toggle('hooks', !apiConnected && hooksConnected);
    if (apiConnected) {
      agStatusText.textContent = 'API + хуки';
    } else if (hooksConnected) {
      agStatusText.textContent = 'хуки активны';
    } else {
      agStatusText.textContent = 'ожидание хука';
    }
  }

  function applySnapshot(snap, meta = {}) {
    if (!snap) return;
    currentSkin = snap.skin || 'cloud-cli';
    window.PetSound.enabled = snap.soundEnabled !== false;

    updateConnectionStatus(snap);

    const unread = Number(snap.unreadCount || 0);
    if (unread > 0) {
      bellBadge.textContent = unread > 99 ? '99+' : String(unread);
      bellBadge.classList.remove('hidden');
    } else {
      bellBadge.classList.add('hidden');
    }

    renderNotifications(snap.notifications || []);

    const nextState = snap.state || 'idle';
    if (meta.eventName === 'Stop' && nextState === 'celebrate') {
      setLocalState('celebrate', snap.subtitle || 'Задача выполнена!', 3600);
      spawnParticles(['✦', '★', '✦', '✨'], '#7be9ff', 5);
      window.PetSound.play('celebrate');
    } else if (nextState === 'error') {
      setLocalState('error', snap.subtitle || 'Ошибка', 3600);
      spawnParticles(['!', '×', '!'], '#fb7185', 3);
      window.PetSound.play('error');
    } else if (nextState === 'working') {
      setLocalState('working', snap.subtitle || 'Работаю…', 4500);
      if (snap.toolCategory === 'code') spawnParticles(['{ }', '>_'], '#7be9ff', 2);
      else if (snap.toolCategory === 'terminal') spawnParticles(['$_', '>_'], '#38bdf8', 2);
    } else if (nextState === 'thinking') {
      setLocalState('thinking', snap.subtitle || 'Думаю…', 12000);
    } else if (nextState === 'greet') {
      setLocalState('greet', snap.subtitle || 'Привет!', 2600);
      spawnParticles(['✦', '👋'], '#7be9ff', 3);
    } else if (nextState === 'sleeping') {
      setLocalState('sleeping', 'zZz…', 0);
    } else {
      currentState = nextState;
      renderPet();
      scheduleIdleAndSleep();
    }
  }

  // ---------- Eye Parallax ----------
  setInterval(async () => {
    if (isDragging || currentState === 'sleeping' || currentState === 'error') return;
    const face = document.getElementById('face-group');
    if (!face) return;
    try {
      const rel = await window.petApi.getCursorRel();
      const cx = rel.w / 2;
      const cy = rel.h - 125;
      const dx = Math.max(-1, Math.min(1, (rel.x - cx) / 260));
      const dy = Math.max(-1, Math.min(1, (rel.y - cy) / 260));
      face.setAttribute('transform', `translate(${(dx * 3.6).toFixed(2)}, ${(dy * 2.4).toFixed(2)})`);
    } catch {
      // ignore
    }
  }, 45);

  // ---------- Pet Dragging / Petting / Double-click / Context Menu ----------
  let downPos = null;
  let winStart = null;
  let dragMoved = false;
  let clickTimer = null;

  petHit.addEventListener('mousedown', async (e) => {
    if (e.button === 2) {
      window.petApi.showContextMenu();
      return;
    }
    if (e.button !== 0) return;

    downPos = { x: e.screenX, y: e.screenY };
    dragMoved = false;
    winStart = await window.petApi.getWindowPos();

    const onMove = (mv) => {
      if (!downPos || !winStart) return;
      const dx = mv.screenX - downPos.x;
      const dy = mv.screenY - downPos.y;
      if (!dragMoved && Math.hypot(dx, dy) > 5) {
        dragMoved = true;
        isDragging = true;
        petHit.classList.add('dragging');
        setLocalState('dragging', '', 0);
      }
      if (dragMoved) {
        window.petApi.setWindowPos(winStart.x + dx, winStart.y + dy);
      }
    };

    const onUp = async () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (dragMoved) {
        isDragging = false;
        petHit.classList.remove('dragging');
        await window.petApi.dragEnd();
        setLocalState('idle', '', 0);
      }
      downPos = null;
      winStart = null;
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  });

  petHit.addEventListener('click', () => {
    if (dragMoved) return;
    if (clickTimer) return;
    clickTimer = setTimeout(() => {
      clickTimer = null;
      const phrase = PET_PHRASES[Math.floor(Math.random() * PET_PHRASES.length)];
      setLocalState('petting', phrase, 2200);
      spawnParticles(['♥', '✦', '♥', '★'], '#fb7185', 4);
      window.PetSound.play('pet');
    }, 210);
  });

  petHit.addEventListener('dblclick', async () => {
    clearTimeout(clickTimer);
    clickTimer = null;
    const nextSkin = currentSkin === 'cloud-cli' ? 'antigravity' : 'cloud-cli';
    const snap = await window.petApi.updateConfig({ skin: nextSkin });
    applySnapshot(snap);
    spawnParticles(['✦', '★', '✨'], '#7be9ff', 5);
    window.PetSound.play('switch');
    showBubble(nextSkin === 'cloud-cli' ? 'Скин: Cloud CLI >_' : 'Скин: Antigravity', 2200);
  });

  // ---------- Popovers ----------
  function openPopover(which) {
    if (activePopover === which) {
      closePopovers();
      return;
    }
    activePopover = which;
    chatPopover.classList.toggle('hidden', which !== 'chat');
    notifPopover.classList.toggle('hidden', which !== 'notif');
    btnChat.classList.toggle('active', which === 'chat');
    btnBell.classList.toggle('active', which === 'notif');
    window.PetSound.play('click');

    if (which === 'chat') {
      promptInput.focus();
      refreshConversations();
    } else if (which === 'notif') {
      window.petApi.markRead().then((snap) => applySnapshot(snap));
    }
  }

  function closePopovers() {
    activePopover = null;
    chatPopover.classList.add('hidden');
    notifPopover.classList.add('hidden');
    btnChat.classList.remove('active');
    btnBell.classList.remove('active');
  }

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => closePopovers());
  });

  btnChat.addEventListener('click', () => openPopover('chat'));
  btnBell.addEventListener('click', () => openPopover('notif'));

  skinToggleBtn.addEventListener('click', async () => {
    const nextSkin = currentSkin === 'cloud-cli' ? 'antigravity' : 'cloud-cli';
    const snap = await window.petApi.updateConfig({ skin: nextSkin });
    applySnapshot(snap);
    window.PetSound.play('switch');
  });

  // ---------- Conversations API UI ----------
  async function refreshConversations() {
    const status = await window.petApi.getAgStatus();
    updateConnectionStatus(status);

    recentList.innerHTML = '<div class="empty-msg">Загрузка…</div>';
    try {
      const res = await window.petApi.listConversations();
      const items = Array.isArray(res) ? res : (res && Array.isArray(res.items) ? res.items : []);
      if (res && res.ok === false && res.error) {
        recentList.innerHTML = `<div class="empty-msg">${res.error}</div>`;
        return;
      }
      if (items.length === 0) {
        if (res && res.mode === 'hooks') {
          recentList.innerHTML = '<div class="empty-msg">Запросы из этого окна копируются в буфер и открывают Antigravity (Ctrl+V).</div>';
        } else {
          recentList.innerHTML = '<div class="empty-msg">Нет недавних чатов.</div>';
        }
        return;
      }
      recentList.innerHTML = '';
      for (const item of items) {
        const div = document.createElement('div');
        div.className = 'recent-item';
        const isRunning = item.runState === 'RUN_STATE_RUNNING';
        div.innerHTML = `
          <div class="recent-item-row">
            <span class="recent-title"></span>
            <span class="run-pill ${isRunning ? 'running' : ''}">${isRunning ? 'в работе' : 'готово'}</span>
          </div>
        `;
        div.querySelector('.recent-title').textContent = item.title || 'Без названия';
        recentList.appendChild(div);
      }
    } catch (err) {
      recentList.innerHTML = `<div class="empty-msg">${err.message}</div>`;
    }
  }

  refreshChatsBtn.addEventListener('click', refreshConversations);

  promptInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      promptForm.requestSubmit();
    }
  });

  promptForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const text = promptInput.value.trim();
    if (!text) return;

    sendPromptBtn.disabled = true;
    promptHint.className = 'prompt-hint';
    promptHint.textContent = 'Отправка…';

    try {
      const res = await window.petApi.createConversation(text, modelSelect.value);
      if (!res || res.ok === false) {
        promptHint.className = 'prompt-hint error';
        promptHint.textContent = (res && res.error) || 'Не удалось отправить запрос.';
        window.PetSound.play('error');
        return;
      }

      promptInput.value = '';
      promptHint.className = 'prompt-hint ok';
      promptHint.textContent = res.mode === 'clipboard'
        ? (res.message || 'Скопировано и открыт Antigravity — нажмите Ctrl+V')
        : 'Чат запущен в Antigravity!';
      window.PetSound.play('switch');
      refreshConversations();
    } catch (err) {
      promptHint.className = 'prompt-hint error';
      promptHint.textContent = err.message;
      window.PetSound.play('error');
    } finally {
      sendPromptBtn.disabled = false;
    }
  });

  // ---------- Notifications UI ----------
  function formatTime(iso) {
    try {
      return new Date(iso).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  }

  function renderNotifications(items) {
    if (!items || items.length === 0) {
      notifList.innerHTML = '<div class="empty-msg">Пока нет уведомлений.</div>';
      return;
    }
    notifList.innerHTML = '';
    for (const item of items) {
      const div = document.createElement('div');
      div.className = `notif-item ${item.type || 'info'}`;
      div.innerHTML = `
        <div class="recent-item-row">
          <span class="notif-title"></span>
          <span class="notif-time">${formatTime(item.timestamp)}</span>
        </div>
        <div class="notif-body"></div>
      `;
      div.querySelector('.notif-title').textContent = item.title || 'Событие';
      div.querySelector('.notif-body').textContent = item.body || '';
      notifList.appendChild(div);
    }
  }

  clearNotifsBtn.addEventListener('click', async () => {
    const snap = await window.petApi.clearNotifications();
    applySnapshot(snap);
  });

  // ---------- Voice Input + Waveform Visualizer ----------
  function resetWaveBars() {
    const base = [
      [10, 14],
      [7, 17],
      [5, 19],
      [9, 15],
    ];
    waveBars.forEach((bar, i) => {
      bar.setAttribute('y1', base[i][0]);
      bar.setAttribute('y2', base[i][1]);
    });
  }

  async function startMicVisualizer() {
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const src = audioCtx.createMediaStreamSource(audioStream);
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 32;
      src.connect(analyser);
      const data = new Uint8Array(analyser.frequencyBinCount);

      const tick = () => {
        if (!isListening) return;
        analyser.getByteFrequencyData(data);
        const picks = [data[1] || 0, data[3] || 0, data[5] || 0, data[7] || 0];
        picks.forEach((val, idx) => {
          const half = 2 + (val / 255) * 7.5;
          waveBars[idx].setAttribute('y1', (12 - half).toFixed(1));
          waveBars[idx].setAttribute('y2', (12 + half).toFixed(1));
        });
        analyserRaf = requestAnimationFrame(tick);
      };
      tick();
    } catch {
      // Fallback animated wave if mic stream isn't exposed
      let t = 0;
      const tick = () => {
        if (!isListening) return;
        t += 0.18;
        waveBars.forEach((bar, i) => {
          const half = 3 + Math.abs(Math.sin(t + i * 0.9)) * 6;
          bar.setAttribute('y1', (12 - half).toFixed(1));
          bar.setAttribute('y2', (12 + half).toFixed(1));
        });
        analyserRaf = requestAnimationFrame(tick);
      };
      tick();
    }
  }

  function stopMicVisualizer() {
    cancelAnimationFrame(analyserRaf);
    if (audioStream) {
      audioStream.getTracks().forEach((tr) => tr.stop());
      audioStream = null;
    }
    resetWaveBars();
  }

  btnVoice.addEventListener('click', async () => {
    if (isListening) {
      isListening = false;
      btnVoice.classList.remove('listening');
      stopMicVisualizer();
      await window.petApi.stopVoice();
      showBubble('Микрофон выключен', 1600);
      return;
    }

    isListening = true;
    btnVoice.classList.add('listening');
    window.PetSound.play('click');
    setLocalState('thinking', 'Слушаю голос…', 9000);
    startMicVisualizer();

    const res = await window.petApi.startVoice();
    isListening = false;
    btnVoice.classList.remove('listening');
    stopMicVisualizer();

    if (res && res.ok && res.text) {
      if (activePopover !== 'chat') openPopover('chat');
      promptInput.value = res.text;
      promptInput.focus();
      promptHint.className = 'prompt-hint ok';
      promptHint.textContent = 'Распознано — нажмите Enter';
      setLocalState('greet', 'Распознал!', 2200);
    } else if (res && res.unavailable) {
      if (activePopover !== 'chat') openPopover('chat');
      promptInput.focus();
      promptHint.className = 'prompt-hint';
      promptHint.textContent = 'Нажмите Win+H для голосовой диктовки Windows';
      showBubble('Подсказка: Win+H для диктовки', 3200);
    } else {
      showBubble((res && res.error) || 'Речь не распознана', 2400);
    }
  });

  btnVoice.addEventListener('contextmenu', async (e) => {
    e.preventDefault();
    const nextSound = !window.PetSound.enabled;
    const snap = await window.petApi.updateConfig({ soundEnabled: nextSound });
    applySnapshot(snap);
    showBubble(nextSound ? 'Звук включён' : 'Звук выключен', 1800);
    if (nextSound) window.PetSound.play('click');
  });

  // ---------- Init ----------
  window.petApi.onEvent((payload) => {
    applySnapshot(payload.snapshot, payload);
  });

  window.petApi.getState().then((snap) => {
    applySnapshot(snap);
    setLocalState('greet', 'Привет! Я питомец Antigravity', 2600);
  });
})();
