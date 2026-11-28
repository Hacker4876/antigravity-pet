(function () {
  function getFaceMarkup(state, skin) {
    const isError = state === 'error';
    const isHappy = state === 'petting' || state === 'celebrate' || state === 'greet';
    const isSleep = state === 'sleeping';
    const isDrag = state === 'dragging';
    const isThink = state === 'thinking';

    const mainColor = isError ? '#ff6b81' : skin === 'antigravity' ? '#93c5fd' : '#7be9ff';

    if (isSleep) {
      return `
        <path d="M51 45 Q55 48 59 45" fill="none" stroke="${mainColor}" stroke-width="2.6" stroke-linecap="round"/>
        <path d="M68 45 Q72 48 76 45" fill="none" stroke="${mainColor}" stroke-width="2.6" stroke-linecap="round"/>
      `;
    }

    if (isHappy) {
      return `
        <path d="M50 47 Q54.5 40 59 47" fill="none" stroke="${mainColor}" stroke-width="2.8" stroke-linecap="round"/>
        <path d="M68 47 Q72.5 40 77 47" fill="none" stroke="${mainColor}" stroke-width="2.8" stroke-linecap="round"/>
        <ellipse cx="48" cy="51" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.65"/>
        <ellipse cx="79" cy="51" rx="3.2" ry="1.8" fill="#fb7185" opacity="0.65"/>
      `;
    }

    if (isDrag) {
      return `
        <circle cx="55" cy="44" r="3.4" fill="none" stroke="${mainColor}" stroke-width="2.6"/>
        <circle cx="72" cy="44" r="3.4" fill="none" stroke="${mainColor}" stroke-width="2.6"/>
        <line x1="60" y1="51" x2="67" y2="51" stroke="${mainColor}" stroke-width="2.4" stroke-linecap="round"/>
      `;
    }

    if (isError) {
      return `
        <path d="M51 40 L58 47 M58 40 L51 47" stroke="${mainColor}" stroke-width="2.8" stroke-linecap="round"/>
        <line x1="66" y1="49" x2="77" y2="49" stroke="${mainColor}" stroke-width="2.8" stroke-linecap="round"/>
      `;
    }

    if (isThink) {
      if (skin === 'antigravity') {
        return `
          <path d="M55 37 L57 42 L62 44 L57 46 L55 51 L53 46 L48 44 L53 42 Z" fill="${mainColor}"/>
          <circle cx="69" cy="46" r="1.8" fill="${mainColor}" opacity="0.9"/>
          <circle cx="75" cy="46" r="1.8" fill="${mainColor}" opacity="0.6"/>
        `;
      }
      return `
        <path d="M51 39 L59 44 L51 49" fill="none" stroke="${mainColor}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
        <circle cx="67" cy="48" r="1.8" fill="${mainColor}"/>
        <circle cx="74" cy="48" r="1.8" fill="${mainColor}" opacity="0.6"/>
      `;
    }

    if (skin === 'antigravity') {
      return `
        <path d="M55 37 L57 42 L62 44 L57 46 L55 51 L53 46 L48 44 L53 42 Z" fill="${mainColor}"/>
        <line class="blink-cursor" x1="67" y1="49" x2="77" y2="49" stroke="${mainColor}" stroke-width="2.8" stroke-linecap="round"/>
      `;
    }

    // Default Cloud CLI >_ face (exact match to screenshot)
    return `
      <path d="M51 39 L60 44.5 L51 50" fill="none" stroke="${mainColor}" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>
      <line class="blink-cursor" x1="66.5" y1="50" x2="77" y2="50" stroke="${mainColor}" stroke-width="3" stroke-linecap="round"/>
    `;
  }

  function renderCloudCli(state) {
    const face = getFaceMarkup(state, 'cloud-cli');
    return `
      <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <radialGradient id="cloudBodyGrad" cx="35%" cy="28%" r="72%">
            <stop offset="0%" stop-color="#8cc7ff"/>
            <stop offset="45%" stop-color="#4b89ff"/>
            <stop offset="85%" stop-color="#2754cf"/>
            <stop offset="100%" stop-color="#1a3b9e"/>
          </radialGradient>
          <radialGradient id="limbGrad" cx="35%" cy="25%" r="75%">
            <stop offset="0%" stop-color="#76b6ff"/>
            <stop offset="55%" stop-color="#3c78f5"/>
            <stop offset="100%" stop-color="#1e44b5"/>
          </radialGradient>
          <linearGradient id="visorGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#18214a"/>
            <stop offset="100%" stop-color="#101533"/>
          </linearGradient>
          <filter id="cyanGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.5" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>

        <!-- Legs -->
        <g id="leg-left">
          <rect x="42" y="96" width="14" height="14" rx="7" fill="url(#limbGrad)" stroke="#142254" stroke-width="2"/>
        </g>
        <g id="leg-right">
          <rect x="64" y="96" width="14" height="14" rx="7" fill="url(#limbGrad)" stroke="#142254" stroke-width="2"/>
        </g>

        <!-- Arms -->
        <g id="arm-left">
          <rect x="28" y="75" width="13" height="22" rx="6.5" transform="rotate(14 34 86)" fill="url(#limbGrad)" stroke="#142254" stroke-width="2"/>
        </g>
        <g id="arm-right">
          <rect x="78" y="75" width="13" height="22" rx="6.5" transform="rotate(-14 84 86)" fill="url(#limbGrad)" stroke="#142254" stroke-width="2"/>
        </g>

        <!-- Torso -->
        <g id="torso">
          <rect x="38" y="68" width="43" height="33" rx="16" fill="url(#cloudBodyGrad)" stroke="#142254" stroke-width="2.2"/>
          <!-- Chest >_ emblem -->
          <path d="M53 81 L58 84 L53 87" fill="none" stroke="#dbeafe" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>
          <line x1="61.5" y1="87.2" x2="67.5" y2="87.2" stroke="#dbeafe" stroke-width="2.1" stroke-linecap="round"/>
        </g>

        <!-- Cloud Head -->
        <g id="head">
          <path d="
            M 34 66
            C 21 65, 16 52, 23 42
            C 19 32, 27 21, 39 22
            C 45 10, 64 9, 73 19
            C 84 16, 96 25, 94 37
            C 103 44, 100 59, 89 63
            C 86 68, 76 70, 60 70
            C 45 70, 38 68, 34 66 Z"
            fill="url(#cloudBodyGrad)"
            stroke="#142254"
            stroke-width="2.3"
            stroke-linejoin="round"
          />
          <!-- Glossy cloud top highlight -->
          <path d="M 38 25 C 46 15, 62 15, 69 22" fill="none" stroke="rgba(255,255,255,0.45)" stroke-width="3" stroke-linecap="round"/>
          <circle cx="29" cy="34" r="3" fill="rgba(255,255,255,0.28)"/>

          <!-- Recessed Dark Visor -->
          <rect x="40" y="28" width="46" height="33" rx="10" fill="url(#visorGrad)" stroke="#23377a" stroke-width="1.6"/>
          <rect x="42" y="29.5" width="42" height="12" rx="7" fill="rgba(255,255,255,0.04)"/>

          <!-- Parallax Face Group -->
          <g id="face-group" filter="url(#cyanGlow)">
            ${face}
          </g>
        </g>
      </svg>
    `;
  }

  function renderAntigravity(state) {
    const face = getFaceMarkup(state, 'antigravity');
    return `
      <svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <linearGradient id="agShell" x1="20%" y1="10%" x2="80%" y2="95%">
            <stop offset="0%" stop-color="#3b4269"/>
            <stop offset="45%" stop-color="#1e243d"/>
            <stop offset="100%" stop-color="#0f1324"/>
          </linearGradient>
          <linearGradient id="agAurora" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stop-color="#38bdf8"/>
            <stop offset="50%" stop-color="#6366f1"/>
            <stop offset="100%" stop-color="#c084fc"/>
          </linearGradient>
          <linearGradient id="agVisor" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stop-color="#090d1b"/>
            <stop offset="100%" stop-color="#131b36"/>
          </linearGradient>
          <filter id="agGlow" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="1.7" result="blur"/>
            <feMerge>
              <feMergeNode in="blur"/>
              <feMergeNode in="SourceGraphic"/>
            </feMerge>
          </filter>
        </defs>

        <!-- Anti-gravity hover ring -->
        <ellipse class="ag-ring" cx="60" cy="105" rx="22" ry="5" fill="none" stroke="url(#agAurora)" stroke-width="2.4"/>
        <ellipse class="ag-ring" cx="60" cy="105" rx="13" ry="2.6" fill="#38bdf8" opacity="0.35"/>

        <!-- Detached levitating hands -->
        <g id="arm-left">
          <ellipse cx="26" cy="79" rx="6.5" ry="9" transform="rotate(16 26 79)" fill="url(#agShell)" stroke="url(#agAurora)" stroke-width="1.8"/>
        </g>
        <g id="arm-right">
          <ellipse cx="94" cy="79" rx="6.5" ry="9" transform="rotate(-16 94 79)" fill="url(#agShell)" stroke="url(#agAurora)" stroke-width="1.8"/>
        </g>

        <!-- Sleek pod body -->
        <g id="torso">
          <path d="M40 68 C40 64, 80 64, 80 68 L76 92 C74 98, 46 98, 44 92 Z" fill="url(#agShell)" stroke="url(#agAurora)" stroke-width="2"/>
          <!-- Antigravity A-delta core badge -->
          <path d="M60 76 L66 87 L62.5 87 L60 82.5 L57.5 87 L54 87 Z" fill="url(#agAurora)"/>
        </g>

        <!-- Head & Aurora Halo -->
        <g id="head">
          <ellipse cx="60" cy="15" rx="18" ry="4.5" fill="none" stroke="url(#agAurora)" stroke-width="2.2" opacity="0.88"/>
          <rect x="29" y="21" width="62" height="46" rx="22" fill="url(#agShell)" stroke="url(#agAurora)" stroke-width="2.2"/>
          <path d="M41 26 C52 22, 68 22, 78 26" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="2.2" stroke-linecap="round"/>

          <!-- Space Visor -->
          <rect x="37" y="29" width="46" height="31" rx="13" fill="url(#agVisor)" stroke="#38bdf8" stroke-opacity="0.45" stroke-width="1.4"/>

          <!-- Parallax Face Group -->
          <g id="face-group" filter="url(#agGlow)">
            ${face}
          </g>
        </g>
      </svg>
    `;
  }

  window.PetSkins = {
    render(skin, state) {
      if (skin === 'antigravity') {
        return renderAntigravity(state);
      }
      return renderCloudCli(state);
    },
  };
})();
