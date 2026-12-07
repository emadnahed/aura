// Aura — marketing site behaviour. No dependencies.
//
// 0. The hero: the app's splash → welcome shot (mockups 01 and 03), once per visit.
// 1. The figure: the app's own recolouring (components/aura/DressedFigure.tsx) on a canvas — per garment, a mask
//    tinted to the colour, then the fabric's shade and light layers on top, so folds and rim light stay real.
// 2. "Does this suit me?": a sample Warm Autumn palette with the app's verdicts and one sentence of why,
//    built top → bottoms → shoes, as the app's outfit chain does.
// 3. The story: on wide screens the phone is pinned and its screen follows the scroll.
// 4. The waitlist: opens the visitor's email app with the request until a real endpoint is set
//    (<meta name="aura-waitlist-endpoint" content="https://…">).

const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const root = document.documentElement;

/* ── 1 · Figure ──────────────────────────────────────────────────────── */

const LAYER_FILES = ['figure-cutout', 'top-mask', 'top-shade', 'top-light', 'bottom-mask', 'bottom-shade', 'bottom-light', 'shoes-mask', 'shoes-shade', 'shoes-light'];
const SLOTS = ['top', 'bottom', 'shoes'];

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

const layersReady = Promise.all(LAYER_FILES.map((name) => loadImage(`assets/figure/${name}.webp`))).then((imgs) =>
  Object.fromEntries(LAYER_FILES.map((name, i) => [name, imgs[i]])),
);

const hexToRgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbCss = ([r, g, b]) => `rgb(${r}, ${g}, ${b})`;

// Where each garment sits in the 2:3 figure (fractions of width and height, measured from the masks with a
// small margin). Tinting only these boxes, not the whole figure, is what keeps a colour change under a frame.
const BOXES = {
  top: [0.345, 0.255, 0.69, 0.71],
  bottom: [0.345, 0.655, 0.63, 0.866],
  shoes: [0.36, 0.855, 0.6, 0.92],
};

const canvasOf = (w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h });

class FigureView {
  constructor(canvas, colours) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.colours = Object.fromEntries(SLOTS.map((s) => [s, colours[s] ? hexToRgb(colours[s]) : null]));
    this.layers = null;
    this.prepared = null;
    new ResizeObserver(() => this.resize()).observe(canvas);
    layersReady.then((layers) => {
      this.layers = layers;
      this.resize();
    });
  }

  resize() {
    // 1.5× is sharp on any phone or retina screen at this size; 2× quadrupled the pixels for no visible gain.
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (!w || !h || !this.layers) return;
    if (this.canvas.width !== w || this.canvas.height !== h || !this.prepared) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.prepare(w, h);
    }
    this.draw();
  }

  /** Scale every layer once for this size: the body, and per garment its mask and its shade + light in one image. */
  prepare(w, h) {
    const L = this.layers;
    const base = canvasOf(w, h);
    base.getContext('2d').drawImage(L['figure-cutout'], 0, 0, w, h);
    const slots = {};
    for (const slot of SLOTS) {
      const [fx0, fy0, fx1, fy1] = BOXES[slot];
      const x = Math.floor(fx0 * w);
      const y = Math.floor(fy0 * h);
      const bw = Math.ceil((fx1 - fx0) * w);
      const bh = Math.ceil((fy1 - fy0) * h);
      const piece = (img) => {
        const c = canvasOf(bw, bh);
        c.getContext('2d').drawImage(img, -x, -y, w, h);
        return c;
      };
      const overlay = piece(L[`${slot}-shade`]);
      overlay.getContext('2d').drawImage(piece(L[`${slot}-light`]), 0, 0);
      slots[slot] = { x, y, mask: piece(L[`${slot}-mask`]), overlay, tint: canvasOf(bw, bh) };
    }
    this.prepared = { base, slots };
  }

  /** Change one garment's colour, instantly: the brand's outfit preview recolours in under 100 ms, with no animation.
   *  `null` shows the photo's own garment. */
  set(slot, hex) {
    this.colours[slot] = hex ? hexToRgb(hex) : null;
    this.draw();
  }

  draw() {
    const { ctx, prepared, canvas } = this;
    if (!prepared) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(prepared.base, 0, 0);
    for (const slot of SLOTS) {
      const rgb = this.colours[slot];
      if (!rgb) continue;
      const p = prepared.slots[slot];
      // tintColor in React Native: every opaque pixel of the mask becomes the colour, alpha kept.
      const t = p.tint.getContext('2d');
      t.globalCompositeOperation = 'copy';
      t.drawImage(p.mask, 0, 0);
      t.globalCompositeOperation = 'source-in';
      t.fillStyle = rgbCss(rgb);
      t.fillRect(0, 0, p.tint.width, p.tint.height);
      ctx.drawImage(p.tint, p.x, p.y);
      ctx.drawImage(p.overlay, p.x, p.y);
    }
  }
}

