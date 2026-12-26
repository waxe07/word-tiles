/**
 * The input field whose words can be taken by hand. Hold the text: every word becomes a tile. Drag a tile to another place, flick it away, tap it and
 * type another word. Sent or tapped aside, the tiles are a line of text again.
 */
import type { Item } from './feed';
import { bubblePath } from './feed';
import { clamp, lerp, part, smooth, Spring } from './motion';
import { el, type Parts } from './screen';

const BOTTOM = 846, LINE = 22.4, SPACE = 4.6;
const TEXT = { x: 72, w: 258, pad: 13, room: 206 }, OPEN = { x: 26, w: 304, pad: 9 };
const TALL = 34, GAP = 6, SIDE = 10;                    // a tile: height, distance, space beside the word
type Word = { text: string; node: HTMLElement; back: HTMLElement; label: HTMLElement; w: number; o: Spring; x: Spring; y: Spring; lift: Spring; wait: number; born: Spring; late: number; tx: number; ty: number };
type Thrown = { word: Word; x: number; y: number; vx: number; vy: number; age: number };
type Spot = { x: number; y: number };
type Ship = { p: Spring; item: Item; node: HTMLElement; from: { x: number; y: number; w: number; h: number }; words: { word: Word; from: Spot; dx: number; dy: number }[] };

const flow = (widths: number[], gap: number, room: number, pitch: number) => { let x = 0, row = 0; const spots = widths.map((w) => { if (x > 0 && x + w > room) { x = 0; row++; } const s = { x, y: row * pitch }; x += w + gap; return s; }); return { spots, rows: row + 1 }; };
const alone = /^(I|I'm|I'll|I've|I'd)$/;

export class Draft {
  words: Word[] = [];
  private tail = '';                                    // a space after the last word that is not a word yet
  private thrown: Thrown[] = [];
  private layer: HTMLElement;
  private caret: HTMLElement;
  readonly send: HTMLElement;
  private ship?: Ship;
  /** 1 - the words are tiles. */
  readonly open = new Spring(0, { stiffness: 260, damping: 26 });
  private height = new Spring(40, { stiffness: 300, damping: 30 });
  private full = new Spring(0, { stiffness: 420, damping: 32 });
  private push = new Spring(0, { stiffness: 700, damping: 40 });
  private age = 0;
  held?: Word;
  private hand: Spot = { x: 0, y: 0 };
  private grip: Spot = { x: 0, y: 0 };
  /** The held tile is out of the panel: let go, and it is gone. */
  private out = false;
  edited?: Word;
  private fresh = false;

  constructor(field: HTMLElement, private parts: Parts, private phone: HTMLElement) {
    this.layer = el('words', field);
    this.caret = el('caret', field);
    this.send = el('sender', field, '<i><svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="#fff" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"><path d="M10 16.500v-13M4.500 8.700L10 3.300l5.500 5.400"/></svg></i>');
    this.height.unit = 40;
  }
  get text() { return this.words.map((_, i) => this.shown(i)).join(' '); }
  /** How much higher than one line the field is. */
  get growth() { return this.height.value - 40; }
  get tiled() { return this.open.target === 1; }
  get resting() { return !this.ship && !this.thrown.length && !this.held && [this.open, this.height, this.full, this.push].every((s) => s.resting) && this.words.every((w) => w.wait <= 0 && w.late <= 0 && w.o.resting && w.x.resting && w.y.resting && w.lift.resting && w.born.resting); }

  /** The first word of the message is the one with a capital letter, wherever it came from. */
  private shown(i: number) {
    const t = this.words[i].text;
    if (i === 0) return t[0] ? t[0].toUpperCase() + t.slice(1) : t;
    return t;
  }
  private word(text: string): Word {
    const node = el('tile', this.layer, '<i></i><span></span>'), s = (v: number, stiffness: number, damping: number, unit = 1) => { const q = new Spring(v, { stiffness, damping }); q.unit = unit; return q; };
    return { text, node, back: node.firstElementChild as HTMLElement, label: node.lastElementChild as HTMLElement, w: 0, o: s(0, 250, 23), x: s(0, 330, 28, 30), y: s(0, 330, 28, 30), lift: s(0, 420, 27), wait: 0, born: s(1, 300, 30), late: 0, tx: 0, ty: 0 };
  }
  set(text: string, slowly = false) {
    for (const w of this.words) w.node.remove();
    this.words = text.split(/\s+/).filter(Boolean).map((t, i) => { const w = this.word(i === 0 && !alone.test(t) ? t[0].toLowerCase() + t.slice(1) : t); if (slowly) w.born.set(0); return w; });
    this.tail = ''; this.open.set(0); this.age = 0; this.lay(true);
    if (slowly) for (const w of this.words) w.late = 0.08 + w.ty * 0.004;      // a line appears when the field has room for it
    if (!slowly) { this.height.set(this.height.target); this.full.set(this.full.target); }
  }

