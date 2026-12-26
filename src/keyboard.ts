/** The system keyboard, drawn for the prototype so that it looks the same everywhere. A real keyboard of a computer types too. */
import { clamp, Spring } from './motion';
import { el } from './screen';

export const KEYS_TOP = 540;                        // pt: upper edge of the keyboard on a 402 x 874 screen
const SIDE = 6, GAP = 6, ROW = 54, TALL = 43, FIRST = KEYS_TOP + 10;
type Page = 'abc' | '123' | '#+=';
const PAGES: Record<Page, string[][]> = {
  abc: [[...'qwertyuiop'], [...'asdfghjkl'], ['shift', ...'zxcvbnm', 'del'], ['123', 'emoji', 'space', 'enter']],
  123: [[...'1234567890'], [...'-/:;()$&@"'], ['#+=', ...".,?!'", 'del'], ['abc', 'emoji', 'space', 'enter']],
  '#+=': [[...'[]{}#%^*+='], [...'_\\|~<>€£¥•'], ['123', ...".,?!'", 'del'], ['abc', 'emoji', 'space', 'enter']],
};
const stroke = (d: string, w = 24, extra = '') => `<svg width="${w}" height="24" viewBox="0 0 ${w} 24" fill="none" stroke="currentColor" stroke-width="1.700" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/>${extra}</svg>`;
const ICON: Record<string, string> = {
  shift: stroke('M12 4.500l7.500 8h-4v6.500h-7v-6.500h-4z'), del: stroke('M9 5.500h11.500a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9L3 12zM12.500 9.500l5 5M17.500 9.500l-5 5', 26),
  enter: stroke('M19.500 6v5a2.500 2.500 0 0 1-2.500 2.500H5M8.500 9.500l-4 4 4 4'), emoji: stroke('M12 3.500a8.500 8.500 0 1 1 0 17a8.500 8.500 0 0 1 0-17zM8.300 14c.7 1.600 2 2.500 3.700 2.500s3-.9 3.700-2.500M9 9.400v.8M15 9.400v.8'),
  globe: stroke('M12 3.500a8.500 8.500 0 1 1 0 17a8.500 8.500 0 0 1 0-17zM3.500 12h17M12 3.500c5 5 5 12 0 17c-5-5-5-12 0-17z'), mic: stroke('M12 3.500a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0v-5a3 3 0 0 1 3-3zM6 11.500a6 6 0 0 0 12 0M12 17.500v3'),
};
type Key = { name: string; node: HTMLElement; x: number; y: number; w: number; down: Spring; plain: boolean };

export class Keyboard {
  readonly root: HTMLElement;
  /** 1 - the keyboard is on the screen. */
  readonly open = new Spring(1, { stiffness: 230, damping: 29 });
  private pages = {} as Record<Page, { node: HTMLElement; keys: Key[] }>;
  private page: Page = 'abc';
  private pop: HTMLElement;
  private popped?: Key;
  shift = true;

