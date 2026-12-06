import barba from '@barba/core';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import Lenis from 'lenis';
import { initSilkRibbon, type SilkRibbonController } from './silk-ribbon';
import { initDevPath, type DevPathController } from './dev-path';

gsap.registerPlugin(ScrollTrigger, SplitText);

let lenis: Lenis | null = null;
let silk: SilkRibbonController | null = null;
let cosmic: DevPathController | null = null;
let tickerCallback: ((time: number) => void) | null = null;
let heroCleanup: (() => void) | null = null;
let closeNavFn: (() => void) | null = null;
let hideCursorFn: (() => void) | null = null;
let activeObservers: IntersectionObserver[] = [];
let setClockSimulationFn: ((hour: number | null) => void) | null = null;
let syncCanvasStateFn: (() => void) | null = null;
let isFinaleVisible = false;
let latestDiscordState: { status: string; text: string } = {
  status: 'offline',
  text: 'DISCORD · SYNCING...',
};

function applyDiscordPresenceUI() {
  const dot = document.getElementById('hero-discord-dot');
  const textEl = document.getElementById('hero-discord-text');
  if (dot) dot.setAttribute('data-status', latestDiscordState.status);
  if (textEl) textEl.textContent = latestDiscordState.text;
}

async function fetchLanyardPresence() {
  try {
    const res = await fetch('https://api.lanyard.rest/v1/users/742618466732736543', {
      cache: 'no-store',
    });
    if (!res.ok) return;
    const json = await res.json();
    const d = json?.data;
    if (!d) return;

    const status: string = d.discord_status || 'offline';
    const statusLabel = status.toUpperCase();
    let detail = `DISCORD · ${statusLabel}`;

    if (d.listening_to_spotify && d.spotify?.song) {
      detail = `DISCORD ${statusLabel} · ♫ ${d.spotify.song} — ${d.spotify.artist}`;
    } else if (Array.isArray(d.activities)) {
      const act = d.activities.find((a: { type?: number; name?: string }) => a.type === 0 && a.name);
      if (act) {
        detail = `DISCORD ${statusLabel} · ${act.name}${act.details ? ` (${act.details})` : ''}`;
      }
    }

    latestDiscordState = { status, text: detail };
    applyDiscordPresenceUI();
  } catch {
    latestDiscordState = { status: 'offline', text: 'DISCORD · OFFLINE' };
    applyDiscordPresenceUI();
  }
}

function initLanyardDiscord() {
  fetchLanyardPresence();
  window.setInterval(() => {
    if (!document.hidden) fetchLanyardPresence();
  }, 30000);
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* Real code identifiers from Kennji's plugins & plugin.yml */
const CODE_TOKENS = [
  'onEnable',
  'PlayerJoinEvent',
  'NightfallCore',
  'plugin.yml',
  'AsyncSQL',
  'BukkitRunnable',
  'ChunkLoadEvent',
  'VaultAPI',
  'onDisable',
  'TPS_20',
];
const CODE_GLYPHS = Array.from(new Set(CODE_TOKENS.join(''))).join('');

/* Page 20 TPS / MSPT telemetry */
let currentTps = 20.0;
let currentMspt = 1.2;

function initTickTelemetry() {
  if (reducedMotion) return;
  let lastTick = performance.now();
  let tickSamples = 0;

  window.setInterval(() => {
    const now = performance.now();
    const elapsed = now - lastTick;
    lastTick = now;
    const jitter = Math.max(0.4, Math.abs(elapsed - 50) + 0.8);
    currentMspt = currentMspt * 0.8 + jitter * 0.2;
    const instTps = Math.min(20.0, 1000 / Math.max(50, elapsed));
    currentTps = currentTps * 0.85 + instTps * 0.15;

    tickSamples++;
    if (tickSamples % 4 === 0) {
      document.querySelectorAll<HTMLElement>('.js-tps-readout').forEach((el) => {
        const tpsStr = currentTps.toFixed(1);
        const msptStr = currentMspt.toFixed(1);
        el.textContent = `${tpsStr} TPS · ${msptStr} MSPT`;
        el.style.color = currentTps >= 19.5 ? 'var(--accent-teal)' : 'var(--accent-ember)';
      });
    }
  }, 50);
}

function applySkyForHour(hour: number) {
  const h = ((hour % 24) + 24) % 24;
  let skyTop = '#050509';
  let skyBottom = '#0b0809';
  let silkLight = 'rgba(245, 158, 11, 0.15)';

  if (h >= 5 && h < 9) {
    // Dawn: warm amber
    skyTop = '#120b07';
    skyBottom = '#1c1008';
    silkLight = 'rgba(245, 158, 11, 0.2)';
  } else if (h >= 9 && h < 16) {
    // Noon: pale slate-dark with crisp daylight warmth
    skyTop = '#0c1016';
    skyBottom = '#141312';
    silkLight = 'rgba(251, 191, 36, 0.14)';
  } else if (h >= 16 && h < 20) {
    // Dusk: deep crimson-ember
    skyTop = '#120708';
    skyBottom = '#1b0a07';
    silkLight = 'rgba(234, 88, 12, 0.22)';
  } else {
    // Night: cold indigo-obsidian
    skyTop = '#050508';
    skyBottom = '#09080c';
    silkLight = 'rgba(245, 158, 11, 0.14)';
  }

  const root = document.documentElement.style;
  root.setProperty('--sky-top', skyTop);
  root.setProperty('--sky-bottom', skyBottom);
  root.setProperty('--silk-light', silkLight);
  silk?.setHourOfDay(h);
}

function initLiveClock() {
  const clockEl = document.getElementById('live-clock');
  const track = document.getElementById('clock-scrub-track');
  const thumb = document.getElementById('clock-scrub-thumb');
  const modeBtn = document.getElementById('clock-mode-btn');
  if (!clockEl) return;

  let isSimulated = false;
  let simHour = 21;

  const formatSimHour = (hFloat: number) => {
    const clamped = ((hFloat % 24) + 24) % 24;
    const hh = Math.floor(clamped);
    const mm = Math.floor((clamped - hh) * 60);
    return `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00`;
  };

  const getHanoiDecimalHour = (now: Date) => {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hh = Number(parts.find((p) => p.type === 'hour')?.value || 0);
    const mm = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    const ss = Number(parts.find((p) => p.type === 'second')?.value || 0);
    return hh + mm / 60 + ss / 3600;
  };

  const syncUI = (hourFloat: number, displayText: string) => {
    clockEl.textContent = displayText;
    if (thumb) {
      thumb.style.left = `${((hourFloat / 24) * 100).toFixed(2)}%`;
    }
    if (track) {
      track.setAttribute('aria-valuenow', hourFloat.toFixed(1));
    }
    if (modeBtn) {
      modeBtn.textContent = isSimulated ? 'SIM' : 'LIVE';
      modeBtn.classList.toggle('is-simulated', isSimulated);
    }
    applySkyForHour(hourFloat);
  };

  const updateLive = () => {
    if (isSimulated) return;
    if (document.getElementById('site-header')?.hasAttribute('data-loading')) return;
    const now = new Date();
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).format(now);
    const dec = getHanoiDecimalHour(now);
    syncUI(dec, formatted);
  };

  updateLive();
  window.setInterval(updateLive, 1000);

  if (track) {
    let dragging = false;
    const scrubAtClientX = (clientX: number) => {
      const r = track.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - r.left) / Math.max(1, r.width)));
      isSimulated = true;
      simHour = ratio * 24;
      syncUI(simHour, formatSimHour(simHour));
    };

    track.addEventListener('pointerdown', (e) => {
      dragging = true;
      track.setPointerCapture(e.pointerId);
      scrubAtClientX(e.clientX);
    });
    track.addEventListener('pointermove', (e) => {
      if (dragging) scrubAtClientX(e.clientX);
    });
    track.addEventListener('pointerup', () => {
      dragging = false;
    });
    track.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
        e.preventDefault();
        if (!isSimulated) {
          simHour = getHanoiDecimalHour(new Date());
          isSimulated = true;
        }
        simHour = (simHour + (e.key === 'ArrowRight' ? 1 : -1) + 24) % 24;
        syncUI(simHour, formatSimHour(simHour));
      }
    });
  }

  modeBtn?.addEventListener('click', () => {
    isSimulated = false;
    updateLive();
  });

  setClockSimulationFn = (hour: number | null) => {
    if (hour === null) {
      isSimulated = false;
      updateLive();
    } else {
      isSimulated = true;
      simHour = hour;
      syncUI(simHour, formatSimHour(simHour));
    }
  };
}

function initCursorPill() {
  const pill = document.getElementById('cursor-pill');
  if (!pill) return;

  let tx = -100;
  let ty = -100;
  let cx = -100;
  let cy = -100;

  hideCursorFn = () => pill.classList.remove('is-visible');

  const tick = () => {
    cx += (tx - cx) * 0.28;
    cy += (ty - cy) * 0.28;
    pill.style.left = `${cx}px`;
    pill.style.top = `${cy}px`;
    if (!reducedMotion) requestAnimationFrame(tick);
  };
  if (!reducedMotion) requestAnimationFrame(tick);

  window.addEventListener('pointermove', (e) => {
    tx = e.clientX + 20;
    ty = e.clientY + 20;

    const target = (e.target as HTMLElement | null)?.closest<HTMLElement>('[data-cursor]');
    if (target) {
      pill.textContent = target.dataset.cursor || 'VIEW';
      pill.classList.add('is-visible');
    } else {
      pill.classList.remove('is-visible');
    }
  });

  document.addEventListener('pointerleave', () => {
    pill.classList.remove('is-visible');
  });
}