/* ── 2 · The sample palette and its verdicts ─────────────────────────── */

// Warm Autumn, exactly as the app's colour engine defines it (lib/colour/palettes.ts).
const TOPS = [
  { name: 'Dusty teal', hex: '#4F8A8B', kind: 'suits', why: 'Dusty teal sits in your warm range and lifts your undertone.' },
  { name: 'Rust', hex: '#B7472A', kind: 'suits', why: 'Rust echoes the warmth in your colouring without overpowering it.' },
  { name: 'Olive', hex: '#708238', kind: 'suits', why: 'Olive is earthy and warm, like your undertone, so it reads rich rather than flat.' },
  { name: 'Camel', hex: '#C19A6B', kind: 'suits', why: 'Camel is a warm neutral at your depth. It never washes you out.' },
  { name: 'Cream', hex: '#F3EBD9', kind: 'suits', why: 'Cream gives the freshness of white, softly enough for a warm undertone.' },
  { name: 'Moss', hex: '#8A9A5B', kind: 'suits', why: 'Moss is a muted warm green that sits easily with your colouring.' },
  { name: 'Terracotta', hex: '#C8664B', kind: 'suits', why: 'Terracotta is warm and soft, close to your natural contrast.' },
  { name: 'Mustard', hex: '#D4A017', kind: 'suits', why: 'Mustard brings warm light up to your face.' },
  { name: 'Icy blue', hex: '#D6ECF3', kind: 'not', light: true, why: 'Icy blue is cool and pale; next to a warm undertone it can look grey.', instead: 'Dusty teal' },
  { name: 'Pure white', hex: '#FFFFFF', kind: 'not', light: true, why: 'Pure white is stark next to warm skin.', instead: 'Cream' },
  { name: 'Fuchsia', hex: '#D1338A', kind: 'not', light: true, why: 'Cool, bright pinks can wash out a warm undertone.', instead: 'Terracotta' },
];

const BOTTOMS = [
  { name: 'Cream', hex: '#F3EBD9', kind: 'suits', why: (top) => `Cream lets the ${top} lead and keeps the outfit light.` },
  { name: 'Camel', hex: '#C19A6B', kind: 'suits', why: (top) => `Camel is a warm neutral that grounds the ${top}.` },
  { name: 'Olive', hex: '#708238', kind: 'suits', why: (top) => `Olive shares the same earthy warmth as the ${top}.` },
  { name: 'Chocolate', hex: '#4A2E20', kind: 'suits', why: (top) => `Chocolate is a deep warm base; the ${top} stands out against it.` },
  { name: 'Charcoal', hex: '#3A3A3C', kind: 'close', why: (top) => `Charcoal is cooler than your range. It works as a quiet base under the ${top}; chocolate does the same job more warmly.`, instead: 'Chocolate' },
  { name: 'Pure white', hex: '#FFFFFF', kind: 'not', light: true, why: () => 'Pure white is stark next to warm colours.', instead: 'Cream' },
];

