import type { Exhibit } from "../config/gameConfig";
import type { MuseumProgressState } from "../utils/storage";

export interface ModalCallbacks {
  getState: () => MuseumProgressState;
  getExhibits: () => Exhibit[];
  getSpriteUrl: (key: string) => string;
  onIntroFinished: () => void;
  onExhibitConsulted: (exhibitId: string) => void;
  onExhibitRestored: (exhibitId: string) => void;
  onToggleEasyReading: () => void;
  onToggleTrixelMode: () => void;
  onResetConfirmed: () => void;
  onModalVisibilityChange: (open: boolean) => void;
}

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** Manages all accessible HTML5 native <dialog> overlays and the top HUD toolbar. */
export class ModalManager {
  private readonly dialog: HTMLDialogElement;
  private readonly dialogContent: HTMLElement;
  private readonly resetDialog: HTMLDialogElement;
  private readonly restoredCountEl: HTMLElement;
  private readonly celebrationBanner: HTMLElement;
  private readonly announcer: HTMLElement;
  private readonly easyReadingBtn: HTMLButtonElement;
  private readonly trixelBtn: HTMLButtonElement;
  private readonly guideBtn: HTMLButtonElement;
  private readonly resetBtn: HTMLButtonElement;
  private readonly certBannerBtn: HTMLButtonElement;
  private readonly callbacks: ModalCallbacks;
  private returnFocusToCanvas = false;

  constructor(callbacks: ModalCallbacks) {
    this.callbacks = callbacks;
    this.dialog = this.requireEl<HTMLDialogElement>("museum-dialog");
    this.dialogContent = this.requireEl<HTMLElement>("museum-dialog-content");
    this.resetDialog = this.requireEl<HTMLDialogElement>("reset-dialog");
    this.restoredCountEl = this.requireEl<HTMLElement>("hud-restored-count");
    this.celebrationBanner = this.requireEl<HTMLElement>("celebration-banner");
    this.announcer = this.requireEl<HTMLElement>("a11y-announcer");
    this.easyReadingBtn = this.requireEl<HTMLButtonElement>("btn-easy-reading");
    this.trixelBtn = this.requireEl<HTMLButtonElement>("btn-trixel");
    this.guideBtn = this.requireEl<HTMLButtonElement>("btn-guide");
    this.resetBtn = this.requireEl<HTMLButtonElement>("btn-reset");
    this.certBannerBtn = this.requireEl<HTMLButtonElement>("btn-open-certificate");

    this.bindEvents();
    this.installToolbarFocusgroupFallback();
    this.installClosedByFallback();
    this.syncHud();
  }

  private requireEl<T extends HTMLElement>(id: string): T {
    const node = document.getElementById(id);
    if (!node) throw new Error(`Missing required DOM element: #${id}`);
    return node as T;
  }

  private bindEvents(): void {
    this.easyReadingBtn.addEventListener("click", () => {
      this.callbacks.onToggleEasyReading();
      this.syncHud();
      const enabled = this.callbacks.getState().easyReading;
      this.announce(enabled ? "Mode Lecture Facile activé." : "Mode Lecture Facile désactivé.");
    });

    this.trixelBtn.addEventListener("click", () => {
      this.callbacks.onToggleTrixelMode();
      this.syncHud();
      const enabled = this.callbacks.getState().trixelMode;
      this.announce(enabled ? "Rendu Trixel activé." : "Rendu Trixel désactivé.");
    });

    this.guideBtn.addEventListener("click", () => {
      this.showQuickGuide(false);
    });

    this.certBannerBtn.addEventListener("click", () => {
      this.showCertificate(false);
    });

    this.resetBtn.addEventListener("click", () => {
      this.callbacks.onModalVisibilityChange(true);
      this.resetDialog.showModal();
    });

    this.resetDialog.addEventListener("close", () => {
      const choice = this.resetDialog.returnValue;
      this.resetDialog.returnValue = "";
      this.callbacks.onModalVisibilityChange(false);
      if (choice === "confirm") {
        this.callbacks.onResetConfirmed();
        this.syncHud();
        this.announce("Progression réinitialisée.");
      }
    });

    this.dialog.addEventListener("close", () => {
      this.dialog.returnValue = "";
      this.callbacks.onModalVisibilityChange(false);
      if (this.returnFocusToCanvas) {
        this.returnFocusToCanvas = false;
        const container = document.getElementById("game-container");
        container?.focus({ preventScroll: true });
      }
    });
  }