function initClickReticle() {
  if (reducedMotion) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  window.addEventListener(
    'pointerdown',
    (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;

      const targetEl = e.target as HTMLElement | null;
      const onPaper = Boolean(targetEl?.closest('.philosophy-section'));

      const svg = document.createElementNS(SVG_NS, 'svg');
      svg.setAttribute('viewBox', '0 0 100 100');
      svg.setAttribute('aria-hidden', 'true');
      svg.classList.add('nightfall-click-reticle');
      if (onPaper) svg.classList.add('is-on-paper');
      svg.style.left = `${e.clientX}px`;
      svg.style.top = `${e.clientY}px`;

      svg.innerHTML = `
        <circle class="nc-ring" cx="50" cy="50" r="24" />
        <path class="nc-core" d="M50 20 L53.5 46.5 L80 50 L53.5 53.5 L50 80 L46.5 53.5 L20 50 L46.5 46.5 Z" />
      `;
      document.body.appendChild(svg);

      const core = svg.querySelector('.nc-core');
      const ring = svg.querySelector('.nc-ring');

      gsap
        .timeline({
          onComplete: () => svg.remove(),
        })
        .fromTo(
          core,
          { scale: 0.35, rotation: -18, opacity: 1 },
          { scale: 1, rotation: 0, duration: 0.14, ease: 'power3.out' },
          0
        )
        .to(core, { scale: 0.2, rotation: 24, opacity: 0, duration: 0.28, ease: 'power2.in' }, 0.14)
        .fromTo(
          ring,
          { scale: 0.45, rotation: 0, opacity: 0.95 },
          { scale: 1.15, rotation: 55, opacity: 0, duration: 0.38, ease: 'power3.out' },
          0
        );
    },
    { passive: true }
  );
}