const SHOES = [
  { name: 'Camel', hex: '#C19A6B', kind: 'suits', why: () => 'Camel kolhapuris tie the warm colours together.' },
  { name: 'Brown', hex: '#7A4A2A', kind: 'suits', why: () => 'Brown leather grounds the outfit and stays warm.' },
  { name: 'Cream', hex: '#EFE4CC', kind: 'suits', why: () => 'Cream shoes keep the whole look light.' },
  { name: 'Mustard', hex: '#D4A017', kind: 'suits', why: (top) => `Mustard shoes add one warm accent to the ${top}.` },
  { name: 'Black', hex: '#1E1E20', kind: 'close', why: () => 'Black is heavy next to warm colours. Brown does the same job more softly.', instead: 'Brown' },
];

const OPTIONS = { top: TOPS, bottom: BOTTOMS, shoes: SHOES };
const SLOT_WORD = { top: 'top', bottom: 'bottoms', shoes: 'shoes' };
const KIND_WORDS = { suits: 'Suits you', close: 'Close to your range', not: 'Not your strongest colour' };
const BADGE_WORDS = { suits: 'Suits Priya', close: 'Close to her range', not: 'Not her strongest' };

const views = {};
const outfit = { top: 'Dusty teal', bottom: 'Cream', shoes: null };