  type(key: string) {
    this.age = 0;
    if (this.edited) {
      const w = this.edited;
      if (key === ' ' || key === 'enter') { this.edited = undefined; if (!w.text) this.drop(w); this.lay(); return; }
      w.text = key === 'del' ? (this.fresh ? '' : [...w.text].slice(0, -1).join('')) : this.fresh ? key : w.text + key;
      this.fresh = false; this.lay(); return;
    }
    if (this.tiled) this.fold();
    const last = this.words[this.words.length - 1];
    if (key === 'del') { if (this.tail) this.tail = ''; else if (last) { last.text = [...last.text].slice(0, -1).join(''); if (!last.text) { this.drop(last); this.tail = this.words.length ? ' ' : ''; } } }
    else if (key === ' ') this.tail = this.words.length ? ' ' : '';
    else if (key !== 'enter') { if (last && !this.tail) last.text += key; else { const w = this.word(this.words.length ? key : key.toLowerCase()); this.words.push(w); this.lay(); w.x.set(w.x.target); w.y.set(w.y.target); } this.tail = ''; }
    this.lay();
  }
  private drop(w: Word) { this.words = this.words.filter((q) => q !== w); w.node.remove(); }

  // ---------- places ----------
  private lines() { const f = flow(this.words.map((w) => w.w), SPACE, TEXT.room, LINE); return { ...f, h: f.rows * LINE + 17.6 }; }
  private rows(order = this.words) { const f = flow(order.map((w) => w.w + SIDE * 2), GAP, OPEN.w - OPEN.pad * 2, TALL + GAP); return { ...f, h: f.rows * (TALL + GAP) - GAP + OPEN.pad * 2 }; }
  /** Counts where every word has to be, in lines and in tiles. */
  private lay(now = false) {
    this.words.forEach((w, i) => { const t = this.shown(i); if (w.label.textContent !== t) w.label.textContent = t; w.w = w.label.offsetWidth; });
    const order = this.held && this.out ? this.words.filter((w) => w !== this.held) : this.words, a = this.lines(), b = this.rows(order), tiled = this.tiled;
    this.height.to(tiled ? b.h : this.words.length ? a.h : 40); this.full.to(this.words.length ? 1 : 0);
    this.words.forEach((w, i) => { w.tx = TEXT.x + TEXT.pad + a.spots[i].x; w.ty = 8.8 + a.spots[i].y; });
    order.forEach((w, i) => { const x = OPEN.x + OPEN.pad + SIDE + b.spots[i].x, y = OPEN.pad + (TALL - LINE) / 2 + b.spots[i].y; if (now || !tiled) { w.x.set(x); w.y.set(y); } else { w.x.to(x); w.y.to(y); } });
  }
  private top() { return BOTTOM - this.height.value; }

  // ---------- tiles ----------
  /** x, y - where the finger holds the text: the words near it come first. */
  spread(x: number, y: number) {
    if (this.tiled || this.words.length < 2 || this.ship) return;
    this.tail = ''; this.open.to(1); this.lay();
    for (const w of this.words) { w.x.set(w.x.target); w.y.set(w.y.target); w.o.to(0); w.wait = 0.001 + Math.hypot(w.tx + w.w / 2 - x, this.top() + w.ty + 11 - y) * 0.00065; }
  }
  fold() { if (!this.tiled) return; this.edited = undefined; this.open.to(0); this.lay(); for (const w of this.words) { w.wait = 0; w.o.to(0); } this.age = 0; }
  inside(x: number, y: number) { return x > (this.tiled ? OPEN.x : TEXT.x) && x < 332 && y > this.top() - 4 && y < BOTTOM + 4; }
  at(x: number, y: number) { if (!this.tiled) return undefined; const t = this.top(); return this.words.find((w) => x > w.x.value - SIDE - GAP / 2 && x < w.x.value + w.w + SIDE + GAP / 2 && y > t + w.y.value - 9 && y < t + w.y.value + LINE + 9); }
  onSend(x: number, y: number) { return this.words.length > 0 && x > 330 && x < 384 && y > 800 && y < 852; }
  press(on: boolean) { this.push.to(on ? 1 : 0); }