function initFullscreenNav() {
  const toggle = document.getElementById('nav-menu-toggle');
  const nav = document.getElementById('fullscreen-nav');
  if (!toggle || !nav) return;

  let isOpen = false;
  const links = Array.from(nav.querySelectorAll<HTMLElement>('.fs-nav-link'));
  const metaRow = nav.lastElementChild as HTMLElement | null;
  let activeTl: gsap.core.Timeline | null = null;

  const setNav = (open: boolean) => {
    isOpen = open;
    toggle.classList.toggle('is-open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.dataset.cursor = open ? 'CLOSE' : 'MENU';

    const isMobile = window.innerWidth <= 960;
    const closedClip = isMobile ? 'inset(0% 0% 100% 0%)' : 'inset(0% 0% 0% 100%)';
    const openClip = 'inset(0% 0% 0% 0%)';

    activeTl?.kill();

    if (reducedMotion) {
      nav.classList.toggle('is-open', open);
      nav.setAttribute('aria-hidden', String(!open));
      gsap.set(nav, { clipPath: open ? openClip : closedClip });
      gsap.set(links, { clearProps: 'transform,opacity' });
      if (metaRow) gsap.set(metaRow, { clearProps: 'transform,opacity' });
      return;
    }

    if (open) {
      lenis?.stop();
      nav.classList.add('is-open');
      nav.setAttribute('aria-hidden', 'false');

      activeTl = gsap.timeline();
      activeTl
        .fromTo(
          nav,
          { clipPath: closedClip },
          { clipPath: openClip, duration: 0.52, ease: 'power4.inOut' },
          0
        )
        .fromTo(
          links,
          isMobile
            ? { y: -38, opacity: 0 }
            : { x: 64, skewX: -5, opacity: 0 },
          {
            x: 0,
            y: 0,
            skewX: 0,
            opacity: 1,
            duration: 0.48,
            stagger: 0.06,
            ease: 'power3.out',
            clearProps: 'transform',
          },
          0.16
        );

      if (metaRow) {
        activeTl.fromTo(
          metaRow,
          isMobile ? { y: -16, opacity: 0 } : { x: 32, opacity: 0 },
          { x: 0, y: 0, opacity: 1, duration: 0.38, ease: 'power3.out' },
          0.28
        );
      }
    } else {
      nav.setAttribute('aria-hidden', 'true');
      activeTl = gsap.timeline({
        onComplete: () => {
          nav.classList.remove('is-open');
          lenis?.start();
        },
      });

      if (metaRow) {
        activeTl.to(
          metaRow,
          {
            x: isMobile ? 0 : 28,
            y: isMobile ? -14 : 0,
            opacity: 0,
            duration: 0.2,
            ease: 'power2.in',
          },
          0
        );
      }

      activeTl
        .to(
          links,
          {
            x: isMobile ? 0 : 48,
            y: isMobile ? -26 : 0,
            opacity: 0,
            duration: 0.24,
            stagger: { each: 0.03, from: 'end' },
            ease: 'power2.in',
          },
          0
        )
        .to(
          nav,
          {
            clipPath: closedClip,
            duration: 0.42,
            ease: 'power3.inOut',
          },
          0.12
        );
    }
  };

  closeNavFn = () => {
    if (isOpen) setNav(false);
  };

  toggle.addEventListener('click', () => setNav(!isOpen));
  nav.querySelectorAll('[data-fs-link]').forEach((el) => {
    el.addEventListener('click', () => setNav(false));
  });
}

function runPreloader(hasSilk: boolean): Promise<void> {
  return new Promise((resolve) => {
    const backdrop = document.getElementById('preloader-backdrop');
    const header = document.getElementById('site-header');
    const loadFill = document.getElementById('header-load-fill');
    const percentEl = document.getElementById('header-load-percent');
    if (!backdrop || !header || !loadFill) {
      header?.removeAttribute('data-loading');
      if (backdrop) backdrop.style.display = 'none';
      resolve();
      return;
    }

    if (reducedMotion) {
      header.removeAttribute('data-loading');
      backdrop.style.display = 'none';
      loadFill.style.display = 'none';
      resolve();
      return;
    }

    const startY = window.innerHeight / 2 - 31;
    gsap.set(header, { y: startY });

    const counter = { val: 0 };
    const setTarget = (pct: number) => {
      gsap.to(counter, {
        val: pct,
        duration: 0.36,
        ease: 'power2.out',
        overwrite: 'auto',
        onUpdate: () => {
          const rounded = Math.round(counter.val);
          if (percentEl) {
            percentEl.textContent = `${rounded.toString().padStart(2, '0')}%`;
          }
          loadFill.style.transform = `scaleX(${(counter.val / 100).toFixed(4)})`;
        },
      });
    };

    // Real loading milestones
    setTarget(hasSilk ? 38 : 25);

    const dockHeaderToTop = () => {
      setTarget(100);
      gsap.delayedCall(0.32, () => {
        gsap
          .timeline({
            onComplete: () => {
              header.removeAttribute('data-loading');
              gsap.set(header, { clearProps: 'transform' });
              backdrop.style.display = 'none';
              loadFill.style.display = 'none';
              resolve();
            },
          })
          .to(header, {
            y: 0,
            duration: 0.56,
            ease: 'power4.inOut',
          })
          .to(
            loadFill,
            {
              scaleX: 0,
              transformOrigin: 'right center',
              duration: 0.38,
              ease: 'power3.inOut',
            },
            0.22
          )
          .to(
            backdrop,
            {
              opacity: 0,
              duration: 0.45,
              ease: 'power2.out',
            },
            0.14
          );
      });
    };

    document.fonts.ready.then(() => {
      setTarget(74);
      if (document.readyState === 'complete') {
        dockHeaderToTop();
      } else {
        let done = false;
        const completeOnce = () => {
          if (done) return;
          done = true;
          dockHeaderToTop();
        };
        window.addEventListener('load', completeOnce, { once: true });
        window.setTimeout(completeOnce, 900);
      }
    });
  });
}

function updateActiveNav() {
  const path = window.location.pathname.replace(/\/$/, '') || '/';
  document.querySelectorAll<HTMLElement>('[data-nav-path]').forEach((el) => {
    const navPath = el.dataset.navPath || '/';
    const isActive =
      navPath === '/'
        ? path === '/'
        : path === navPath || path.startsWith(`${navPath}/`);
    el.classList.toggle('is-active', isActive);
  });
}

function forceScrollTop() {
  if (lenis) {
    lenis.destroy();
    lenis = null;
  }
  if (tickerCallback) {
    gsap.ticker.remove(tickerCallback);
    tickerCallback = null;
  }
  window.scrollTo(0, 0);
  document.documentElement.scrollTop = 0;
  document.body.scrollTop = 0;
}

function setupLenis() {
  forceScrollTop();
  if (reducedMotion) return;

  lenis = new Lenis({
    lerp: 0.085,
    wheelMultiplier: 0.92,
    touchMultiplier: 1.15,
    smoothWheel: true,
    overscroll: false,
  });

  lenis.scrollTo(0, { immediate: true });
  lenis.on('scroll', () => {
    ScrollTrigger.update();
    syncCanvasStateFn?.();
  });

  tickerCallback = (time: number) => {
    lenis?.raf(time * 1000);
  };
  gsap.ticker.add(tickerCallback);
  gsap.ticker.lagSmoothing(0);
}

/* Tick-locked 50ms decrypt using real plugin/system code identifiers */
function decryptElement(el: HTMLElement) {
  const original = el.dataset.originalText || el.textContent || '';
  el.dataset.originalText = original;

  if (reducedMotion) {
    el.textContent = original;
    return;
  }

  const lockedH = el.getBoundingClientRect().height;
  if (lockedH > 0) {
    el.style.height = `${lockedH}px`;
    el.style.overflow = 'hidden';
  }

  const totalTicks = 12;
  let tick = 0;
  const timer = window.setInterval(() => {
    tick++;
    const progress = tick / totalTicks;
    const revealedCount = Math.floor(progress * original.length);
    let out = '';
    for (let i = 0; i < original.length; i++) {
      const ch = original[i];
      if (ch === ' ' || ch === '\n') {
        out += ch;
      } else if (i < revealedCount) {
        out += ch;
      } else {
        out += CODE_GLYPHS[Math.floor(Math.random() * CODE_GLYPHS.length)];
      }
    }
    el.textContent = out;

    if (tick >= totalTicks) {
      window.clearInterval(timer);
      el.textContent = original;
      el.style.height = '';
      el.style.overflow = '';
    }
  }, 50);
}

function initSilkZone(container: HTMLElement) {
  if (heroCleanup) {
    heroCleanup();
    heroCleanup = null;
  }

  const silkCanvas = document.getElementById('silk-canvas');
  const zone = container.querySelector<HTMLElement>('.js-silk-zone');
  if (!zone || !silk || !silkCanvas) {
    if (silkCanvas) {
      silkCanvas.style.visibility = 'hidden';
      silkCanvas.style.clipPath = 'inset(100% 0px 0px 0px)';
    }
    silk?.setPaused(true);
    return;
  }

  silk.setPaused(false);
  silkCanvas.style.visibility = 'visible';
  silkCanvas.style.clipPath = 'inset(0px 0px 0px 0px)';
  silk.setScrollOut(0);
  silk.setZoneBounds(zone.getBoundingClientRect());

  /* Split hero title into .js-silk-char on Home, or anchor to h1 + optional dossier card on subpages */
  const heroTitle = zone.querySelector<HTMLElement>('.js-hero-title');
  const subpageTitle = !heroTitle ? zone.querySelector<HTMLElement>('h1') : null;
  const dossierCard = zone.querySelector<HTMLElement>('[data-silk-card]');

  const updateThreadAnchors = () => {
    if (heroTitle) {
      const chars = Array.from(heroTitle.querySelectorAll<HTMLElement>('.js-silk-char'));
      if (chars.length < 8) {
        silk?.setThreadAnchors(null);
        return;
      }
      // Thread strictly left-to-right: 'a' in Hayakawa -> 'n'/'j' in Kennji -> last 'a' in Hayakawa
      const idx0 = Math.min(1, chars.length - 1);
      const idx1 = Math.min(11, chars.length - 1);
      const idx2 = Math.min(7, chars.length - 1);
      const anchors = [chars[idx0], chars[idx1], chars[idx2]].map((el) => {
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.52 };
      });
      anchors.sort((a, b) => a.x - b.x);
      silk?.setThreadAnchors(anchors);
      return;
    }

    if (subpageTitle) {
      const r = subpageTitle.getBoundingClientRect();
      if (r.width < 20) {
        silk?.setThreadAnchors(null);
        return;
      }
      const cy = r.top + r.height * 0.52;
      silk?.setThreadAnchors([
        { x: r.left + r.width * 0.16, y: cy },
        { x: r.left + r.width * 0.52, y: cy + 8 },
        { x: r.left + r.width * 0.86, y: cy - 4 },
      ]);
      return;
    }

    silk?.setThreadAnchors(null);
  };

  if (heroTitle) {
    if (!heroTitle.dataset.splitDone) {
      const split = new SplitText(heroTitle, { type: 'chars,words' });
      split.chars.forEach((ch) => ch.classList.add('js-silk-char'));
      heroTitle.dataset.splitDone = 'true';
    }
    document.fonts.ready.then(() => {
      requestAnimationFrame(updateThreadAnchors);
    });
  } else if (subpageTitle) {
    document.fonts.ready.then(() => {
      requestAnimationFrame(updateThreadAnchors);
    });
  } else {
    silk.setThreadAnchors(null);
  }

  /* Lantern mechanism: pointer, touch, keyboard focus, and gentle idle drift */
  let lanternPx = { x: zone.offsetWidth * 0.5, y: zone.offsetHeight * 0.45 };
  let lastInteraction = 0;

  const setLanternScreen = (clientX: number, clientY: number) => {
    const r = zone.getBoundingClientRect();
    lanternPx.x = Math.max(0, Math.min(r.width, clientX - r.left));
    lanternPx.y = Math.max(0, Math.min(r.height, clientY - r.top));
    zone.style.setProperty('--lantern-x', `${lanternPx.x.toFixed(0)}px`);
    zone.style.setProperty('--lantern-y', `${lanternPx.y.toFixed(0)}px`);
  };

  const onZonePointer = (e: PointerEvent) => {
    lastInteraction = performance.now();
    setLanternScreen(e.clientX, e.clientY);
  };

  const onZoneFocus = (e: FocusEvent) => {
    const target = e.target as HTMLElement | null;
    if (!target) return;
    lastInteraction = performance.now();
    const r = target.getBoundingClientRect();
    setLanternScreen(r.left + r.width / 2, r.top + r.height / 2);
  };

  zone.addEventListener('pointermove', onZonePointer, { passive: true });
  zone.addEventListener('pointerdown', onZonePointer, { passive: true });
  zone.addEventListener('focusin', onZoneFocus);

  /* Tick-locked 50ms coordinate HUD + gentle idle lantern drift when untouched */
  const coordHud = zone.querySelector<HTMLElement>('.js-lantern-coords');
  const tickInterval = window.setInterval(() => {
    const now = performance.now();
    if (!reducedMotion && now - lastInteraction > 3200) {
      const t = now * 0.0005;
      const r = zone.getBoundingClientRect();
      lanternPx.x = r.width * (0.5 + Math.sin(t) * 0.22);
      lanternPx.y = r.height * (0.46 + Math.sin(t * 1.4) * 0.16);
      zone.style.setProperty('--lantern-x', `${lanternPx.x.toFixed(0)}px`);
      zone.style.setProperty('--lantern-y', `${lanternPx.y.toFixed(0)}px`);
    }

    if (coordHud) {
      const bx = Math.floor(lanternPx.x / 16);
      const bz = Math.floor(lanternPx.y / 16);
      const cx = Math.floor(bx / 16);
      const cz = Math.floor(bz / 16);
      coordHud.textContent = `CHUNK [${cx}, ${cz}] · BLOCK (${bx}, ${bz}) · LIGHT 15`;
    }
  }, 50);

  /* Interactive 3D tilt, spotlight & shockwave for About Dossier Card */
  const onDossierMove = (e: PointerEvent) => {
    if (!dossierCard || reducedMotion) return;
    const r = dossierCard.getBoundingClientRect();
    const nx = (e.clientX - r.left) / Math.max(1, r.width);
    const ny = (e.clientY - r.top) / Math.max(1, r.height);
    const rx = (0.5 - ny) * 8;
    const ry = (nx - 0.5) * 10;
    dossierCard.style.setProperty('--card-mx', `${(nx * 100).toFixed(1)}%`);
    dossierCard.style.setProperty('--card-my', `${(ny * 100).toFixed(1)}%`);
    dossierCard.style.setProperty('--card-glow', '0.9');
    dossierCard.style.transform = `perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  };
  const onDossierLeave = () => {
    if (!dossierCard) return;
    dossierCard.style.setProperty('--card-glow', '0.35');
    dossierCard.style.transform = '';
  };
  const onDossierClick = (e: MouseEvent) => {
    if (!dossierCard) return;
    const r = dossierCard.getBoundingClientRect();
    silk?.triggerShockwave(e.clientX || r.left + r.width / 2, e.clientY || r.top + r.height / 2);
  };
  if (dossierCard) {
    dossierCard.addEventListener('pointermove', onDossierMove, { passive: true });
    dossierCard.addEventListener('pointerleave', onDossierLeave);
    dossierCard.addEventListener('click', onDossierClick);
  }

  /* Click shockwave on primary CTA */
  const targetBtn = zone.querySelector<HTMLElement>('.js-silk-target');
  const onBtnClick = (e: MouseEvent) => {
    const rect = targetBtn?.getBoundingClientRect();
    const cx = e.clientX || (rect ? rect.left + rect.width / 2 : window.innerWidth / 2);
    const cy = e.clientY || (rect ? rect.top + rect.height / 2 : window.innerHeight / 2);
    silk?.triggerShockwave(cx, cy);
  };
  targetBtn?.addEventListener('click', onBtnClick);

  /* Clip #silk-canvas to .js-silk-zone or to #ember-finale (zero bleed!) */
  const finaleEl = document.getElementById('ember-finale');
  const syncSilkClip = () => {
    const rect = zone.getBoundingClientRect();
    silk?.setZoneBounds(rect);
    const zoneHeight = Math.max(1, zone.offsetHeight);
    const scrolledOut = Math.max(0, Math.min(1, (62 - rect.top) / (zoneHeight * 0.72)));
    silk?.setScrollOut(scrolledOut);

    if (rect.bottom > 62 && scrolledOut < 0.98) {
      silkCanvas.style.zIndex = '4';
      silkCanvas.style.visibility = 'visible';
      const clipBottom = Math.max(0, window.innerHeight - rect.bottom);
      silkCanvas.style.clipPath = `inset(0px 0px ${clipBottom}px 0px)`;
      silk?.setFooterMode(0);
      silk?.setPaused(false);
    } else if (isFinaleVisible && finaleEl) {
      const fRect = finaleEl.getBoundingClientRect();
      const clipTop = Math.max(0, fRect.top - 62);
      silkCanvas.style.zIndex = '3';
      silkCanvas.style.visibility = 'visible';
      silkCanvas.style.clipPath = `inset(${clipTop}px 0px 0px 0px)`;
      silk?.setFooterMode(1);
      silk?.setPaused(false);
    } else {
      silkCanvas.style.visibility = 'hidden';
      silkCanvas.style.clipPath = 'inset(100% 0px 0px 0px)';
      silk?.setFooterMode(0);
      silk?.setPaused(true);
    }
  };

  syncCanvasStateFn = syncSilkClip;

  const onResize = () => {
    syncSilkClip();
    updateThreadAnchors();
  };

  syncSilkClip();
  window.addEventListener('scroll', syncSilkClip, { passive: true });
  window.addEventListener('resize', onResize);

  heroCleanup = () => {
    window.clearInterval(tickInterval);
    window.removeEventListener('scroll', syncSilkClip);
    window.removeEventListener('resize', onResize);
    zone.removeEventListener('pointermove', onZonePointer);
    zone.removeEventListener('pointerdown', onZonePointer);
    zone.removeEventListener('focusin', onZoneFocus);
    targetBtn?.removeEventListener('click', onBtnClick);
    dossierCard?.removeEventListener('pointermove', onDossierMove);
    dossierCard?.removeEventListener('pointerleave', onDossierLeave);
    dossierCard?.removeEventListener('click', onDossierClick);
    syncCanvasStateFn = null;
  };
}

function initScrollEffects(container: HTMLElement) {
  // Topbar Scroll Progress strictly on 01 HOME cell
  const homeProgress = document.getElementById('home-scroll-progress');
  if (homeProgress) {
    gsap.set(homeProgress, { scaleX: 0 });
    gsap.to(homeProgress, {
      scaleX: 1,
      ease: 'none',
      scrollTrigger: {
        trigger: container,
        start: 'top top',
        end: 'bottom bottom',
        scrub: true,
      },
    });
  }

  // 1. Title Block-Wipe Reveal (sliding ember block reveals text, bidirectional + Barba-ready)
  container.querySelectorAll<HTMLElement>('.js-decrypt-title, h1[data-shared-title]').forEach((el) => {
    if (reducedMotion) return;
    if (!el.dataset.blockWrapped) {
      const inner = el.innerHTML;
      el.innerHTML = `<span class="title-block-wrap"><span class="title-block-text">${inner}</span><span class="title-block-curtain" aria-hidden="true"></span></span>`;
      el.dataset.blockWrapped = 'true';
    }
    const textEl = el.querySelector<HTMLElement>('.title-block-text');
    const curtainEl = el.querySelector<HTMLElement>('.title-block-curtain');
    if (!textEl || !curtainEl) return;

    const tl = gsap.timeline({ paused: true });
    tl.fromTo(
      curtainEl,
      { scaleX: 0, transformOrigin: 'left center' },
      { scaleX: 1, duration: 0.26, ease: 'power3.in' }
    )
      .set(textEl, { opacity: 1 })
      .to(curtainEl, {
        scaleX: 0,
        transformOrigin: 'right center',
        duration: 0.34,
        ease: 'power3.out',
      });

    const immediate = el.dataset.immediate === 'true';
    if (immediate) {
      tl.play(0);
    } else {
      ScrollTrigger.create({
        trigger: el,
        start: 'top 90%',
        end: 'bottom 10%',
        onEnter: () => tl.play(),
        onLeaveBack: () => tl.reverse(),
        onEnterBack: () => tl.play(),
      });
    }
  });

  // 1b. Nocturne Cadence Bridge (piano-inspired gentle melody wave, abstract & architectural)
  const bridge = container.querySelector<HTMLElement>('#hero-philosophy-bridge');
  const nocturne = container.querySelector<HTMLElement>('#nocturne-bridge');
  if (bridge && nocturne) {
    const glow = bridge.querySelector<HTMLElement>('#bridge-horizon-glow');
    const bars = Array.from(nocturne.querySelectorAll<HTMLElement>('.js-nocturne-bar'));

    if (!reducedMotion && bars.length > 0) {
      if (glow) {
        gsap.fromTo(
          glow,
          { scaleX: 0.35, opacity: 0.25 },
          {
            scaleX: 1.15,
            opacity: 1,
            ease: 'none',
            scrollTrigger: {
              trigger: bridge,
              start: 'top 95%',
              end: 'bottom 40%',
              scrub: 0.7,
            },
          }
        );
      }

      gsap.fromTo(
        bars,
        { scaleY: 0.2, opacity: 0.3 },
        {
          scaleY: 1,
          opacity: 1,
          stagger: { amount: 0.5, from: 'start' },
          ease: 'sine.out',
          scrollTrigger: {
            trigger: bridge,
            start: 'top 92%',
            end: 'bottom 46%',
            scrub: 0.65,
          },
        }
      );

      // Gentle organic pulse across varied-length grid stems
      let step = 0;
      const timer = window.setInterval(() => {
        if (document.hidden) return;
        const rect = bridge.getBoundingClientRect();
        if (rect.bottom < 0 || rect.top > window.innerHeight) return;
        const pickA = (step * 7 + 3) % bars.length;
        const pickB = (step * 13 + 11) % bars.length;
        [pickA, pickB].forEach((i) => {
          const b = bars[i];
          if (b) {
            b.classList.add('is-singing');
            window.setTimeout(() => b.classList.remove('is-singing'), 620);
          }
        });
        step++;
      }, 360);

      activeObservers.push({
        disconnect: () => window.clearInterval(timer),
        observe: () => {},
        unobserve: () => {},
        takeRecords: () => [],
        root: null,
        rootMargin: '',
        thresholds: [],
      } as unknown as IntersectionObserver);
    }
  }

  // 2. Manifesto 3-Stage Scrub: Muted Grey -> Ember -> Crisp Ink (inherently bidirectional)
  container.querySelectorAll<HTMLElement>('.js-manifesto-scrub').forEach((el) => {
    const split = new SplitText(el, { type: 'words' });
    const words = split.words as HTMLElement[];
    gsap.set(words, { color: 'rgba(18, 15, 14, 0.22)' });

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: el,
        start: 'top 82%',
        end: 'bottom 42%',
        scrub: true,
      },
    });

    words.forEach((word, i) => {
      const pos = i * 0.05;
      tl.to(word, { color: '#ea580c', duration: 0.12, ease: 'none' }, pos).to(
        word,
        { color: '#100d0c', duration: 0.14, ease: 'none' },
        pos + 0.12
      );
    });
  });

  // 3. Bidirectional Staggered Scroll Cards (scroll down -> appear, scroll up -> reverse)
  container.querySelectorAll<HTMLElement>('.js-stagger-grid').forEach((grid) => {
    const items = Array.from(grid.querySelectorAll<HTMLElement>('.js-stagger-card'));
    if (items.length === 0 || reducedMotion) return;

    gsap.fromTo(
      items,
      { y: 28, opacity: 0.12 },
      {
        y: 0,
        opacity: 1,
        duration: 0.55,
        stagger: 0.06,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: grid,
          start: 'top 88%',
          end: 'bottom 15%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );
  });

  // 4. 5-Band Nightfall Curtain Reveal (bidirectional scrub: peels away down, closes back up)
  const attachBandCurtain = (box: HTMLElement) => {
    if (reducedMotion) return;
    box.classList.add('has-band-curtain');
    let curtain = box.querySelector<HTMLElement>('.band-curtain');
    if (!curtain) {
      curtain = document.createElement('div');
      curtain.className = 'band-curtain';
      curtain.setAttribute('aria-hidden', 'true');
      for (let i = 0; i < 5; i++) {
        const strip = document.createElement('div');
        strip.className = 'band-curtain-strip';
        curtain.appendChild(strip);
      }
      box.appendChild(curtain);
    }

    const strips = Array.from(curtain.querySelectorAll<HTMLElement>('.band-curtain-strip'));
    const media = box.querySelector('.clip-media');

    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: box,
        start: 'top 92%',
        end: 'top 46%',
        scrub: 0.55,
      },
    });

    tl.fromTo(box, { clipPath: 'inset(12% 0% 12% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', ease: 'none' }, 0);
    if (media) {
      tl.fromTo(media, { scale: 1.12 }, { scale: 1, ease: 'none' }, 0);
    }
    tl.fromTo(
      strips,
      { scaleY: 1 },
      { scaleY: 0, stagger: 0.06, ease: 'power2.inOut' },
      0
    );
  };

  container.querySelectorAll<HTMLElement>('.clip-reveal').forEach((box) => {
    attachBandCurtain(box);
  });

  // 5. Kinetic 3D Engineering Chronicle (Three.js Prism & Caustic Sculpture + HUD Reveal)
  const cosmicSec = container.querySelector<HTMLElement>('#cosmic-trajectory');
  const cosmicCanvas = container.querySelector<HTMLCanvasElement>('#cosmic-canvas');
  if (cosmicSec && cosmicCanvas) {
    cosmic = initDevPath(cosmicCanvas);
    const cards = Array.from(cosmicSec.querySelectorAll<HTMLElement>('.js-cosmic-card'));
    const waypoints = Array.from(cosmicSec.querySelectorAll<HTMLButtonElement>('.js-cosmic-waypoint'));
    const sectorEl = cosmicSec.querySelector<HTMLElement>('#cosmic-sector-readout');
    const years = ['2020', '2022', '2024', '2026'];
    let activeIdx = 0;

    const setEpoch = (nextIdx: number) => {
      if (nextIdx === activeIdx) return;
      const prevIdx = activeIdx;
      activeIdx = nextIdx;
      cosmic?.setActiveEpoch(nextIdx);
      if (sectorEl) sectorEl.textContent = `ERA // ${years[nextIdx] || '2026'}`;

      waypoints.forEach((w, i) => w.classList.toggle('is-active', i === nextIdx));

      // Strictly hide all non-active cards first so fast scrolling never causes overlapping text
      gsap.killTweensOf(cards);
      cards.forEach((c, i) => {
        if (i !== nextIdx && i !== prevIdx) {
          c.classList.remove('is-active');
          gsap.set(c, { opacity: 0, y: 18, clearProps: 'clipPath' });
        }
      });

      const outCard = cards[prevIdx];
      const inCard = cards[nextIdx];
      if (outCard && inCard) {
        if (reducedMotion) {
          outCard.classList.remove('is-active');
          gsap.set(outCard, { opacity: 0 });
          inCard.classList.add('is-active');
          gsap.set(inCard, { opacity: 1, y: 0 });
          return;
        }
        outCard.classList.remove('is-active');
        gsap.to(outCard, {
          y: nextIdx > prevIdx ? -14 : 14,
          opacity: 0,
          duration: 0.16,
          ease: 'power2.in',
        });
        inCard.classList.add('is-active');
        gsap.fromTo(
          inCard,
          { y: nextIdx > prevIdx ? 18 : -18, opacity: 0, clipPath: 'inset(0% 0% 100% 0%)' },
          { y: 0, opacity: 1, clipPath: 'inset(0% 0% 0% 0%)', duration: 0.38, delay: 0.08, ease: 'power3.out' }
        );
      }
    };

    ScrollTrigger.create({
      trigger: cosmicSec,
      start: 'top top',
      end: 'bottom bottom',
      scrub: true,
      onUpdate: (self) => {
        cosmic?.setProgress(self.progress);
        const idx = Math.min(cards.length - 1, Math.floor(self.progress * cards.length));
        setEpoch(idx);
      },
    });

    waypoints.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        const secTop = cosmicSec.getBoundingClientRect().top + window.scrollY;
        const maxTravel = Math.max(1, cosmicSec.offsetHeight - window.innerHeight);
        const targetY = secTop + ((idx + 0.35) / cards.length) * maxTravel;
        if (lenis) {
          lenis.scrollTo(targetY, { duration: 1.0 });
        } else {
          window.scrollTo({ top: targetY, behavior: 'smooth' });
        }
      });
    });
  }

  // 6. Capabilities Smooth Progress Bars (About page, bidirectional)
  container.querySelectorAll<HTMLElement>('.js-capability-bar').forEach((bar, idx) => {
    const level = bar.dataset.level || '85';
    gsap.fromTo(
      bar,
      { scaleX: 0 },
      {
        scaleX: Number(level) / 100,
        duration: 0.85 + (idx % 3) * 0.14,
        delay: (idx % 4) * 0.04,
        ease: 'power3.out',
        scrollTrigger: {
          trigger: bar,
          start: 'top 92%',
          end: 'bottom 10%',
          toggleActions: 'play reverse play reverse',
        },
      }
    );
  });

  // 6b. Pinned 3D Side-Flipper + Center-Scroll Project Showcase
  const showcaseSec = container.querySelector<HTMLElement>('#project-showcase-3d');
  if (showcaseSec) {
    const items = Array.from(showcaseSec.querySelectorAll<HTMLElement>('.js-showcase-item'));
    const leftItems = Array.from(showcaseSec.querySelectorAll<HTMLElement>('.js-flip-drum-left .flip-drum-item'));
    const rightItems = Array.from(showcaseSec.querySelectorAll<HTMLElement>('.js-flip-drum-right .flip-drum-item'));
    let currentIdx = 0;

    const flipDrumTo = (nextIdx: number) => {
      if (nextIdx === currentIdx) return;
      const dir = nextIdx > currentIdx ? 1 : -1;
      const prevIdx = currentIdx;
      currentIdx = nextIdx;

      items.forEach((el, i) => el.classList.toggle('is-active', i === nextIdx));

      const animatePair = (list: HTMLElement[]) => {
        const outEl = list[prevIdx];
        const inEl = list[nextIdx];
        if (!outEl || !inEl) return;

        if (reducedMotion) {
          outEl.classList.remove('is-active');
          inEl.classList.add('is-active');
          return;
        }

        gsap.killTweensOf([outEl, inEl]);
        gsap.to(outEl, {
          rotateX: dir * 75,
          y: dir * -22,
          opacity: 0,
          duration: 0.34,
          ease: 'power2.in',
          onComplete: () => outEl.classList.remove('is-active'),
        });

        inEl.classList.add('is-active');
        gsap.fromTo(
          inEl,
          { rotateX: dir * -75, y: dir * 22, opacity: 0 },
          { rotateX: 0, y: 0, opacity: 1, duration: 0.42, ease: 'power3.out' }
        );
      };

      animatePair(leftItems);
      animatePair(rightItems);
    };

    items.forEach((item, idx) => {
      if (!reducedMotion) {
        gsap.fromTo(
          item,
          { y: 32, opacity: 0.15 },
          {
            y: 0,
            opacity: 1,
            duration: 0.55,
            ease: 'power3.out',
            scrollTrigger: {
              trigger: item,
              start: 'top 90%',
              end: 'bottom 10%',
              toggleActions: 'play reverse play reverse',
            },
          }
        );
      }

      ScrollTrigger.create({
        trigger: item,
        start: 'top 56%',
        end: 'bottom 44%',
        onEnter: () => flipDrumTo(idx),
        onEnterBack: () => flipDrumTo(idx),
      });
    });
  }

  // 7. GitHub 52-Week Contribution Heatmap: Live Sync + Point-by-Point Reveal + Interactive Pin/Ripple
  const contribGrid = container.querySelector<HTMLElement>('#github-contrib-grid');
  const contribReadout = container.querySelector<HTMLElement>('#contrib-readout');
  const contribTotalEl = container.querySelector<HTMLElement>('#contrib-total-count');
  if (contribGrid && contribReadout) {
    const cells = Array.from(contribGrid.querySelectorAll<HTMLElement>('.contrib-cell'));

    // Sync live GitHub contribution calendar without blocking initial render
    fetch('https://github-contributions-api.jogruber.de/v4/Kennji-pm?y=last')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { total?: { lastYear?: number }; contributions?: { date: string; count: number; level: number }[] } | null) => {
        if (!data?.contributions?.length) return;
        const recent = data.contributions.slice(-cells.length);
        recent.forEach((entry, idx) => {
          const cell = cells[idx];
          if (!cell) return;
          cell.dataset.level = String(entry.level);
          const countText =
            entry.count === 0
              ? 'No contributions'
              : entry.count === 1
                ? '1 contribution'
                : `${entry.count} contributions`;
          const repo = cell.dataset.repo ? ` · ${cell.dataset.repo}` : '';
          const label = `${entry.date} · ${countText}${repo}`;
          cell.dataset.label = label;
          cell.setAttribute('aria-label', label);
          cell.setAttribute('title', label);
        });
        if (contribTotalEl && typeof data.total?.lastYear === 'number') {
          contribTotalEl.textContent = String(data.total.lastYear);
        }
      })
      .catch(() => {
        // Keep bundled real GitHub snapshot if offline/rate-limited
      });
    if (!reducedMotion && cells.length > 0) {
      gsap.fromTo(
        cells,
        { scale: 0, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.32,
          stagger: { amount: 0.75, from: 'start', grid: [7, 52] },
          ease: 'power3.out',
          scrollTrigger: {
            trigger: contribGrid,
            start: 'top 88%',
            end: 'bottom 12%',
            toggleActions: 'play reverse play reverse',
          },
        }
      );
    }

    let pinnedCell: HTMLElement | null = null;
    const updateReadout = (cell: HTMLElement | null) => {
      if (cell?.dataset.label) {
        contribReadout.textContent = cell.dataset.label.toUpperCase();
        contribReadout.style.color = 'var(--accent-ember)';
      }
    };

    contribGrid.addEventListener('pointerover', (e) => {
      const cell = (e.target as HTMLElement | null)?.closest<HTMLElement>('.contrib-cell');
      if (cell) updateReadout(cell);
    });
    contribGrid.addEventListener('focusin', (e) => {
      const cell = (e.target as HTMLElement | null)?.closest<HTMLElement>('.contrib-cell');
      if (cell) updateReadout(cell);
    });
    contribGrid.addEventListener('click', (e) => {
      const cell = (e.target as HTMLElement | null)?.closest<HTMLElement>('.contrib-cell');
      if (!cell) return;
      pinnedCell?.classList.remove('is-pinned');
      pinnedCell = cell === pinnedCell ? null : cell;
      if (pinnedCell) {
        pinnedCell.classList.add('is-pinned');
        updateReadout(pinnedCell);
        const idx = Number(pinnedCell.dataset.idx || -1);
        const neighbors = [idx - 7, idx + 7, idx - 1, idx + 1];
        neighbors.forEach((n) => {
          const nb = cells[n];
          if (nb) {
            nb.classList.add('is-ripple');
            window.setTimeout(() => nb.classList.remove('is-ripple'), 320);
          }
        });
      } else {
        contribReadout.textContent = 'HOVER OR CLICK CELL TO INSPECT';
        contribReadout.style.color = 'var(--ink)';
      }
    });
    contribGrid.addEventListener('pointerleave', () => {
      if (pinnedCell) {
        updateReadout(pinnedCell);
      } else {
        contribReadout.textContent = 'HOVER OR CLICK CELL TO INSPECT';
        contribReadout.style.color = 'var(--ink)';
      }
    });
  }

  // 8. Finale Curtain Parallax & Shade (rebound per Barba page)
  const finale = document.getElementById('ember-finale');
  const finaleInner = document.getElementById('finale-inner');
  const finaleShade = document.getElementById('finale-shade');
  if (!reducedMotion && finale && finaleInner && finaleShade) {
    gsap
      .timeline({
        scrollTrigger: { trigger: finale, start: 'top bottom', end: 'top top', scrub: true },
      })
      .fromTo(finaleInner, { yPercent: -18 }, { yPercent: 0, ease: 'none' }, 0)
      .fromTo(finaleShade, { opacity: 0.85 }, { opacity: 0, ease: 'none' }, 0);
  }
}