function setupTry() {
  const section = document.querySelector('.try');
  if (!section) return;
  const swatches = section.querySelector('[data-swatches]');
  const tabs = [...section.querySelectorAll('[data-slot]')];
  const verdict = section.querySelector('.verdict');
  const kindEl = section.querySelector('[data-verdict-kind]');
  const nameEl = section.querySelector('[data-verdict-name]');
  const whyEl = section.querySelector('[data-verdict-why]');
  const tryBtn = section.querySelector('[data-verdict-try]');
  const outfitEl = section.querySelector('[data-outfit]');
  const canvas = section.querySelector('canvas');
  const badge = section.querySelector('[data-badge]');
  const badgeText = section.querySelector('[data-badge-text]');
  let slot = 'top';

  const find = (s, name) => OPTIONS[s].find((o) => o.name === name);

  function describe() {
    const parts = [`${outfit.top} top`, `${outfit.bottom} bottoms`];
    if (outfit.shoes) parts.push(`${outfit.shoes} shoes`);
    outfitEl.textContent = `Your outfit: ${parts.join(' · ')}`;
    canvas.setAttribute('aria-label', `Priya wearing a ${outfit.top.toLowerCase()} kurta, ${outfit.bottom.toLowerCase()} trousers${outfit.shoes ? ` and ${outfit.shoes.toLowerCase()} shoes` : ''}`);
  }

  function showVerdict() {
    const name = outfit[slot];
    if (!name) {
      verdict.dataset.kind = '';
      badge.dataset.kind = 'hint';
      badgeText.textContent = 'Pick shoes';
      kindEl.textContent = '';
      nameEl.textContent = 'Pick shoes';
      whyEl.textContent = `Shoes that go with the ${outfit.top.toLowerCase()} top and ${outfit.bottom.toLowerCase()} bottoms.`;
      tryBtn.hidden = true;
      return;
    }
    const o = find(slot, name);
    verdict.dataset.kind = o.kind;
    badge.dataset.kind = o.kind;
    badgeText.textContent = BADGE_WORDS[o.kind];
    kindEl.textContent = KIND_WORDS[o.kind];
    nameEl.textContent = o.name;
    whyEl.textContent = typeof o.why === 'function' ? o.why(outfit.top.toLowerCase()) : o.why;
    if (o.instead) {
      tryBtn.hidden = false;
      tryBtn.textContent = `Try ${o.instead.toLowerCase()} instead`;
      tryBtn.onclick = () => choose(o.instead);
    } else {
      tryBtn.hidden = true;
    }
  }

  function renderSwatches() {
    swatches.innerHTML = '';
    let lightShown = false;
    const label = (text) => {
      const group = document.createElement('p');
      group.className = 'swatches__group';
      group.textContent = text;
      swatches.append(group);
    };
    if (slot === 'top') label('Suit Priya');
    for (const o of OPTIONS[slot]) {
      if (o.light && !lightShown && slot === 'top') {
        label('Not her strongest');
        lightShown = true;
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `swatch${o.light ? ' swatch--light' : ''}`;
      b.dataset.kind = o.kind;
      b.setAttribute('aria-pressed', String(outfit[slot] === o.name));
      b.setAttribute('aria-label', `${o.name}, ${KIND_WORDS[o.kind].toLowerCase()}`);
      b.innerHTML = `<i style="background:${o.hex}"></i><span>${o.name}</span>`;
      b.addEventListener('click', () => choose(o.name));
      swatches.append(b);
    }
  }

  const aura = section.querySelector('.try__aura');
  const replay = (el, cls) => {
    el.classList.remove(cls);
    void el.offsetWidth; // restart the animation
    el.classList.add(cls);
  };

  function choose(name) {
    outfit[slot] = name;
    const o = find(slot, name);
    views.try?.set(slot, o.hex);
    swatches.classList.remove('is-hint');
    if (!still) {
      replay(verdict, 'is-new');
      replay(badge, 'is-new');
      if (o.kind === 'suits') replay(aura, 'is-pulse');
    }
    renderSwatches();
    showVerdict();
    describe();
  }

  function selectSlot(next) {
    slot = next;
    tabs.forEach((t) => t.setAttribute('aria-selected', String(t.dataset.slot === slot)));
    renderSwatches();
    showVerdict();
  }

  tabs.forEach((t) => {
    t.addEventListener('click', () => selectSlot(t.dataset.slot));
    t.addEventListener('keydown', (e) => {
      if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
      const i = tabs.indexOf(t) + (e.key === 'ArrowRight' ? 1 : -1);
      const next = tabs[(i + tabs.length) % tabs.length];
      next.focus();
      selectSlot(next.dataset.slot);
    });
  });

  views.try = new FigureView(canvas, { top: find('top', outfit.top).hex, bottom: find('bottom', outfit.bottom).hex });
  if (!still) swatches.classList.add('is-hint');
  renderSwatches();
  showVerdict();
  describe();
}

/* ── Hero: the splash shot plays once per visit; afterwards (and with reduced motion) it is simply there ── */

function setupHero() {
  const mark = document.querySelector('.hero__mark');
  if (!mark) return;
  const seen = sessionStorage.getItem('aura-splash') === '1';
  if (still || seen) {
    root.classList.add('is-calm');
    return;
  }
  sessionStorage.setItem('aura-splash', '1');
  root.classList.add('is-anim');
  // The mark starts at the centre of the screen and rises into its place (animation map, step 4).
  const r = mark.getBoundingClientRect();
  mark.style.setProperty('--rise', `${Math.round(window.innerHeight / 2 - (r.top + r.height / 2))}px`);
}

/** The living aura (board 02): runs only while the hero is on screen, never with reduced motion. */
function setupLivingAura() {
  const hero = document.querySelector('.hero');
  const mark = document.querySelector('.hero__mark');
  if (!hero || !mark || still) return;
  // The light runs along the middle of the A's ribbon: up the left stroke, over the apex, down the right
  // (fractions of the mark, measured from the artwork).
  const trace = () => {
    const w = mark.clientWidth;
    const P = (x, y) => `${(x * w).toFixed(1)} ${(y * w).toFixed(1)}`;
    mark.style.setProperty('--current-path', `path('M ${P(0.14, 0.84)} L ${P(0.4, 0.2)} Q ${P(0.5, 0.02)} ${P(0.6, 0.2)} L ${P(0.86, 0.84)}')`);
  };
  trace();
  new ResizeObserver(trace).observe(mark);
  const start = () => root.classList.add('is-live');
  if (root.classList.contains('is-anim')) setTimeout(start, 2300);
  else start();
  new IntersectionObserver(([e]) => root.classList.toggle('is-away', !e.isIntersecting)).observe(hero);
}

/** Section headlines write in once, as their section comes into view. The section is observed, not the headline:
 *  a fully clipped headline has no visible area, so the browser never reports it as on screen. */
function setupHeadlines() {
  if (still || !('IntersectionObserver' in window)) return;
  const heads = [...document.querySelectorAll('section:not(.hero) .headline')];
  const io = new IntersectionObserver(
    (entries) =>
      entries.forEach((e) => {
        if (!e.isIntersecting) return;
        e.target.querySelectorAll('.headline').forEach((h) => h.classList.add('is-in'));
        io.unobserve(e.target);
      }),
    { rootMargin: '0px 0px -25% 0px' },
  );
  new Set(heads.map((h) => h.closest('section'))).forEach((sec) => io.observe(sec));
  root.classList.add('motion');
}

/* ── 3 · Story: pinned phone follows the scroll on wide screens ──────── */

function setupStory() {
  const story = document.querySelector('.story');
  if (!story) return;
  const steps = [...story.querySelectorAll('.story__steps [data-step]')];
  const screens = [...story.querySelectorAll('img[data-screen]')];
  const rail = story.querySelector('[data-rail]')?.parentElement;
  const phone = story.querySelector('[data-phone]');
  const ring = story.querySelector('[data-scan-ring] ellipse');
  const wide = window.matchMedia('(min-width: 861px)');
  let current = -1;
  let queued = false;

  function update() {
    queued = false;
    if (!wide.matches) return;
    const rect = story.getBoundingClientRect();
    const total = story.offsetHeight - window.innerHeight;
    const p = Math.min(1, Math.max(0, -rect.top / total));
    const step = Math.min(steps.length - 1, Math.floor(p * steps.length));
    rail?.style.setProperty('--progress', p.toFixed(4));
    if (step !== current) {
      current = step;
      steps.forEach((s, i) => s.classList.toggle('is-active', i === step));
      screens.forEach((s) => s.classList.toggle('is-active', Number(s.dataset.screen) === step));
      phone.dataset.step = String(step);
    }
    // Within the first step, the ring around the face fills as you scroll, the way it fills as frames are taken.
    const local = p * steps.length - step;
    if (ring) ring.style.setProperty('--fill', step === 0 ? String(Math.max(0, 1 - local * 1.25).toFixed(3)) : '0');
  }

  const onScroll = () => {
    if (!queued) {
      queued = true;
      requestAnimationFrame(update);
    }
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  update();

  // A step's title takes you to its part of the scroll, so the scene works from the keyboard too.
  steps.forEach((s, i) => {
    const h = s.querySelector('h3');
    h.tabIndex = 0;
    h.setAttribute('role', 'button');
    const go = () => {
      if (!wide.matches) return;
      const total = story.offsetHeight - window.innerHeight;
      window.scrollTo({ top: story.offsetTop + total * ((i + 0.5) / steps.length), behavior: still ? 'auto' : 'smooth' });
    };
    h.addEventListener('click', go);
    h.addEventListener('keydown', (e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), go()));
  });
}

/* ── Small things ─────────────────────────────────────────────────────── */

function setupNav() {
  const nav = document.querySelector('[data-nav]');
  const onScroll = () => nav.classList.toggle('is-scrolled', window.scrollY > 24);
  window.addEventListener('scroll', onScroll, { passive: true });
  onScroll();
}

function setupPrivacy() {
  const el = document.querySelector('.privacy');
  if (!el) return;
  const io = new IntersectionObserver(
    (entries) => entries.forEach((e) => e.isIntersecting && (el.classList.add('is-seen'), io.disconnect())),
    { threshold: 0.35 },
  );
  io.observe(el);
}

/* ── 4 · Waitlist ─────────────────────────────────────────────────────── */

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function submitWaitlist(entry) {
  const endpoint = document.querySelector('meta[name="aura-waitlist-endpoint"]')?.content;
  if (endpoint) {
    const res = await fetch(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry) });
    if (res.status === 409) return 'already';
    if (!res.ok) throw new Error(`waitlist ${res.status}`);
    return 'joined';
  }
  // No endpoint yet: hand the request to the visitor's own email app, so it really reaches us.
  const to = document.querySelector('meta[name="aura-contact"]')?.content;
  const body = [
    'Please add me to Aura early access.',
    '',
    `Email: ${entry.email}`,
    `Phone: ${entry.platform === 'ios' ? 'iPhone' : 'Android'}`,
    `I mostly shop for: ${entry.shopFor}`,
    entry.city ? `City: ${entry.city}` : '',
  ].filter((l, i) => l || i === 1).join('\n');
  window.location.href = `mailto:${to}?subject=${encodeURIComponent('Aura early access')}&body=${encodeURIComponent(body)}`;
  return 'mail';
}