  /** Roving tabindex fallback for browsers without native HTML focusgroup support. */
  private installToolbarFocusgroupFallback(): void {
    if ("focusGroup" in HTMLElement.prototype) return;
    const bar = document.querySelector<HTMLElement>('[role="toolbar"]');
    if (!bar) return;
    const items = Array.from(bar.querySelectorAll<HTMLButtonElement>("button"));
    if (!items.length) return;

    items.forEach((btn, idx) => {
      btn.tabIndex = idx === 0 ? 0 : -1;
    });

    bar.addEventListener("focusin", (event) => {
      const target = event.target as HTMLElement | null;
      if (target && items.includes(target as HTMLButtonElement)) {
        items.forEach((btn) => {
          btn.tabIndex = btn === target ? 0 : -1;
        });
      }
    });

    bar.addEventListener("keydown", (event) => {
      const current = document.activeElement as HTMLButtonElement | null;
      const idx = current ? items.indexOf(current) : -1;
      if (idx === -1) return;

      const rtl = getComputedStyle(bar).direction === "rtl";
      let nextIdx: number | null = null;
      if (event.key === "ArrowRight") nextIdx = (idx + (rtl ? -1 : 1) + items.length) % items.length;
      else if (event.key === "ArrowLeft") nextIdx = (idx + (rtl ? 1 : -1) + items.length) % items.length;
      else if (event.key === "Home") nextIdx = 0;
      else if (event.key === "End") nextIdx = items.length - 1;

      if (nextIdx !== null) {
        event.preventDefault();
        items[nextIdx].focus();
      }
    });
  }

  /** Light-dismiss fallback when closedby="any" is unsupported. */
  private installClosedByFallback(): void {
    if ("closedBy" in HTMLDialogElement.prototype) return;
    const isOutside = (e: PointerEvent, dialog: HTMLDialogElement): boolean => {
      const rect = dialog.getBoundingClientRect();
      return (
        e.clientX < rect.left ||
        e.clientX > rect.right ||
        e.clientY < rect.top ||
        e.clientY > rect.bottom
      );
    };

    let pressedOutside = false;
    this.dialog.addEventListener("pointerdown", (e) => {
      pressedOutside = isOutside(e, this.dialog);
    });
    this.dialog.addEventListener("pointerup", (e) => {
      if (pressedOutside && isOutside(e, this.dialog)) {
        this.dialog.close();
      }
    });
  }

  public isOpen(): boolean {
    return this.dialog.open || this.resetDialog.open;
  }

  public announce(message: string): void {
    this.announcer.textContent = "";
    window.setTimeout(() => {
      this.announcer.textContent = message;
    }, 30);
  }

  public syncHud(): void {
    const state = this.callbacks.getState();
    const totalFuture = this.callbacks.getExhibits().filter((ex) => ex.wing === "future").length;
    const restoredCount = state.restoredIds.length;

    this.restoredCountEl.textContent = `${restoredCount} / ${totalFuture}`;
    this.easyReadingBtn.setAttribute("aria-pressed", String(state.easyReading));
    this.trixelBtn.setAttribute("aria-pressed", String(state.trixelMode));
    document.body.classList.toggle("easy-reading", state.easyReading);

    const allRestored = totalFuture > 0 && restoredCount >= totalFuture;
    this.celebrationBanner.hidden = !allRestored;
  }

  private openDialog(fromCanvas: boolean): void {
    this.returnFocusToCanvas = fromCanvas;
    this.callbacks.onModalVisibilityChange(true);
    if (!this.dialog.open) {
      this.dialog.showModal();
    }
    const autoFocusEl = this.dialogContent.querySelector<HTMLElement>("[autofocus]");
    autoFocusEl?.focus();
  }

  private buildHeader(titleText: string, badges: Array<{ text: string; className: string }>): HTMLElement {
    const header = el("header", "dialog-header");
    const left = el("div");

    if (badges.length) {
      const row = el("div", "dialog-meta-row");
      badges.forEach((b) => row.appendChild(el("span", `badge ${b.className}`, b.text)));
      left.appendChild(row);
    }

    const heading = el("h1", undefined, titleText);
    heading.id = "museum-dialog-title";
    left.appendChild(heading);

    const closeBtn = el("button", "close-icon-btn", "✕");
    closeBtn.type = "button";
    closeBtn.setAttribute("aria-label", "Fermer la fenêtre");
    closeBtn.addEventListener("click", () => this.dialog.close());

    header.append(left, closeBtn);
    return header;
  }