function initEmberFinale() {
  const finale = document.getElementById('ember-finale');
  const finaleInner = document.getElementById('finale-inner');
  if (!finale || !finaleInner) return;

  // Hide completely & inert when outside viewport
  const io = new IntersectionObserver(([entry]) => {
    const on = entry.isIntersecting;
    isFinaleVisible = on;
    finaleInner.style.visibility = on ? 'visible' : 'hidden';
    finaleInner.toggleAttribute('inert', !on);
    window.dispatchEvent(new CustomEvent('finale:visible', { detail: on }));
    syncCanvasStateFn?.();
  });
  io.observe(finale);

  const clockEl = document.getElementById('finale-clock');
  const dawnBtn = document.getElementById('finale-dawn-btn');
  const coordEl = finale.querySelector<HTMLElement>('.js-finale-coords');
  const form = document.getElementById('finale-cmd-form') as HTMLFormElement | null;
  const prefixEl = document.getElementById('finale-cmd-prefix');
  const input = document.getElementById('finale-cmd-input') as HTMLInputElement | null;
  const list = document.getElementById('finale-cmd-list');
  const replyEl = document.getElementById('finale-server-reply');
  const respawnBtn = document.getElementById('finale-respawn-btn');

  // 1. Live Hanoi clock + Dawn countdown (estimated 06:00:00 GMT+7)
  let morningPreview = false;
  const updateFinaleTime = () => {
    const now = new Date();
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Ho_Chi_Minh',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(now);

    const hh = Number(parts.find((p) => p.type === 'hour')?.value || 0);
    const mm = Number(parts.find((p) => p.type === 'minute')?.value || 0);
    const ss = Number(parts.find((p) => p.type === 'second')?.value || 0);

    if (clockEl) {
      clockEl.textContent = `${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:${String(ss).padStart(2, '0')} GMT+7`;
    }

    const nowSec = hh * 3600 + mm * 60 + ss;
    const dawnSec = 6 * 3600;
    let diff = dawnSec - nowSec;
    if (diff <= 0) diff += 24 * 3600;
    const dh = Math.floor(diff / 3600);
    const dm = Math.floor((diff % 3600) / 60);
    const ds = diff % 60;
    if (dawnBtn && !morningPreview) {
      dawnBtn.textContent = `DAWN IN ${String(dh).padStart(2, '0')}:${String(dm).padStart(2, '0')}:${String(ds).padStart(2, '0')} (EST.)`;
    }
  };
  updateFinaleTime();
  window.setInterval(updateFinaleTime, 1000);

  dawnBtn?.addEventListener('click', () => {
    morningPreview = !morningPreview;
    if (morningPreview) {
      setClockSimulationFn?.(6.5);
      dawnBtn.textContent = 'MORNING PREVIEW · CLICK FOR LIVE';
    } else {
      setClockSimulationFn?.(null);
      updateFinaleTime();
    }
  });

  // 2. Lantern + Chunk Coordinates + Bellows Hold
  let lantern = { x: window.innerWidth * 0.5, y: window.innerHeight * 0.5 };
  const setLantern = (clientX: number, clientY: number) => {
    const r = finaleInner.getBoundingClientRect();
    lantern.x = Math.max(0, Math.min(r.width, clientX - r.left));
    lantern.y = Math.max(0, Math.min(r.height, clientY - r.top));
    finaleInner.style.setProperty('--lantern-x', `${lantern.x.toFixed(0)}px`);
    finaleInner.style.setProperty('--lantern-y', `${lantern.y.toFixed(0)}px`);
  };

  finaleInner.addEventListener('pointermove', (e) => setLantern(e.clientX, e.clientY), { passive: true });
  finaleInner.addEventListener('pointerdown', (e) => {
    setLantern(e.clientX, e.clientY);
    const target = e.target as HTMLElement | null;
    if (!target?.closest('input, button, a, li')) {
      silk?.setBellows(true);
    }
  });
  window.addEventListener('pointerup', () => silk?.setBellows(false));

  if (!reducedMotion) {
    window.setInterval(() => {
      if (!coordEl) return;
      const bx = Math.round((lantern.x - window.innerWidth / 2) / 16);
      const bz = Math.round((lantern.y - window.innerHeight / 2) / 16);
      const cx = Math.floor(bx / 16);
      const cz = Math.floor(bz / 16);
      coordEl.textContent = `X ${bx} · Z ${bz} · CHUNK ${cx},${cz}`;
    }, 50);
  }

  // 3. Giant Single-Line Command Combobox + Auto-Shrink + VisualViewport
  if (input && list && form) {
    const options = Array.from(list.querySelectorAll<HTMLLIElement>('[role="option"]'));
    let selectedIdx = 0;

    const fitInputFont = () => {
      const baseMax = Math.min(68, Math.max(24, window.innerWidth * 0.048));
      let size = baseMax;
      input.style.fontSize = `${size}px`;
      while (input.scrollWidth > input.clientWidth && size > 16) {
        size -= 2;
        input.style.fontSize = `${size}px`;
      }
    };

    const setDropdownOpen = (open: boolean) => {
      list.hidden = !open;
      input.setAttribute('aria-expanded', String(open));
      if (open && options[selectedIdx]) {
        input.setAttribute('aria-activedescendant', options[selectedIdx].id);
      } else {
        input.setAttribute('aria-activedescendant', '');
      }
    };

    const updateSelected = (idx: number) => {
      const visible = options.filter((o) => !o.hidden);
      if (visible.length === 0) return;
      selectedIdx = ((idx % visible.length) + visible.length) % visible.length;
      options.forEach((o) => {
        o.classList.remove('is-selected');
        o.setAttribute('aria-selected', 'false');
      });
      const active = visible[selectedIdx];
      active.classList.add('is-selected');
      active.setAttribute('aria-selected', 'true');
      input.setAttribute('aria-activedescendant', active.id);
    };

    const filterOptions = (val: string) => {
      if (!val.startsWith('/')) {
        setDropdownOpen(false);
        if (prefixEl) prefixEl.textContent = '/msg kennji';
        return;
      }
      if (prefixEl) prefixEl.textContent = '>';
      const q = val.toLowerCase();
      let anyVisible = false;
      options.forEach((opt) => {
        const cmd = (opt.dataset.cmd || '').toLowerCase();
        const match = cmd.startsWith(q) || q === '/';
        opt.hidden = !match;
        if (match) anyVisible = true;
      });
      setDropdownOpen(anyVisible);
      updateSelected(0);
    };

    const executeCommand = async (raw: string) => {
      const trimmed = raw.trim();
      setDropdownOpen(false);

      if (trimmed === '/projects') {
        if (replyEl) replyEl.textContent = '[Server] Warping to /projects...';
        barba.go('/projects');
        return;
      }
      if (trimmed === '/github') {
        if (replyEl) replyEl.textContent = '[Server] Opening github.com/Kennji-pm...';
        window.open('https://github.com/Kennji-pm', '_blank', 'noopener,noreferrer');
        return;
      }
      if (trimmed === '/support') {
        if (replyEl) replyEl.textContent = '[Server] Warping to /contact...';
        barba.go('/contact');
        return;
      }
      if (trimmed === '/copy email') {
        try {
          await navigator.clipboard.writeText('contact@kennji.dev');
          if (replyEl) replyEl.textContent = '[Kennji] Copied contact@kennji.dev to clipboard.';
        } catch {
          if (replyEl) replyEl.textContent = '[Kennji] Email: contact@kennji.dev';
        }
        return;
      }

      const msgBody = trimmed.replace(/^\/msg\s+kennji\s*/i, '').trim();
      if (!msgBody) {
        if (replyEl) replyEl.textContent = '[Server] Type a message or select a /command.';
        return;
      }

      silk?.triggerEmberBurst();
      form.classList.add('is-sent');
      if (replyEl) replyEl.textContent = '[Kennji] Message queued via mail client.';
      window.setTimeout(() => {
        form.classList.remove('is-sent');
        input.value = '';
        if (prefixEl) prefixEl.textContent = '/msg kennji';
        fitInputFont();
      }, 280);
      window.location.href = `mailto:contact@kennji.dev?subject=${encodeURIComponent('Nightfall Portfolio Inquiry')}&body=${encodeURIComponent(msgBody)}`;
    };

    let typingTimer: number | undefined;
    input.addEventListener('input', () => {
      form.classList.add('is-typing');
      window.clearTimeout(typingTimer);
      typingTimer = window.setTimeout(() => form.classList.remove('is-typing'), 240);
      fitInputFont();
      filterOptions(input.value);
    });

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Tab' && !list.hidden) {
        e.preventDefault();
        const visible = options.filter((o) => !o.hidden);
        const active = visible[selectedIdx];
        if (active?.dataset.cmd) {
          input.value = active.dataset.cmd;
          fitInputFont();
          if (!active.dataset.cmd.endsWith(' ')) {
            setDropdownOpen(false);
          }
        }
      } else if (e.key === 'ArrowDown' && !list.hidden) {
        e.preventDefault();
        updateSelected(selectedIdx + 1);
      } else if (e.key === 'ArrowUp' && !list.hidden) {
        e.preventDefault();
        updateSelected(selectedIdx - 1);
      } else if (e.key === 'Escape') {
        setDropdownOpen(false);
      }
    });

    options.forEach((opt) => {
      opt.addEventListener('click', () => {
        const cmd = opt.dataset.cmd || '';
        if (cmd.endsWith(' ')) {
          input.value = cmd;
          if (prefixEl) prefixEl.textContent = '>';
          fitInputFont();
          setDropdownOpen(false);
          input.focus();
        } else {
          executeCommand(cmd);
        }
      });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!list.hidden) {
        const visible = options.filter((o) => !o.hidden);
        const active = visible[selectedIdx];
        if (active?.dataset.cmd && !active.dataset.cmd.endsWith(' ')) {
          executeCommand(active.dataset.cmd);
          return;
        }
      }
      executeCommand(input.value);
    });

    window.addEventListener('resize', fitInputFont);

    if (window.visualViewport) {
      const onVV = () => {
        const offset = Math.max(0, window.innerHeight - window.visualViewport!.height);
        finale.style.setProperty('--vv-offset', `${offset}px`);
      };
      window.visualViewport.addEventListener('resize', onVV);
    }
  }

  // 4. RESPAWN ↑ (Lift ribbon out of ember bed & scroll to top)
  respawnBtn?.addEventListener('click', () => {
    silk?.setFooterMode(0);
    if (lenis) {
      lenis.scrollTo(0, { duration: 1.1 });
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  });

  // 5. Fallback trigger for pages without .js-silk-zone
  window.addEventListener(
    'scroll',
    () => {
      if (syncCanvasStateFn) return;
      const silkCanvas = document.getElementById('silk-canvas');
      if (!silkCanvas) return;
      if (isFinaleVisible) {
        const fRect = finale.getBoundingClientRect();
        const clipTop = Math.max(0, fRect.top - 62);
        silkCanvas.style.zIndex = '3';
        silkCanvas.style.visibility = 'visible';
        silkCanvas.style.clipPath = `inset(${clipTop}px 0px 0px 0px)`;
        silk?.setFooterMode(1);
        silk?.setPaused(false);
      } else {
        silkCanvas.style.visibility = 'hidden';
        silk?.setFooterMode(0);
        silk?.setPaused(true);
      }
    },
    { passive: true }
  );
}

