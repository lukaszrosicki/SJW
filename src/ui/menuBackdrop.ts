// The picture behind the menus: a small hill on a Christmas evening (tools/menu-art.mjs makes it from the game's scenery) with
// snow falling over it. It stays while the screens change, so nothing flickers and the snow falls on.

const FLAKES = 130;

interface Flake { x: number; y: number; r: number; v: number; sway: number; at: number }

function fallingSnow(root: HTMLElement, canvas: HTMLCanvasElement): void {
  const g = canvas.getContext('2d');
  if (!g) return;
  const make = (y: number): Flake => {
    const near = Math.random() ** 2;
    return { x: Math.random(), y, r: 0.9 + near * 2.6, v: 0.025 + near * 0.06, sway: 0.004 + Math.random() * 0.012, at: Math.random() * 7 };
  };
  const flakes = Array.from({ length: FLAKES }, () => make(Math.random()));
  const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  let last = 0;
  const draw = (now: number): void => {
    if (!canvas.isConnected) return;
    requestAnimationFrame(draw);
    if (root.hidden || (still && last)) return;
    const dt = Math.min(0.05, last ? (now - last) / 1000 : 0);
    last = now;
    const { clientWidth: w, clientHeight: h } = canvas;
    if (canvas.width !== w || canvas.height !== h) [canvas.width, canvas.height] = [w, h];
    g.clearRect(0, 0, w, h);
    g.fillStyle = '#ffffff';
    const size = Math.max(0.7, h / 900);
    for (const f of flakes) {
      f.y += f.v * dt;
      f.at += dt;
      if (f.y > 1.02) Object.assign(f, make(-0.02));
      g.globalAlpha = 0.35 + f.r * 0.17;
      g.beginPath();
      g.arc((f.x + Math.sin(f.at * 0.9) * f.sway) * w, f.y * h, f.r * size, 0, Math.PI * 2);
      g.fill();
    }
  };
  requestAnimationFrame(draw);
}

/** the pages keep the proportions of a 1280 × 720 window; a narrow one gets a little less room instead of tiny letters */
function scale(root: HTMLElement): void {
  const z = Math.min(window.innerHeight / 720, window.innerWidth / 1120);
  root.style.setProperty('--menu-zoom', String(Math.round(Math.max(0.7, Math.min(2.5, z)) * 100) / 100));
}

/** empties the menu but for its picture (made on the first call); `deep` = a darker veil for pages full of text */
export function menuBackdrop(root: HTMLElement, deep: boolean): void {
  let back = root.querySelector<HTMLElement>(':scope > .menu-back');
  for (const child of [...root.children]) if (child !== back) child.remove();
  if (!back) {
    back = document.createElement('div');
    back.className = 'menu-back';
    const img = document.createElement('img');
    img.src = `${import.meta.env.BASE_URL}menu/evening.webp`;
    img.alt = '';
    const snow = document.createElement('canvas');
    back.append(img, snow);
    root.prepend(back);
    fallingSnow(root, snow);
    scale(root);
    window.addEventListener('resize', () => scale(root));
  }
  back.classList.toggle('deep', deep);
}

/** the small picture of a hill of the pack (hill definition id `pack-<id>`); a hill without one hides it */
export const hillPicture = (id: string, cls = 'hill-pic'): string =>
  `<img class="${cls}" src="${import.meta.env.BASE_URL}menu/hills/${encodeURIComponent(id.replace(/^pack-/, ''))}.webp" alt="" onerror="this.style.visibility='hidden'">`;