  private buildCuratorBox(noteText: string, speaker = "Archibald, Conservateur"): HTMLElement {
    const box = el("div", "curator-box");
    const imgUrl = this.callbacks.getSpriteUrl("archibald_0");
    if (imgUrl) {
      const img = el("img");
      img.src = imgUrl;
      img.alt = "Portrait d'Archibald le hibou-automate";
      box.appendChild(img);
    }
    const textWrap = el("div");
    textWrap.appendChild(el("span", "curator-name", speaker));
    textWrap.appendChild(el("p", "dialog-body-text", noteText));
    box.appendChild(textWrap);
    return box;
  }

  /** Shows Archibald's 2-bubble welcome on first launch. */
  public showIntro(fromCanvas = true): void {
    let step = 0;
    const futureTotal = this.callbacks.getExhibits().filter((e) => e.wing === "future").length;
    const bubbles = [
      "Hoo-hoo ! Bienvenue au Musée des Réussites de l'Humanité (2006–2046) ! Je suis Archibald, le hibou-automate conservateur de ces galeries.",
      `Explorez nos 5 salles thématiques (Numérique à l'Ouest, Énergie à l'Est, et Santé, Architecture & Pizzas via les portails ou la roulette) ainsi que nos Jardins Solarpunk au sud ! Répondez aux énigmes pour raviver les ${futureTotal} mémoires du futur.`,
    ];

    const renderStep = () => {
      this.dialogContent.innerHTML = "";
      this.dialogContent.appendChild(
        this.buildHeader("Accueil du Conservateur", [
          { text: `Message ${step + 1} / 2`, className: "future" },
        ])
      );

      this.dialogContent.appendChild(this.buildCuratorBox(bubbles[step], "Archibald — Hibou-Automate"));

      const actions = el("div", "dialog-actions end");
      if (step === 0) {
        const nextBtn = el("button", "ui-btn primary", "Suivant ▶");
        nextBtn.type = "button";
        nextBtn.setAttribute("autofocus", "");
        nextBtn.addEventListener("click", () => {
          step = 1;
          renderStep();
        });
        actions.appendChild(nextBtn);
      } else {
        const startBtn = el("button", "ui-btn primary", "Commencer la visite");
        startBtn.type = "button";
        startBtn.setAttribute("autofocus", "");
        startBtn.addEventListener("click", () => {
          this.callbacks.onIntroFinished();
          this.dialog.close();
        });
        actions.appendChild(startBtn);
      }

      this.dialogContent.appendChild(actions);
      const focusTarget = this.dialogContent.querySelector<HTMLElement>("[autofocus]");
      focusTarget?.focus();
    };

    this.openDialog(fromCanvas);
    renderStep();
  }