function initGitHubFilter(container: HTMLElement) {
  const filterBar = container.querySelector<HTMLElement>('[data-repo-filters]');
  const cards = Array.from(container.querySelectorAll<HTMLElement>('[data-repo-lang]'));
  if (!filterBar || cards.length === 0) return;

  filterBar.querySelectorAll<HTMLButtonElement>('.js-lang-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetLang = btn.dataset.lang || 'ALL';
      filterBar.querySelectorAll<HTMLButtonElement>('.js-lang-btn').forEach((b) => {
        b.style.background = 'transparent';
        b.style.color = 'var(--ink-muted)';
        b.style.borderColor = 'var(--border-strong)';
      });
      btn.style.background = 'var(--accent-ember)';
      btn.style.color = 'var(--ink-dark)';
      btn.style.borderColor = 'var(--accent-ember)';

      cards.forEach((card) => {
        const match = targetLang === 'ALL' || card.dataset.repoLang === targetLang;
        card.style.display = match ? 'flex' : 'none';
      });
      ScrollTrigger.refresh();
    });
  });
}

function initSplitProjects(container: HTMLElement) {
  const sec = container.querySelector<HTMLElement>('#split-projects');
  if (!sec) return;

  // 1. Continuous rightward marquee on capsule track
  const capsuleTrack = sec.querySelector<HTMLElement>('.js-capsule-track');
  if (capsuleTrack && !reducedMotion) {
    gsap.fromTo(
      capsuleTrack,
      { xPercent: -50 },
      { xPercent: 0, duration: 10, repeat: -1, ease: 'none' }
    );
  }

  // 2. Beveled square tile matrices: scroll reveal + continuous running wave + magnetic pointer parting
  sec.querySelectorAll<HTMLElement>('.js-bevel-matrix').forEach((matrix) => {
    const tiles = Array.from(matrix.querySelectorAll<HTMLElement>('.js-bevel-tile'));
    if (tiles.length === 0) return;

    if (!reducedMotion) {
      gsap.fromTo(
        tiles,
        { scale: 0.25, opacity: 0 },
        {
          scale: 1,
          opacity: 1,
          duration: 0.45,
          stagger: { amount: 0.45, from: 'start', grid: [4, 20] },
          ease: 'power3.out',
          scrollTrigger: {
            trigger: matrix,
            start: 'top 90%',
            end: 'bottom 10%',
            toggleActions: 'play reverse play reverse',
          },
        }
      );

      // Continuous subtle running shimmer wave across columns
      const cols = 20;
      const wave = { col: -3 };
      gsap.to(wave, {
        col: cols + 3,
        duration: 2.6,
        repeat: -1,
        ease: 'none',
        onUpdate: () => {
          for (let i = 0; i < tiles.length; i++) {
            const c = i % cols;
            const d = Math.abs(c - wave.col);
            tiles[i].style.filter = d < 2.2 ? `brightness(${(1 + (1 - d / 2.2) * 0.45).toFixed(2)})` : '';
          }
        },
      });

      // Interactive pointer repulsion (tiles part away from cursor like in reference)
      matrix.addEventListener('pointermove', (e) => {
        const mr = matrix.getBoundingClientRect();
        const px = e.clientX;
        const py = e.clientY;
        if (px < mr.left || px > mr.right || py < mr.top || py > mr.bottom) return;

        for (const tile of tiles) {
          const r = tile.getBoundingClientRect();
          const cx = r.left + r.width / 2;
          const cy = r.top + r.height / 2;
          const dx = cx - px;
          const dy = cy - py;
          const dist = Math.hypot(dx, dy);
          if (dist < 88) {
            const force = 1 - dist / 88;
            const angle = Math.atan2(dy, dx);
            const push = force * 24;
            gsap.to(tile, {
              x: Math.cos(angle) * push,
              y: Math.sin(angle) * push,
              rotation: (dx / 88) * 16,
              scale: 1 - force * 0.14,
              duration: 0.24,
              ease: 'power3.out',
              overwrite: 'auto',
            });
          } else {
            gsap.to(tile, {
              x: 0,
              y: 0,
              rotation: 0,
              scale: 1,
              duration: 0.5,
              ease: 'elastic.out(1, 0.55)',
              overwrite: 'auto',
            });
          }
        }
      });

      matrix.addEventListener('pointerleave', () => {
        gsap.to(tiles, {
          x: 0,
          y: 0,
          rotation: 0,
          scale: 1,
          duration: 0.55,
          ease: 'elastic.out(1, 0.55)',
          overwrite: 'auto',
        });
      });
    }
  });

  if (!reducedMotion) {
    sec.querySelectorAll<HTMLElement>('.js-split-card').forEach((card) => {
      gsap.fromTo(
        card,
        { y: 24, opacity: 0.15 },
        {
          y: 0,
          opacity: 1,
          duration: 0.55,
          ease: 'power3.out',
          scrollTrigger: {
            trigger: card,
            start: 'top 88%',
            end: 'bottom 12%',
            toggleActions: 'play reverse play reverse',
          },
        }
      );
    });
  }
}