  grab(w: Word, x: number, y: number) { this.edited = undefined; this.held = w; this.out = false; this.grip = { x: x - w.x.value, y: y - this.top() - w.y.value }; this.hand = { x, y }; w.lift.to(1); w.node.style.zIndex = '3'; }
  /** speed - of the finger, pt per second: a tile on its way out does not stir the others. */
  carry(x: number, y: number, speed: number) {
    const w = this.held!, top = this.top(), rest = this.words.filter((q) => q !== w);
    this.hand = { x, y };
    const out = y < top - 26 || y > BOTTOM + 30, was = this.out;
    this.out = out;
    if (out) { if (!was) this.lay(); return; }
    if (speed > 700 && !was) return;
    // The place where the tile is the closest to the finger. The current place is a little better than the others: nothing twitches at the border.
    const cx = x - this.grip.x + w.w / 2, cy = y - this.grip.y + LINE / 2 - top; let best = this.words.indexOf(w), near = Infinity;
    for (let k = 0; k <= rest.length; k++) {
      const order = [...rest.slice(0, k), w, ...rest.slice(k)], s = this.rows(order).spots[k], d = Math.hypot(OPEN.x + OPEN.pad + SIDE + s.x + w.w / 2 - cx, 1.6 * (OPEN.pad + TALL / 2 + s.y - cy)) - (this.words[k] === w ? 9 : 0);
      if (d < near) { near = d; best = k; }
    }
    if (was || this.words[best] !== w) { this.words = [...rest.slice(0, best), w, ...rest.slice(best)]; this.lay(); if (!was) navigator.vibrate?.(4); }
  }
  /** Returns true if the word is thrown away. */
  release(vx: number, vy: number) {
    const w = this.held!, top = this.top(), away = this.out || vy < -700 || (vy > 1100);
    this.held = undefined;
    const x = this.hand.x - this.grip.x, y = this.hand.y - this.grip.y;
    w.lift.to(0); w.node.style.zIndex = '';
    if (away) { this.words = this.words.filter((q) => q !== w); w.node.style.zIndex = '4'; this.thrown.push({ word: w, x, y, vx: clamp(vx, -900, 900), vy: clamp(vy, -1500, 1500), age: 0 }); if (this.words.length < 2) this.fold(); }
    this.lay();
    if (!away) { w.x.value = x; w.y.value = y - top; w.x.velocity = vx; w.y.velocity = vy; }
    this.out = false;
    return away;
  }
  tap(w: Word) { this.edited = this.edited === w ? undefined : w; this.fresh = true; this.age = 0; if (this.edited !== w && !w.text) { this.drop(w); this.lay(); } }

  // ---------- the field turns into a bubble ----------
  launch(item: Item, up: number) {
    const b = this.open.value, k = this.phone.getBoundingClientRect().width / 402, o = item.node.getBoundingClientRect(), text = item.text!.firstElementChild!.firstChild as Text, range = document.createRange();
    let at = 0; const top = this.top();
    const words = this.words.map((word) => {
      const len = word.label.textContent!.length; range.setStart(text, at); range.setEnd(text, at + len); at += len + 1;
      const r = range.getBoundingClientRect(), from = this.place(word, top);
      return { word, from: { x: from.x, y: from.y - up }, dx: (r.left - o.left) / k, dy: (r.top - o.top) / k - (LINE - r.height / k) / 2 };
    });
    const ship: Ship = { p: new Spring(0, { stiffness: 190, damping: 25 }), item, node: el('ship', this.phone, '<div></div>'), words, from: { x: lerp(TEXT.x, OPEN.x, b), y: top - up, w: lerp(TEXT.w, OPEN.w, b), h: this.height.value } };
    const layer = el('words', this.phone); for (const w of words) { layer.append(w.word.node); w.word.lift.set(0); }
    this.ship = ship; ship.p.to(1); item.born.set(1); item.node.style.visibility = 'hidden';
    this.words = []; this.tail = ''; this.edited = undefined; this.open.to(0); this.lay(); this.height.value = 40; this.height.set(40); this.open.set(0); this.age = 0;
    ship.node.after(layer);
  }
  private place(w: Word, top: number) { const o = w.o.value; return { x: lerp(w.tx, w.x.value, o), y: top + lerp(w.ty, w.y.value, o) }; }

  step(dt: number) {
    this.age += dt;
    for (const s of [this.open, this.height, this.full, this.push]) s.step(dt);
    for (const w of [...this.words, ...this.thrown.map((t) => t.word), ...(this.ship?.words.map((q) => q.word) ?? [])]) {
      if (w.wait > 0) { w.wait -= dt; if (w.wait <= 0) w.o.to(this.tiled ? 1 : 0); }
      if (w.late > 0) { w.late -= dt; if (w.late <= 0) w.born.to(1); }
      w.o.step(dt); w.lift.step(dt); w.born.step(dt);
      if (w !== this.held) { w.x.step(dt); w.y.step(dt); }
    }
    for (const t of this.thrown) { t.age += dt; t.vy += 1500 * dt; t.x += t.vx * dt; t.y += t.vy * dt; }
    for (const t of this.thrown) if (t.age > 0.4) t.word.node.remove();
    this.thrown = this.thrown.filter((t) => t.age <= 0.4);
    const s = this.ship;
    if (s) { s.p.step(dt); if (s.p.resting) { s.item.node.style.visibility = ''; s.words[0]?.word.node.parentElement!.remove(); s.node.remove(); this.ship = undefined; } }
  }