  /** Shows Archibald's interactive dialogue when spoken to in the Central Hall. */
  public showCuratorDialogue(fromCanvas = true): void {
    const state = this.callbacks.getState();
    const exhibits = this.callbacks.getExhibits();
    const pastTotal = exhibits.filter((e) => e.wing === "past").length;
    const futureTotal = exhibits.filter((e) => e.wing === "future").length;
    const pastDone = exhibits.filter((e) => e.wing === "past" && state.consultedIds.includes(e.id)).length;
    const futureDone = state.restoredIds.length;

    this.dialogContent.innerHTML = "";
    this.dialogContent.appendChild(
      this.buildHeader("Archibald — Conservateur du Musée", [
        { text: `Archives 2006–2025 : ${pastDone}/${pastTotal}`, className: "past" },
        { text: `Mémoires Solarpunk : ${futureDone}/${futureTotal}`, className: "future" },
      ])
    );

    const msg =
      futureDone >= futureTotal
        ? `Hoo-hoo ! Quelle merveilleuse lumière ! Grâce à vous, les ${futureTotal} mémoires solarpunk brillent dans nos 5 galeries (Numérique, Énergie, Vivant, Architecture & Pizzas). Votre Certificat de Conservateur du Futur vous attend !`
        : `Hoo-hoo ! Vous avez restauré ${futureDone} mémoire(s) solarpunk sur ${futureTotal} et consulté ${pastDone} archive(s) sur ${pastTotal}. Visitez les ailes Numérique & Énergie, prenez les portails du hall vers Vivant, Architecture & Pizzas, ou promenez-vous dans les Jardins Solarpunk au sud !`;

    this.dialogContent.appendChild(this.buildCuratorBox(msg));

    const actions = el("div", "dialog-actions");
    const guideBtn = el("button", "ui-btn", "Ouvrir le Guide / Visite rapide");
    guideBtn.type = "button";
    guideBtn.addEventListener("click", () => this.showQuickGuide(fromCanvas));
    actions.appendChild(guideBtn);

    if (futureDone >= futureTotal) {
      const certBtn = el("button", "ui-btn gold", "Voir le Certificat ✦");
      certBtn.type = "button";
      certBtn.setAttribute("autofocus", "");
      certBtn.addEventListener("click", () => this.showCertificate(fromCanvas));
      actions.appendChild(certBtn);
    } else {
      const closeBtn = el("button", "ui-btn primary", "Continuer la visite");
      closeBtn.type = "button";
      closeBtn.setAttribute("autofocus", "");
      closeBtn.addEventListener("click", () => this.dialog.close());
      actions.appendChild(closeBtn);
    }

    this.dialogContent.appendChild(actions);
    this.openDialog(fromCanvas);
  }

  /** Shows either an exhibit plaque or a restoration quiz depending on wing and state. */
  public showExhibit(exhibit: Exhibit, fromCanvas = true, returnToGuide = false): void {
    const state = this.callbacks.getState();
    const isRestored = state.restoredIds.includes(exhibit.id);

    if (exhibit.wing === "past" || isRestored) {
      this.callbacks.onExhibitConsulted(exhibit.id);
      this.renderPlaque(exhibit, fromCanvas, returnToGuide, false);
      this.openDialog(fromCanvas);
      return;
    }

    this.renderRestorationQuiz(exhibit, fromCanvas, returnToGuide);
    this.openDialog(fromCanvas);
  }

  private renderPlaque(
    exhibit: Exhibit,
    fromCanvas: boolean,
    returnToGuide: boolean,
    justRestored: boolean
  ): void {
    const state = this.callbacks.getState();
    const futureTotal = this.callbacks.getExhibits().filter((e) => e.wing === "future").length;
    const allDone = state.restoredIds.length >= futureTotal;

    this.dialogContent.innerHTML = "";
    const badges = [
      { text: String(exhibit.year), className: "year" },
      {
        text: exhibit.wing === "past" ? "2006–2026 • Les Fondations" : "2026–2046 • Horizon Solarpunk",
        className: exhibit.wing,
      },
      {
        text: exhibit.wing === "past" ? "✓ Consultée" : "✦ Restaurée",
        className: "status-ok",
      },
    ];

    const headingPrefix = justRestored ? "Mémoire restaurée : " : "";
    this.dialogContent.appendChild(this.buildHeader(`${headingPrefix}${exhibit.title}`, badges));

    const hero = el("div", "plaque-hero");
    const spriteUrl = this.callbacks.getSpriteUrl(exhibit.spriteKey);
    if (spriteUrl) {
      const img = el("img", "pixel-preview");
      img.src = spriteUrl;
      img.alt = `Illustration pixel art de l'œuvre ${exhibit.title}`;
      hero.appendChild(img);
    }
    hero.appendChild(el("p", "dialog-body-text", exhibit.summary));
    this.dialogContent.appendChild(hero);

    this.dialogContent.appendChild(this.buildCuratorBox(exhibit.curatorNote));

    const actions = el("div", "dialog-actions");
    if (returnToGuide) {
      const backBtn = el("button", "ui-btn", "← Retour au Guide");
      backBtn.type = "button";
      backBtn.addEventListener("click", () => this.showQuickGuide(fromCanvas));
      actions.appendChild(backBtn);
    } else {
      actions.appendChild(el("span"));
    }

    if (justRestored && allDone) {
      const certBtn = el("button", "ui-btn gold", "Recevoir mon Certificat ✦");
      certBtn.type = "button";
      certBtn.setAttribute("autofocus", "");
      certBtn.addEventListener("click", () => this.showCertificate(fromCanvas));
      actions.appendChild(certBtn);
    } else {
      const closeBtn = el("button", "ui-btn primary", "Fermer");
      closeBtn.type = "button";
      closeBtn.setAttribute("autofocus", "");
      closeBtn.addEventListener("click", () => this.dialog.close());
      actions.appendChild(closeBtn);
    }

    this.dialogContent.appendChild(actions);
    const focusEl = this.dialogContent.querySelector<HTMLElement>("[autofocus]");
    focusEl?.focus();
  }