function initPage(container: HTMLElement, namespace: string) {
  updateActiveNav();
  applyDiscordPresenceUI();
  setupLenis();
  silk?.setRouteMorph(namespace);
  initSilkZone(container);
  initScrollEffects(container);
  initSplitProjects(container);
  initGitHubFilter(container);

  const copyBtn = container.querySelector<HTMLButtonElement>('[data-copy-email]');
  if (copyBtn) {
    copyBtn.addEventListener('click', async () => {
      const email = copyBtn.dataset.copyEmail || 'contact@kennji.dev';
      try {
        await navigator.clipboard.writeText(email);
        const old = copyBtn.textContent;
        copyBtn.textContent = 'Copied to clipboard ✓';
        setTimeout(() => {
          copyBtn.textContent = old;
        }, 1800);
      } catch {
        // Ignore clipboard errors
      }
    });
  }

  ScrollTrigger.refresh();
}

function cleanupBeforeLeave(currentContainer?: HTMLElement) {
  if (closeNavFn) closeNavFn();
  if (heroCleanup) {
    heroCleanup();
    heroCleanup = null;
  }
  if (cosmic) {
    cosmic.destroy();
    cosmic = null;
  }
  activeObservers.forEach((io) => io.disconnect());
  activeObservers = [];
  if (currentContainer) {
    gsap.killTweensOf(currentContainer.querySelectorAll('*'));
  }
  if (hideCursorFn) hideCursorFn();
  ScrollTrigger.getAll().forEach((t) => t.kill());
  ScrollTrigger.clearScrollMemory();
}

