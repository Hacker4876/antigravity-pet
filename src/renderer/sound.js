(function () {
  let ctx = null;

  function ensureCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'sine', gainVal = 0.055, delay = 0, slideTo = null) {
    const audio = ensureCtx();
    if (!audio) return;
    const now = audio.currentTime + delay;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) {
      osc.frequency.exponentialRampToValueAtTime(slideTo, now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  window.PetSound = {
    enabled: true,
    play(kind) {
      if (!this.enabled) return;
      try {
        switch (kind) {
          case 'pet':
            tone(580, 0.11, 'sine', 0.05, 0, 860);
            tone(780, 0.13, 'triangle', 0.04, 0.08, 1020);
            break;
          case 'celebrate':
            tone(523.25, 0.12, 'triangle', 0.055, 0);
            tone(659.25, 0.12, 'triangle', 0.055, 0.09);
            tone(783.99, 0.22, 'sine', 0.06, 0.18);
            break;
          case 'error':
            tone(240, 0.16, 'sawtooth', 0.035, 0, 175);
            tone(180, 0.2, 'triangle', 0.04, 0.12, 130);
            break;
          case 'click':
            tone(480, 0.055, 'sine', 0.035, 0, 560);
            break;
          case 'switch':
            tone(420, 0.09, 'sine', 0.045, 0, 740);
            break;
          default:
            break;
        }
      } catch {
        // Ignore audio failures
      }
    },
  };
})();