  private renderRestorationQuiz(exhibit: Exhibit, fromCanvas: boolean, returnToGuide: boolean): void {
    this.dialogContent.innerHTML = "";
    this.dialogContent.appendChild(
      this.buildHeader(exhibit.title, [
        { text: String(exhibit.year), className: "year" },
        { text: "2026–2046 • Mémoire à restaurer", className: "future" },
      ])
    );

    const hero = el("div", "plaque-hero");
    const spriteUrl = this.callbacks.getSpriteUrl(exhibit.spriteKey);
    if (spriteUrl) {
      const img = el("img", "pixel-preview");
      img.src = spriteUrl;
      img.alt = `Hologramme partiel de l'œuvre ${exhibit.title}`;
      img.style.filter = "grayscale(75%) opacity(0.7)";
      hero.appendChild(img);
    }
    hero.appendChild(
      el(
        "p",
        "dialog-body-text",
        exhibit.restorePrompt ?? "Cette mémoire s'efface... Quelle réponse permet de la restaurer ?"
      )
    );
    this.dialogContent.appendChild(hero);

    const feedback = el("div", "quiz-feedback");
    feedback.setAttribute("role", "status");
    feedback.setAttribute("aria-live", "polite");
    feedback.hidden = true;

    const choicesWrap = el("div", "quiz-choices");
    const choices = exhibit.choices ?? [];
    choices.forEach((choiceText, index) => {
      const btn = el("button", "choice-btn", `${index + 1}. ${choiceText}`);
      btn.type = "button";
      if (index === 0) btn.setAttribute("autofocus", "");

      btn.addEventListener("click", () => {
        if (index === (exhibit.correctIndex ?? 0)) {
          this.callbacks.onExhibitRestored(exhibit.id);
          this.syncHud();
          this.announce(`Œuvre ${exhibit.year} restaurée !`);
          this.renderPlaque(exhibit, fromCanvas, returnToGuide, true);
        } else {
          btn.classList.add("tried-wrong");
          feedback.hidden = false;
          feedback.textContent =
            exhibit.hint ?? "Indice d'Archibald : observez comment la nature et la technique coopèrent.";
        }
      });

      choicesWrap.appendChild(btn);
    });

    this.dialogContent.appendChild(choicesWrap);
    this.dialogContent.appendChild(feedback);

    const actions = el("div", "dialog-actions");
    if (returnToGuide) {
      const backBtn = el("button", "ui-btn", "← Retour au Guide");
      backBtn.type = "button";
      backBtn.addEventListener("click", () => this.showQuickGuide(fromCanvas));
      actions.appendChild(backBtn);
    } else {
      actions.appendChild(el("span"));
    }

    const closeBtn = el("button", "ui-btn", "Plus tard");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", () => this.dialog.close());
    actions.appendChild(closeBtn);

    this.dialogContent.appendChild(actions);
  }

