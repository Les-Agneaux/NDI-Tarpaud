(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // --- 8-bit WebAudio SFX ---
  let sfxEnabled = true;
  let audioCtx = null;

  function playTone(freq, duration = 0.06, type = "square", gainVal = 0.04) {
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
      // Ignore audio errors if blocked by browser policy
    }
  }

  function playPickupChime() {
    playTone(523.25, 0.08, "square", 0.045);
    setTimeout(() => playTone(659.25, 0.08, "square", 0.045), 75);
    setTimeout(() => playTone(783.99, 0.14, "square", 0.05), 150);
  }

  // --- Pixel-Art Night Sky Canvas ---
  function initPixelSky() {
    const canvas = $("museum-sky");
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    const PIXEL = 4;
    let cols = 0;
    let rows = 0;
    let stars = [];

    function resize() {
      canvas.width = canvas.parentElement.clientWidth;
      canvas.height = canvas.parentElement.clientHeight;
      cols = Math.ceil(canvas.width / PIXEL);
      rows = Math.ceil(canvas.height / PIXEL);
      stars = Array.from({ length: 65 }, () => ({
        x: Math.floor(Math.random() * cols) * PIXEL,
        y: Math.floor(Math.random() * (rows * 0.72)) * PIXEL,
        phase: Math.random() * Math.PI * 2,
        speed: 0.02 + Math.random() * 0.03
      }));
    }

    resize();
    window.addEventListener("resize", resize);

    function draw() {
      ctx.fillStyle = "#060814";
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Pixel moon
      const mx = Math.floor(canvas.width * 0.82);
      const my = Math.floor(canvas.height * 0.16);
      ctx.fillStyle = "#fde68a";
      ctx.fillRect(mx, my, 28, 28);
      ctx.fillStyle = "#060814";
      ctx.fillRect(mx + 10, my - 4, 20, 20);

      // Twinkling pixel stars
      stars.forEach((s) => {
        s.phase += s.speed;
        const bright = Math.sin(s.phase) > 0.15;
        ctx.fillStyle = bright ? "#e2e8f0" : "#475569";
        ctx.fillRect(s.x, s.y, PIXEL, PIXEL);
      });

      // Museum silhouette roofline
      const baseH = canvas.height;
      ctx.fillStyle = "#0b1124";
      ctx.fillRect(0, baseH - 72, canvas.width, 72);
      ctx.fillStyle = "#16203c";
      for (let x = 24; x < canvas.width; x += 96) {
        ctx.fillRect(x, baseH - 56, 28, 36);
      }

      requestAnimationFrame(draw);
    }

    draw();
  }

  // --- Interactive "Touche Action" Demo ---
  const DEMO_OBJECTS = {
    vase: {
      face: "🏺",
      speaker: "Amphore brisée",
      firstText:
        "Des éclats de terre cuite jonchent le sol. Quelqu'un a bousculé ce piédestal en fuyant vers l'aile Antiquité !",
      repeatText: "Vous avez déjà examiné cet objet.",
      keyItem: null
    },
    portrait: {
      face: "🖼️",
      speaker: "Tableau de travers",
      firstText:
        "Le cadre penche légèrement... Derrière la toile, un code griffonné indique : « 07-00 ».",
      repeatText: "Vous avez déjà examiné cet objet.",
      keyItem: "Note codée (07-00)"
    },
    journal: {
      face: "📔",
      speaker: "Registre de garde",
      firstText:
        "La ronde de minuit a été interrompue à 00h14. Une trace de boue mène tout droit vers le sous-sol.",
      repeatText: "Vous avez déjà examiné cet objet.",
      keyItem: "Extrait du registre"
    },
    key: {
      face: "🗝️",
      speaker: "Clé en laiton",
      firstText:
        "Une clé ancienne dissimulée sous le comptoir d'accueil ! Elle porte l'inscription : « Réserves — Map 007 ».",
      repeatText: "Vous avez déjà examiné cet objet.",
      keyItem: "Clé des Réserves"
    }
  };

  const examinedSet = new Set();
  const keyItems = [];
  let typingTimer = null;

  function typeText(el, fullText) {
    if (typingTimer) clearInterval(typingTimer);
    el.textContent = "";
    let i = 0;
    typingTimer = setInterval(() => {
      el.textContent += fullText[i];
      if (i % 3 === 0) playTone(440 + (i % 4) * 30, 0.025, "square", 0.015);
      i++;
      if (i >= fullText.length) {
        clearInterval(typingTimer);
        typingTimer = null;
      }
    }, 18);
  }

  function renderInventory() {
    const invEl = $("inv-list");
    if (!keyItems.length) {
      invEl.textContent = "Aucun indice récupéré pour l'instant.";
      invEl.className = "inv-empty";
      return;
    }
    invEl.className = "";
    invEl.innerHTML = "";
    keyItems.forEach((item) => {
      const chip = document.createElement("span");
      chip.className = "inv-chip";
      chip.textContent = `★ ${item}`;
      invEl.appendChild(chip);
    });
  }

  function setupDemo() {
    document.querySelectorAll(".inspect-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.id;
        const obj = DEMO_OBJECTS[id];
        if (!obj) return;

        $("vx-face").textContent = obj.face;
        $("vx-speaker").textContent = obj.speaker;

        if (!examinedSet.has(id)) {
          examinedSet.add(id);
          btn.classList.add("examined");
          const status = $(`status-${id}`);
          if (status) status.textContent = "Examiné ✓";
          $("demo-counter").textContent = `${examinedSet.size} / 25`;

          if (obj.keyItem) {
            keyItems.push(obj.keyItem);
            renderInventory();
            playPickupChime();
          } else {
            playTone(587.33, 0.07, "square", 0.035);
          }
          typeText($("vx-text"), obj.firstText);
        } else {
          // Local Switch A = ON -> shorter repeat message
          playTone(330, 0.05, "triangle", 0.03);
          typeText($("vx-text"), obj.repeatText);
        }
      });
    });
  }

  // --- 8 Maps Inspector ---
  const MAPS_DATA = {
    "001": {
      zone: "Entrée",
      title: "Hall d'accueil et accueil du musée",
      desc: "Point de départ de votre nuit d'enquête. C'est ici que l'alarme a retenti et que la vitrine principale a été retrouvée vide.",
      items: "3 à 5 indices",
      mood: "Silence nocturne & marbre",
      goal: "Récupérer le plan et ouvrir les ailes"
    },
    "002": {
      zone: "Aile Ouest",
      title: "Salle 1 : Antiquité",
      desc: "Statues, amphores et stèles gravées. Un fragment manquant cache un indice sur le passage du voleur.",
      items: "3 à 5 objets",
      mood: "Torches & pierre ancienne",
      goal: "Reconstituer l'inscription antique"
    },
    "003": {
      zone: "Aile Nord",
      title: "Salle 2 : Moyen Âge",
      desc: "Armures, blasons et manuscrits enluminés. L'énigme repose sur un objet trouvé dans une autre salle.",
      items: "3 à 5 objets",
      mood: "Clair-obscur & fer forgé",
      goal: "Déverrouiller le coffre du chevalier"
    },
    "004": {
      zone: "Aile Est",
      title: "Salle 3 : Peinture et art",
      desc: "Portraits et tableaux de maîtres dont les regards semblent vous suivre. Certains cadres dissimulent des secrets.",
      items: "3 à 5 objets",
      mood: "Velours & galerie feutrée",
      goal: "Identifier la toile déplacée"
    },
    "005": {
      zone: "Aile Sud",
      title: "Salle 4 : Sciences et inventions",
      desc: "Astrolabes, engrenages et carnets d'inventeurs. Une mécanique de précision bloque l'accès aux indices.",
      items: "3 à 5 objets",
      mood: "Laiton & tic-tac d'horloge",
      goal: "Calibrer l'instrument disparu"
    },
    "006": {
      zone: "Galerie Spéciale",
      title: "Salle 5 : Salle thématique",
      desc: "Exposition temporaire mystérieuse (Égypte, Préhistoire ou Art Moderne) choisie par l'équipe pour pimenter l'enquête.",
      items: "3 à 5 objets",
      mood: "Exposition nocturne",
      goal: "Trouver la pièce maîtresse de l'énigme"
    },
    "007": {
      zone: "Zone Cachée",
      title: "Réserves et sous-sol",
      desc: "Caisses en bois, archives poussiéreuses et objets oubliés. Accessible uniquement après avoir résolu les premières énigmes.",
      items: "3 à 4 indices secrets",
      mood: "Pénombre & poussière",
      goal: "Découvrir le mobile du vol"
    },
    "008": {
      zone: "Salle Finale",
      title: "Bureau du conservateur",
      desc: "Le dénouement de l'enquête. Selon votre score X / 25, débloquez la fin partielle ou la fin complète avec twist final !",
      items: "Confrontation finale",
      mood: "Tension avant l'aube (07h00)",
      goal: "Désigner le coupable et conclure l'affaire"
    }
  };

  function setupMapSelector() {
    const tiles = document.querySelectorAll(".map-tile");
    tiles.forEach((tile) => {
      tile.addEventListener("click", () => {
        const id = tile.dataset.map;
        const info = MAPS_DATA[id];
        if (!info) return;

        tiles.forEach((t) => t.classList.remove("active"));
        tile.classList.add("active");
        playTone(660, 0.05, "square", 0.03);

        $("insp-id").textContent = `MAP ${id}`;
        $("insp-zone").textContent = info.zone;
        $("insp-title").textContent = info.title;
        $("insp-desc").textContent = info.desc;
        $("insp-items").textContent = info.items;
        $("insp-mood").textContent = info.mood;
        $("insp-goal").textContent = info.goal;
      });
    });
  }

  // --- Controls ---
  function setupControls() {
    const sfxBtn = $("sfx-toggle");
    sfxBtn.addEventListener("click", () => {
      sfxEnabled = !sfxEnabled;
      sfxBtn.textContent = sfxEnabled ? "♪ SFX: ON" : "♪ SFX: OFF";
      sfxBtn.setAttribute("aria-pressed", String(sfxEnabled));
      if (sfxEnabled) playTone(523.25, 0.06, "square", 0.035);
    });

    $("btn-wishlist").addEventListener("click", () => {
      playPickupChime();
      $("wishlist-msg").hidden = false;
    });
  }

  initPixelSky();
  setupDemo();
  setupMapSelector();
  setupControls();
})();
