(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // --- Configurable Game URL ---
  function resolveGameUrl() {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = params.get("gameUrl");
    const fromRuntime =
      window.__MUSEUM_CONFIG__ &&
      window.__MUSEUM_CONFIG__.gameUrl &&
      window.__MUSEUM_CONFIG__.gameUrl.trim();
    return fromQuery || fromRuntime || "/game/";
  }

  function applyGameLinks() {
    const gameUrl = resolveGameUrl();
    document.querySelectorAll("[data-game-link]").forEach((link) => {
      link.setAttribute("href", gameUrl);
    });
    const urlLabel = $("resolved-game-url");
    if (urlLabel) urlLabel.textContent = gameUrl;
  }

  // --- 8-bit WebAudio SFX ---
  let sfxEnabled = true;
  let audioCtx = null;

  function playTone(freq, duration = 0.06, type = "square", gainVal = 0.035) {
    if (!sfxEnabled) return;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!audioCtx) audioCtx = new Ctx();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
      gain.gain.setValueAtTime(gainVal, audioCtx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + duration);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + duration);
    } catch {
      // Ignore audio errors if blocked
    }
  }

  function playRestoreChime() {
    playTone(523.25, 0.08, "triangle", 0.05);
    setTimeout(() => playTone(659.25, 0.08, "triangle", 0.05), 75);
    setTimeout(() => playTone(783.99, 0.14, "triangle", 0.055), 150);
  }

  // --- Solarpunk Trixel Sky & Greenhouse Backdrop ---
  function initSolarpunkSky() {
    const canvas = $("solarpunk-sky");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const CELL = 24;
    let pollen = [];
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    function resize() {
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
      pollen = Array.from({ length: 36 }, () => ({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        speedY: 0.25 + Math.random() * 0.45,
        drift: Math.random() * Math.PI * 2,
      }));
    }

    resize();
    window.addEventListener("resize", resize);

    function drawFrame() {
      const w = canvas.width;
      const h = canvas.height;
      const cols = Math.ceil(w / CELL);
      const rows = Math.ceil(h / CELL);

      // Subtle trixel mosaic sky gradient (warm night -> solarpunk dawn)
      for (let r = 0; r < rows; r++) {
        const t = r / Math.max(1, rows - 1);
        for (let c = 0; c < cols; c++) {
          const x = c * CELL;
          const y = r * CELL;
          const shadeA = t < 0.5 ? "#13221c" : "#1a382c";
          const shadeB = t < 0.5 ? "#172b23" : "#224a3a";
          ctx.fillStyle = (r + c) % 2 === 0 ? shadeA : shadeB;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x + CELL, y);
          ctx.lineTo(x, y + CELL);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = (r + c) % 2 === 0 ? shadeB : shadeA;
          ctx.beginPath();
          ctx.moveTo(x + CELL, y);
          ctx.lineTo(x + CELL, y + CELL);
          ctx.lineTo(x, y + CELL);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Golden skylight sun rays
      ctx.fillStyle = "rgba(255, 209, 102, 0.06)";
      ctx.beginPath();
      ctx.moveTo(w * 0.72, 0);
      ctx.lineTo(w * 0.92, 0);
      ctx.lineTo(w * 0.58, h);
      ctx.lineTo(w * 0.35, h);
      ctx.closePath();
      ctx.fill();

      // Floating golden pollen
      pollen.forEach((p) => {
        if (!reducedMotion) {
          p.y -= p.speedY;
          p.drift += 0.02;
          p.x += Math.sin(p.drift) * 0.25;
          if (p.y < -8) {
            p.y = h + 8;
            p.x = Math.random() * w;
          }
        }
        ctx.fillStyle = "rgba(255, 209, 102, 0.65)";
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 4, 4);
      });

      if (!reducedMotion) {
        requestAnimationFrame(drawFrame);
      }
    }

    drawFrame();
  }

  // --- Interactive Exhibit Preview ---
  const PREVIEW_DATA = {
    "2006": {
      wing: "Aile Ouest (2006–2026)",
      speaker: "Archibald — Archive 2006",
      text: "« Première Nuit de l'Info & Essor de l'Open Source » : Hoo-hoo ! C'est ici que tout a commencé : des étudiants, du café et l'envie de résoudre des défis ensemble.",
      isQuiz: false,
    },
    "2034": {
      wing: "Aile Est (2026–2046 Solarpunk)",
      speaker: "Archibald — Mémoire de 2034",
      text: "Mes souvenirs de 2034 s'effacent... Comment l'Humanité a-t-elle guéri les océans ?",
      isQuiz: true,
      choices: [
        "Des récifs bio-imprimés et bioréacteurs marins autonomes",
        "Le pompage de l'eau vers l'espace",
        "La congélation artificielle des mers",
      ],
      correct: 0,
      restoredText: "✦ Restauré ! Des bioréacteurs flottants alimentés par la houle neutralisent les microplastiques et reconstruisent les récifs.",
      hint: "Indice d'Archibald : la solution s'appuie sur le biomimétisme et l'énergie des vagues.",
    },
    "2046": {
      wing: "Aile Est (2026–2046 Solarpunk)",
      speaker: "Archibald — Mémoire de 2046",
      text: "Dernière mémoire de 2046 : quel principe guide l'équilibre entre technologie et biodiversité ?",
      isQuiz: true,
      choices: [
        "Le brevet secret absolu réservé aux stations orbitales",
        "Le Réseau des Communs : savoirs ouverts au service du vivant",
        "L'abandon complet de toute communication scientifique",
      ],
      correct: 1,
      restoredText: "✦ Restauré ! Quarante ans après la première Nuit de l'Info, le logiciel libre et le vivant coexistent en symbiose.",
      hint: "Indice d'Archibald : son nom évoque le partage collectif et les biens communs accessibles à tous.",
    },
  };

  const testedSet = new Set();

  function markTested(id, btn, stateLabel) {
    testedSet.add(id);
    btn.classList.add("done");
    const status = $(`ped-state-${id}`);
    if (status) status.textContent = stateLabel;
    $("preview-counter").textContent = `${testedSet.size} / 3`;
  }

  function setupPreview() {
    const choicesBox = $("preview-choices");

    document.querySelectorAll(".pedestal-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.exhibit;
        const item = PREVIEW_DATA[id];
        if (!item) return;

        $("preview-wing").textContent = item.wing;
        $("preview-speaker").textContent = item.speaker;
        $("preview-text").textContent = item.text;
        choicesBox.innerHTML = "";

        if (!item.isQuiz || testedSet.has(id)) {
          choicesBox.hidden = true;
          if (!item.isQuiz) markTested(id, btn, "Consultée ✓");
          else $("preview-text").textContent = item.restoredText;
          playTone(587.33, 0.08, "triangle", 0.04);
          return;
        }

        choicesBox.hidden = false;
        item.choices.forEach((label, idx) => {
          const choiceBtn = document.createElement("button");
          choiceBtn.type = "button";
          choiceBtn.className = "preview-choice-btn";
          choiceBtn.textContent = `${idx + 1}. ${label}`;
          choiceBtn.addEventListener("click", () => {
            if (idx === item.correct) {
              markTested(id, btn, "Restaurée ✦");
              $("preview-text").textContent = item.restoredText;
              choicesBox.hidden = true;
              playRestoreChime();
            } else {
              $("preview-text").textContent = item.hint;
              playTone(280, 0.07, "sawtooth", 0.025);
            }
          });
          choicesBox.appendChild(choiceBtn);
        });
      });
    });
  }

  // --- 3 Wings Explorer ---
  const WINGS_INFO = {
    west: {
      badge: "AILE OUEST",
      coords: "Tuiles x: 1..14",
      title: "Les Fondations (2006–2026)",
      desc: "Une galerie boisée aux tons ambrés regroupant quatre réussites réelles de l'humanité : Open Source & Nuit de l'Info (2006), CRISPR (2012), vaccins à ARNm (2020) et énergies renouvelables (2025).",
      mood: "Parquet chaud, pierre muséale, cadres dorés",
      actions: "4 socles intacts à consulter avec [E]",
    },
    center: {
      badge: "HALL CENTRAL",
      coords: "Tuiles x: 15..29",
      title: "Hall d'Accueil & Conservateur",
      desc: "Inspiré du musée d'Animal Crossing : tapis bordeaux, vitrines éclairées, panneau d'avancement des 5 œuvres solarpunk et accueil par Archibald le hibou-automate.",
      mood: "Parquet #8c5a3c, murs crème #f4ead5, tapis bordeaux",
      actions: "Parler à Archibald • Consulter le tableau d'avancement",
    },
    east: {
      badge: "AILE EST",
      coords: "Tuiles x: 30..43",
      title: "L'Horizon Solarpunk (2026–2046)",
      desc: "Verrières dorées, lianes pixelisées et canaux turquoise. D'abord voilée de brume, la salle s'illumine et s'emplit de pollen doré à mesure que vous restaurez les 5 œuvres du futur.",
      mood: "Eau turquoise #4ecdc4, feuillage #52b788, reflets #ffd166",
      actions: "5 socles à restaurer via quiz narratifs",
    },
  };

  function setupWingsExplorer() {
    const tabs = document.querySelectorAll(".wing-tab");
    tabs.forEach((tab) => {
      tab.addEventListener("click", () => {
        const key = tab.dataset.wing;
        const info = WINGS_INFO[key];
        if (!info) return;

        tabs.forEach((t) => {
          t.classList.remove("active");
          t.setAttribute("aria-selected", "false");
        });
        tab.classList.add("active");
        tab.setAttribute("aria-selected", "true");
        playTone(660, 0.05, "triangle", 0.035);

        $("wing-badge").textContent = info.badge;
        $("wing-coords").textContent = info.coords;
        $("wing-title").textContent = info.title;
        $("wing-desc").textContent = info.desc;
        $("wing-mood").textContent = info.mood;
        $("wing-actions").textContent = info.actions;
      });
    });
  }

  function setupAudioToggle() {
    const sfxBtn = $("sfx-toggle");
    sfxBtn.addEventListener("click", () => {
      sfxEnabled = !sfxEnabled;
      sfxBtn.textContent = sfxEnabled ? "♪ SFX: ON" : "♪ SFX: OFF";
      sfxBtn.setAttribute("aria-pressed", String(sfxEnabled));
      if (sfxEnabled) playTone(523.25, 0.06, "triangle", 0.035);
    });
  }

  applyGameLinks();
  initSolarpunkSky();
  setupPreview();
  setupWingsExplorer();
  setupAudioToggle();
})();