  /** Accessible keyboard/screen-reader index allowing full game completion without walking. */
  public showQuickGuide(fromCanvas = false): void {
    const state = this.callbacks.getState();
    const exhibits = this.callbacks.getExhibits();
    const past = exhibits.filter((e) => e.wing === "past");
    const future = exhibits.filter((e) => e.wing === "future");
    const allRestored = future.length > 0 && state.restoredIds.length >= future.length;

    this.dialogContent.innerHTML = "";
    this.dialogContent.appendChild(
      this.buildHeader("Guide & Visite Rapide Accessible", [
        { text: `Restaurées : ${state.restoredIds.length}/${future.length}`, className: "future" },
      ])
    );

    this.dialogContent.appendChild(
      el(
        "p",
        "dialog-body-text",
        "Parcourez directement toutes les œuvres du musée au clavier ou au lecteur d'écran, sans obligation de déplacer votre personnage."
      )
    );

    const renderGroup = (headingText: string, items: Exhibit[], isFuture: boolean) => {
      const sec = el("section", "guide-section");
      sec.appendChild(el("h2", undefined, headingText));
      const list = el("ul", "guide-list");

      items.forEach((ex, i) => {
        const li = el("li", "guide-item");
        const info = el("div", "guide-item-info");

        const done = isFuture
          ? state.restoredIds.includes(ex.id)
          : state.consultedIds.includes(ex.id);
        const statusLabel = isFuture
          ? done
            ? "✦ Restaurée"
            : "À restaurer"
          : done
            ? "✓ Consultée"
            : "À découvrir";

        info.appendChild(el("span", "guide-item-title", `${ex.year} — ${ex.title}`));
        info.appendChild(el("span", `badge ${done ? "status-ok" : "status-pending"}`, statusLabel));

        const actionLabel = isFuture ? (done ? "Relire" : "Restaurer") : "Consulter";
        const btn = el("button", `ui-btn ${!done && isFuture ? "primary" : ""}`, actionLabel);
        btn.type = "button";
        btn.setAttribute("aria-label", `${actionLabel} : ${ex.year} ${ex.title}`);
        if (!isFuture && i === 0) btn.setAttribute("autofocus", "");
        btn.addEventListener("click", () => this.showExhibit(ex, fromCanvas, true));

        li.append(info, btn);
        list.appendChild(li);
      });

      sec.appendChild(list);
      return sec;
    };

    this.dialogContent.appendChild(renderGroup("Aile Ouest (2006–2026) : Les Fondations", past, false));
    this.dialogContent.appendChild(renderGroup("Aile Est (2026–2046) : L'Horizon Solarpunk", future, true));

    const actions = el("div", "dialog-actions");
    const archBtn = el("button", "ui-btn", "Parler à Archibald");
    archBtn.type = "button";
    archBtn.addEventListener("click", () => this.showCuratorDialogue(fromCanvas));
    actions.appendChild(archBtn);

    if (allRestored) {
      const certBtn = el("button", "ui-btn gold", "Certificat du Futur ✦");
      certBtn.type = "button";
      certBtn.addEventListener("click", () => this.showCertificate(fromCanvas));
      actions.appendChild(certBtn);
    }

    const closeBtn = el("button", "ui-btn primary", "Fermer le Guide");
    closeBtn.type = "button";
    closeBtn.addEventListener("click", () => this.dialog.close());
    actions.appendChild(closeBtn);

    this.dialogContent.appendChild(actions);
    this.openDialog(fromCanvas);
  }

  /** Shows the final Certificate of Curator of the Future once all 5 solarpunk exhibits are restored. */
  public showCertificate(fromCanvas = false): void {
    const futureExhibits = this.callbacks.getExhibits().filter((e) => e.wing === "future");

    this.dialogContent.innerHTML = "";
    this.dialogContent.appendChild(
      this.buildHeader("Certificat de Conservateur du Futur", [
        { text: "5 / 5 Œuvres Restaurées", className: "status-ok" },
        { text: "NDI 2026", className: "year" },
      ])
    );

    const card = el("div", "certificate-card");
    card.appendChild(
      el(
        "p",
        "dialog-body-text",
        "Décerné par Archibald le hibou-automate pour avoir ravivé l'intégralité de la mémoire solarpunk du Musée des Réussites de l'Humanité (2006–2046) :"
      )
    );

    const list = el("ul", "certificate-list");
    futureExhibits.forEach((ex) => {
      list.appendChild(el("li", undefined, `${ex.year} — ${ex.title}`));
    });
    card.appendChild(list);

    card.appendChild(
      this.buildCuratorBox(
        "Hoo-hoo ! Les verrières dorées et les canaux turquoise rayonnent grâce à votre curiosité. L'avenir s'écrit en commun !",
        "Signature — Archibald, Conservateur"
      )
    );

    this.dialogContent.appendChild(card);

    const actions = el("div", "dialog-actions end");
    const closeBtn = el("button", "ui-btn primary", "Retourner au Musée");
    closeBtn.type = "button";
    closeBtn.setAttribute("autofocus", "");
    closeBtn.addEventListener("click", () => this.dialog.close());
    actions.appendChild(closeBtn);

    this.dialogContent.appendChild(actions);
    this.openDialog(fromCanvas);
  }
}