function focusPageHeading(container: HTMLElement) {
  const h1 = container.querySelector<HTMLElement>('h1');
  if (h1) {
    h1.setAttribute('tabindex', '-1');
    h1.focus({ preventScroll: true });
  }
  const statusEl = document.getElementById('barba-a11y-status');
  if (statusEl) {
    statusEl.textContent = `Loaded ${document.title}`;
  }
}

function initBarba() {
  const veil = document.getElementById('chunkveil');
  const grid = document.getElementById('chunkgrid');
  const log = document.getElementById('chunklog');
  const emberVeil = document.getElementById('ember-veil');

  const TICK = 0.05;
  const EMBER = '#e0a03a';
  const DARK = '#050505';
  let cols = 11;
  let rows = 6;
  let size = 100;
  let cells: HTMLElement[] = [];
  let tWait = 0;

  const build = () => {
    if (!grid) return;
    size = Math.max(64, Math.round(window.innerWidth / 11));
    cols = Math.max(1, Math.ceil(window.innerWidth / size));
    rows = Math.max(1, Math.ceil(Math.max(1, window.innerHeight - 62) / size));
    grid.style.setProperty('--cols', String(cols));
    grid.style.setProperty('--rows', String(rows));
    grid.replaceChildren(...Array.from({ length: cols * rows }, () => document.createElement('i')));
    cells = Array.from(grid.children) as HTMLElement[];
  };

  const ring = (i: number, ox: number, oy: number) =>
    Math.max(Math.abs((i % cols) - ox), Math.abs(((i / cols) | 0) - oy));

  const originFrom = (trigger: unknown): [number, number] => {
    if (!(trigger instanceof Element)) return [cols >> 1, rows >> 1];
    const r = trigger.getBoundingClientRect();
    return [
      Math.max(0, Math.min(cols - 1, ((r.left + r.width / 2) / size) | 0)),
      Math.max(0, Math.min(rows - 1, ((r.top + r.height / 2 - 62) / size) | 0)),
    ];
  };

  const cover = (ox: number, oy: number) =>
    gsap.fromTo(
      cells,
      { opacity: 0, backgroundColor: EMBER },
      {
        opacity: 1,
        backgroundColor: DARK,
        duration: TICK * 3,
        ease: 'steps(3)',
        delay: (i: number) => ring(i, ox, oy) * TICK,
      }
    );

  const reveal = () => {
    const cx = cols >> 1;
    const cy = rows >> 1;
    const max = Math.max(0, ...cells.map((_, i) => ring(i, cx, cy)));
    if (log) gsap.to(log, { autoAlpha: 0, duration: 0, delay: max * TICK });
    return gsap.to(cells, {
      opacity: 0,
      duration: TICK * 2,
      ease: 'steps(2)',
      delay: (i: number) => (max - ring(i, cx, cy)) * TICK,
    });
  };

  let flipState: {
    rect: DOMRect;
    title: string;
    meta: string;
    fontSize: string;
  } | null = null;
  let flipClone: HTMLElement | null = null;

  barba.init({
    preventRunning: true,
    sync: false,
    transitions: [
      {
        name: 'reduced',
        priority: 10,
        custom: () => reducedMotion,
        leave: ({ current }) => {
          cleanupBeforeLeave(current.container);
          return gsap.to(current.container, { opacity: 0, duration: 0.12 });
        },
        enter: async ({ next }) => {
          forceScrollTop();
          gsap.set(next.container, { opacity: 0 });
          await new Promise<void>((r) => requestAnimationFrame(() => r()));
          initPage(next.container, next.namespace || 'home');
          ScrollTrigger.refresh(true);
          await gsap.to(next.container, { opacity: 1, duration: 0.12 });
          focusPageHeading(next.container);
        },
      },
      {
        name: 'project-flip',
        priority: 5,
        to: { namespace: ['project-detail'] },
        custom: ({ trigger }) =>
          trigger instanceof Element && Boolean(trigger.closest('[data-flip-card]')),
        async leave({ current, trigger }) {
          const card = (trigger as Element).closest<HTMLElement>('[data-flip-card]');
          const titleEl = card?.querySelector<HTMLElement>('[data-shared-title]');
          const metaEl = card?.querySelector<HTMLElement>('.split-project-bracket, .mono-tag');
          const rect = card ? card.getBoundingClientRect() : null;

          if (rect && titleEl) {
            const titleStyle = window.getComputedStyle(titleEl);
            flipState = {
              rect,
              title: titleEl.textContent?.trim() || '',
              meta: metaEl?.textContent?.trim() || '',
              fontSize: titleStyle.fontSize,
            };

            flipClone = document.createElement('div');
            flipClone.style.cssText = `
              position: fixed; z-index: 125; pointer-events: none;
              top: ${rect.top}px; left: ${rect.left}px;
              width: ${rect.width}px; height: ${rect.height}px;
              border: 1px solid var(--accent-ember);
              background: linear-gradient(135deg, rgba(245, 158, 11, 0.14), rgba(8, 7, 9, 0.96) 76%);
              padding: clamp(1.5rem, 3vw, 2.5rem);
              display: flex; flex-direction: column; justify-content: center; gap: 0.75rem;
              box-shadow: 0 24px 60px rgba(0, 0, 0, 0.75);
              overflow: hidden;
            `;
            flipClone.innerHTML = `
              <div class="mono-tag js-flip-meta" style="color:var(--accent-ember); font-weight:700;">${flipState.meta}</div>
              <div class="js-flip-title" style="font-family:var(--font-display); font-weight:800; color:var(--ink); line-height:1.06; letter-spacing:-0.03em; font-size:${flipState.fontSize}; text-transform:uppercase;">${flipState.title}</div>
            `;
            document.body.appendChild(flipClone);
            gsap.to(flipClone, { scale: 1.02, duration: 0.24, ease: 'power2.out' });
          }

          cleanupBeforeLeave(current.container);
          await gsap.to(current.container, { opacity: 0, duration: 0.24, ease: 'power2.out' });
          gsap.set(current.container, { display: 'none' });
        },
        async enter({ next }) {
          forceScrollTop();
          gsap.set(next.container, { opacity: 0, clearProps: 'transform' });
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          initPage(next.container, next.namespace || 'project-detail');
          ScrollTrigger.refresh(true);

          const destFrame = next.container.querySelector<HTMLElement>('[data-project-hero-frame]');
          const destTitle = next.container.querySelector<HTMLElement>('h1[data-shared-title]');

          if (flipClone && flipState && destFrame && destTitle) {
            const dest = destFrame.getBoundingClientRect();
            const destTitleFont = window.getComputedStyle(destTitle).fontSize;
            const cloneTitle = flipClone.querySelector<HTMLElement>('.js-flip-title');

            gsap.set(destFrame, { opacity: 0 });
            gsap.to(next.container, { opacity: 1, duration: 0.4, delay: 0.2, ease: 'power2.out' });

            const tl = gsap.timeline({
              onComplete: () => {
                gsap.set(destFrame, { opacity: 1 });
                flipClone?.remove();
                flipClone = null;
                flipState = null;
              },
            });

            tl.to(
              flipClone,
              {
                top: dest.top,
                left: dest.left,
                width: dest.width,
                height: dest.height,
                scale: 1,
                borderColor: 'rgba(248, 244, 239, 0.28)',
                padding: window.getComputedStyle(destFrame).padding,
                duration: 0.58,
                ease: 'power4.inOut',
              },
              0
            );

            if (cloneTitle) {
              tl.to(
                cloneTitle,
                {
                  fontSize: destTitleFont,
                  textTransform: 'none',
                  duration: 0.58,
                  ease: 'power4.inOut',
                },
                0
              );
            }

            await tl;
          } else {
            flipClone?.remove();
            flipClone = null;
            flipState = null;
            await gsap.to(next.container, { opacity: 1, duration: 0.35, ease: 'power2.out' });
          }

          focusPageHeading(next.container);
        },
      },
      {
        name: 'ember-nightfall',
        priority: 3,
        to: { namespace: ['contact'] },
        async leave({ current, trigger }) {
          cleanupBeforeLeave(current.container);
          silk?.triggerEmberBurst();
          if (emberVeil) {
            let cx = '50%';
            let cy = '50%';
            if (trigger instanceof Element) {
              const r = trigger.getBoundingClientRect();
              cx = `${(((r.left + r.width / 2) / window.innerWidth) * 100).toFixed(1)}%`;
              cy = `${((((r.top + r.height / 2 - 62) / Math.max(1, window.innerHeight - 62))) * 100).toFixed(1)}%`;
            }
            emberVeil.style.visibility = 'visible';
            await gsap.fromTo(
              emberVeil,
              { clipPath: `circle(0% at ${cx} ${cy})` },
              { clipPath: `circle(150% at ${cx} ${cy})`, duration: 0.45, ease: 'power3.inOut' }
            );
          }
          gsap.set(current.container, { display: 'none' });
        },
        async enter({ next }) {
          forceScrollTop();
          gsap.set(next.container, { opacity: 1, clearProps: 'transform' });
          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          initPage(next.container, next.namespace || 'contact');
          ScrollTrigger.refresh(true);
          if (emberVeil) {
            await gsap.to(emberVeil, {
              clipPath: 'circle(0% at 50% 50%)',
              duration: 0.42,
              ease: 'power3.out',
            });
            emberVeil.style.visibility = 'hidden';
          }
          focusPageHeading(next.container);
        },
      },
      {
        name: 'chunk-load',
        priority: 1,
        async leave({ current, trigger, next }) {
          cleanupBeforeLeave(current.container);
          build();
          const isHistory = trigger === 'back' || trigger === 'forward';
          const [ox, oy] = originFrom(trigger);
          if (log) {
            log.textContent = `${isHistory ? 'unload' : 'load'} chunk ${ox - (cols >> 1)},${oy - (rows >> 1)}\n${next?.url?.path ?? ''}`;
            gsap.set(log, { autoAlpha: 1 });
          }
          if (veil) veil.style.visibility = 'visible';
          await cover(ox, oy);
          tWait = performance.now();
          gsap.set(current.container, { display: 'none' });
        },
        async enter({ next }) {
          if (log) {
            log.textContent += `\nfetched in ${Math.round(performance.now() - tWait)} ms`;
          }
          forceScrollTop();
          gsap.set(next.container, { opacity: 1, clearProps: 'transform' });

          await new Promise<void>((r) => requestAnimationFrame(() => requestAnimationFrame(() => r())));
          initPage(next.container, next.namespace || 'home');
          ScrollTrigger.refresh(true);

          await reveal();
          if (veil) veil.style.visibility = 'hidden';
          focusPageHeading(next.container);
        },
      },
    ],
  });

  barba.hooks.after(() => {
    ScrollTrigger.refresh(true);
  });
}