function setupWaitlist() {
  const form = document.querySelector('[data-waitlist]');
  if (!form) return;
  const button = form.querySelector('button[type="submit"]');
  const done = form.querySelector('[data-done]');
  const doneText = form.querySelector('[data-done-text]');
  const err = (name, text) => {
    form.querySelector(`[data-error="${name}"]`).textContent = text;
    const input = form.elements[name];
    if (input) input.setAttribute('aria-invalid', text ? 'true' : 'false');
  };

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = new FormData(form);
    const email = String(data.get('email') || '').trim().toLowerCase();
    let ok = true;
    if (!EMAIL.test(email)) {
      err('email', email ? 'That email doesn’t look complete. Check it and try again.' : 'Add your email so we can send your invite.');
      ok = false;
    } else err('email', '');
    if (!data.get('consent')) {
      err('consent', 'Tick the box so we can email you your invite.');
      ok = false;
    } else err('consent', '');
    if (!ok) {
      form.querySelector('[aria-invalid="true"]')?.focus();
      return;
    }

    button.disabled = true;
    button.textContent = 'Joining…';
    try {
      const status = await submitWaitlist({
        email,
        platform: data.get('platform'),
        shopFor: data.get('shopFor'),
        city: String(data.get('city') || '').trim(),
        consent: true,
        joinedAt: new Date().toISOString(),
      });
      if (status === 'mail') {
        form.querySelector('[data-done-title]').textContent = 'One last tap.';
        doneText.textContent = 'Your email app has opened with your request. Press Send and you’re on the list.';
      } else {
        doneText.textContent =
          status === 'already'
            ? 'That email is already on the list. We’ll write once, when your invite is ready.'
            : 'We’ll email you once, when your invite is ready.';
      }
      form.classList.add('is-done');
      done.hidden = false;
      done.focus();
    } catch {
      err('consent', 'We couldn’t add you just now. Check your connection and try again.');
    } finally {
      button.disabled = false;
      button.textContent = 'Join early access';
    }
  });
}

/* ── Start ────────────────────────────────────────────────────────────── */

setupNav();
setupHero();
setupLivingAura();
setupHeadlines();
setupTry();
setupStory();
setupPrivacy();
setupWaitlist();

// The shot starts once the fonts and the mark are in (or after 1.2 s, whichever is first), so nothing animates in a
// fallback font or before the artwork exists.
const markImages = [...document.querySelectorAll('.hero__mark img')].map((img) => (img.complete ? null : new Promise((r) => (img.onload = img.onerror = r))));
Promise.race([Promise.all([document.fonts.ready, ...markImages]), new Promise((r) => setTimeout(r, 1200))]).then(() =>
  requestAnimationFrame(() => root.classList.add('is-ready')),
);