  constructor(parent: Element, private type: (key: string) => void) {
    this.root = el('keyboard', parent);
    el('kback', this.root).style.transform = `translateY(${KEYS_TOP}px)`;
    for (const page of Object.keys(PAGES) as Page[]) {
      const node = el('kpage', this.root), keys: Key[] = [];
      PAGES[page].forEach((row, r) => {
        const letters = row.filter((k) => k.length === 1).length, unit = (402 - SIDE * 2 - GAP * 9) / 10, y = FIRST + r * ROW;
        const small = r === 2 ? (page === 'abc' ? unit * 1.32 : unit * 1.32) : 0, wide = page !== 'abc' && r === 2 ? (402 - SIDE * 2 - small * 2 - GAP * 2 - 24 - GAP * 4) / 5 : unit;
        let x = r === 1 && page === 'abc' ? SIDE + (unit + GAP) / 2 : SIDE;
        row.forEach((name, i) => {
          const w = r === 3 ? { 123: 48, abc: 48, emoji: 44, space: 0, enter: 92 }[name as 'space'] || 402 - SIDE * 2 - 48 - 44 - 92 - GAP * 3 : name.length === 1 ? wide : small;
          if (r === 2 && i === row.length - 1) x = 402 - SIDE - small;
          if (r === 2 && i === 1) x = page === 'abc' ? SIDE + (unit + GAP) * 1.5 : SIDE + small + GAP + 12;
          const key = el(`key${name.length > 1 ? ' word' : ''}`, node, ICON[name] ?? (name === 'space' ? '' : name));
          key.style.cssText = `width:${w.toFixed(2)}px;height:${TALL}px;transform:translate(${x.toFixed(2)}px,${y}px)`;
          keys.push({ name, node: key, x, y, w, down: new Spring(0, { stiffness: 900, damping: 60 }), plain: name.length === 1 });
          x += w + GAP;
        });
        void letters;
      });
      this.pages[page] = { node, keys };
    }
    for (const [name, x] of [['globe', 24], ['mic', 354]] as const) { const n = el('kicon', this.root, ICON[name]); n.style.transform = `translate(${x}px,${FIRST + 4 * ROW + 12}px)`; }
    this.pop = el('kpop', this.root);
    this.draw();
  }

  key(name: string) { return this.pages[this.page].keys.find((k) => k.name === name || k.name === name.toLowerCase()); }
  under(x: number, y: number) {
    if (y < KEYS_TOP || this.open.target < 1) return undefined;
    return this.pages[this.page].keys.reduce<Key | undefined>((best, k) => { const d = Math.max(k.x - x, 0, x - k.x - k.w) + Math.max(k.y - y, 0, y - k.y - TALL); const b = best ? Math.max(best.x - x, 0, x - best.x - best.w) + Math.max(best.y - y, 0, y - best.y - TALL) : 14; return d < b ? k : best; }, undefined);
  }
  press(k: Key) { k.down.set(1); this.popped = k.plain ? k : undefined; navigator.vibrate?.(4); }
  release(k: Key) {
    k.down.to(0); this.popped = undefined;
    if (k.name === 'shift') this.shift = !this.shift;
    else if (k.name in PAGES) this.page = k.name as Page;
    else if (k.name === 'space') { this.type(' '); this.page = 'abc'; } else if (k.name !== 'emoji') { this.type(k.plain && this.shift && this.page === 'abc' ? k.name.toUpperCase() : k.name); if (k.plain && this.page === 'abc') this.shift = false; }
  }
  get resting() { return this.open.resting && !this.popped && Object.values(this.pages).every((p) => p.keys.every((k) => k.down.resting)); }
  step(dt: number) { this.open.step(dt); for (const p of Object.values(this.pages)) for (const k of p.keys) if (!k.down.resting) k.down.step(dt); }
  draw() {
    this.root.style.transform = `translateY(${((1 - this.open.value) * (874 - KEYS_TOP + 10)).toFixed(2)}px)`;
    for (const [name, p] of Object.entries(this.pages)) {
      p.node.style.visibility = name === this.page ? '' : 'hidden';
      if (name !== this.page) continue;
      for (const k of p.keys) {
        k.node.style.background = `rgba(255,255,255,${(0.17 + 0.2 * clamp(k.down.value)).toFixed(3)})`;
        if (name === 'abc' && k.plain) { const t = this.shift ? k.name.toUpperCase() : k.name; if (k.node.textContent !== t) k.node.textContent = t; }
        if (k.name === 'shift') k.node.classList.toggle('on', this.shift);
      }
    }
    const k = this.popped;
    this.pop.style.visibility = k ? '' : 'hidden';
    if (k) { this.pop.textContent = this.page === 'abc' && this.shift ? k.name.toUpperCase() : k.name; const w = k.w + 20, x = clamp(k.x - 10, 3, 399 - w); this.pop.style.width = `${w}px`; this.pop.style.transform = `translate(${x}px,${k.y - 56}px)`; }
  }
}