document.addEventListener('DOMContentLoaded', async () => {
  if ('scrollRestoration' in history) {
    history.scrollRestoration = 'manual';
  }
  forceScrollTop();

  initTickTelemetry();
  initLiveClock();
  initLanyardDiscord();
  initCursorPill();
  initClickReticle();
  initFullscreenNav();
  initEmberFinale();

  // Global copy-email delegation (works for persistent footer & contact page)
  document.addEventListener('click', async (e) => {
    const copyBtn = (e.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-copy-email]');
    if (!copyBtn) return;
    const email = copyBtn.dataset.copyEmail || 'contact@kennji.dev';
    try {
      await navigator.clipboard.writeText(email);
      const old = copyBtn.textContent;
      copyBtn.textContent = 'Copied ✓';
      setTimeout(() => {
        copyBtn.textContent = old;
      }, 1800);
    } catch {
      // Ignore clipboard errors
    }
  });

  const silkCanvas = document.getElementById('silk-canvas') as HTMLCanvasElement | null;
  if (silkCanvas) {
    silk = initSilkRibbon(silkCanvas);
  }

  const initialContainer = document.querySelector<HTMLElement>('[data-barba="container"]');
  const initialNs = initialContainer?.dataset.barbaNamespace || 'home';

  if (silkCanvas) {
    silkCanvas.style.opacity = '0';
  }
  if (initialContainer) {
    initPage(initialContainer, initialNs);
  }

  await Promise.all([runPreloader(Boolean(silk)), document.fonts.ready]);
  if (silkCanvas) {
    silkCanvas.style.opacity = '1';
  }
  initBarba();
});