  draw(screenY: (y: number) => number) {
    const b = this.open.value, top = this.top(), h = this.height.value, f = clamp(this.full.value, 0, 1.08), c = clamp(b);
    this.parts.box.setShape({ x: lerp(TEXT.x, OPEN.x, b), y: top, w: lerp(TEXT.w, OPEN.w, b), h, r: lerp(20, 20, c) });
    this.parts.attach.style.transform = `scale(${(1 - 0.5 * c).toFixed(3)})`; this.parts.attach.style.opacity = String(clamp(1 - c * 1.8));
    this.parts.sticker.style.opacity = String(0.62 * clamp(1 - c * 2)); this.parts.mic.style.opacity = String(clamp(1 - f * 1.6));
    this.send.style.transform = `translate(336px,806px) scale(${(lerp(0.4, 1, f) * (1 - 0.1 * this.push.value)).toFixed(4)})`; this.send.style.opacity = String(clamp(f * 1.6)); this.send.style.visibility = f < 0.01 ? 'hidden' : '';
    for (const w of this.words) {
      const held = w === this.held, l = w.lift.value, p = held ? { x: this.hand.x - this.grip.x, y: this.hand.y - this.grip.y - 15 * l } : this.place(w, top);
      this.paint(w, p.x, p.y, w.o.value, 1 + 0.07 * l, (held && this.out ? 0.75 : 1) * clamp(w.born.value), w === this.edited ? 1 : clamp(l));
    }
    for (const t of this.thrown) this.paint(t.word, t.x, t.y, 1, 1 - 0.3 * smooth(part(t.age, 0, 0.4)), 1 - smooth(part(t.age, 0.12, 0.36)), clamp(t.word.lift.value), t.vx / 60 * t.age * 2);
    const s = this.ship;
    if (s) {
      const q = s.p.value, k = clamp(q), it = s.item, y1 = screenY(it.y), x = lerp(s.from.x, it.x, q), y = lerp(s.from.y, y1, q), w = lerp(s.from.w, it.w, q), hh = lerp(s.from.h, it.h, q);
      s.node.style.clipPath = `path("${bubblePath(x, y, w, hh, [16, 16, 16, 16], true, true)}")`; (s.node.firstElementChild as HTMLElement).style.opacity = String(1 - smooth(part(k, 0, 0.45)));
      for (const m of s.words) this.paint(m.word, lerp(m.from.x, it.x + m.dx, q), lerp(m.from.y, y1 + m.dy, q), m.word.o.value, 1, 1, 0, 0, 1 - smooth(part(k, 0.02, 0.4)));
    }
    const e = this.edited, last = this.words[this.words.length - 1], lead = this.words.length ? 0.5 : -1.5;
    const cx = e ? e.x.value + (this.fresh ? e.w : e.w) + 1 : last ? last.tx + last.w + (this.tail ? SPACE : 0) + lead : TEXT.x + TEXT.pad + lead, cy = e ? top + e.y.value : last ? top + last.ty : top + 8.8;
    this.caret.style.transform = `translate(${cx.toFixed(1)}px,${cy.toFixed(1)}px)`;
    this.caret.style.opacity = String((e ? 1 : c < 0.02 ? clamp(last?.born.value ?? 1) : 0) * (this.age < 0.5 ? 1 : 1 - smooth(part(this.age % 1.06, 0.5, 0.62)) + smooth(part(this.age % 1.06, 0.94, 1.06))));
  }
  private paint(w: Word, x: number, y: number, o: number, scale: number, alpha: number, violet: number, turn = 0, back = 1) {
    w.node.style.transform = `translate(${x.toFixed(2)}px,${y.toFixed(2)}px)${scale !== 1 || turn ? ` rotate(${turn.toFixed(2)}deg) scale(${scale.toFixed(4)})` : ''}`;
    w.node.style.transformOrigin = `${w.w / 2}px ${LINE / 2}px`; w.node.style.opacity = String(clamp(alpha));
    const q = Math.max(0, o), pad = SIDE * lerp(0.35, 1, q), high = lerp(LINE, TALL, q);
    w.back.style.cssText = `width:${(w.w + pad * 2).toFixed(2)}px;height:${high.toFixed(2)}px;transform:translate(${(-pad).toFixed(2)}px,${((LINE - high) / 2).toFixed(2)}px);opacity:${(clamp(o * 1.4) * back).toFixed(3)};background:rgb(${[84, 84, 90].map((v, i) => Math.round(lerp(v, [139, 77, 255][i], violet))).join(',')})`;
  }
}
