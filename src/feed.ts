/**
 * Chat history: bubbles, photos, albums, dates, groups with names and avatars. Sizes and the bubble outline come from the Telegram iOS
 * sources, commit 4334a02 (ChatMessageBubbleImages, ChatMessageItemCommon, ChatMessageDateAndStatusNode).
 */
import { CHAT, type Message } from './chat';
import { avatar, HEIGHTS, IMAGES } from './images';
import { clamp, Scroller, Spring } from './motion';

export const W = 402, H = 874;
export const FLOOR = 795;                               // the history ends above the input field
const EDGE = 9, RADIUS = 16, MERGED = 8;                 // screen edge to bubble body, corner radii
const GROUP = 52, FACE = 36;                             // in a group the bubbles of others leave room for an avatar
const PITCH = 22.4, PAD = 10.6;                          // line height of the 17 pt text, top and bottom padding together
const GRID = 2;                                         // between the photos of an album

export type Item = { m: Message; x: number; y: number; w: number; h: number; node: HTMLElement; fill: HTMLElement; media?: HTMLElement; shots?: HTMLElement[]; text?: HTMLElement; born: Spring; head: number };
type Face = { node: HTMLElement; from: Item; to: Item; y: Spring };

/** Bubble outline. r - four corners: top left, top right, bottom right, bottom left. The tail sticks out by 4.8 pt. */
export function bubblePath(x: number, y: number, w: number, h: number, r: number[], tail: boolean, mine: boolean) {
  const [a, b, c, d] = r.map((v) => Math.min(v, h / 2)), R = x + w, B = y + h, f = (n: number) => n.toFixed(2);
  const arc = (rad: number, px: number, py: number) => `A${rad} ${rad} 0 0 1 ${f(px)} ${f(py)}`;
  let s = `M${f(x + a)} ${f(y)}H${f(R - b)}${arc(b, R, y + b)}`;
  s += tail && mine ? `V${f(B - 8.5)}A11.5 10.5 0 0 0 ${f(R + 4.8)} ${f(B)}Q${f(R - 3.2)} ${f(B)} ${f(R - 6.5)} ${f(B - 2.76)}A16 16 0 0 1 ${f(R - 16)} ${f(B)}` : `V${f(B - c)}${arc(c, R - c, B)}`;
  s += tail && !mine ? `H${f(x + 16)}A16 16 0 0 1 ${f(x + 6.5)} ${f(B - 2.76)}Q${f(x + 3.2)} ${f(B)} ${f(x - 4.8)} ${f(B)}A11.5 10.5 0 0 0 ${f(x)} ${f(B - 8.5)}` : `H${f(x + d)}${arc(d, x, B - d)}`;
  return `${s}V${f(y + a)}${arc(a, x + a, y)}Z`;
}

const div = (cls: string, parent: Element, html = '') => {
  const n = document.createElement('div');
  n.className = cls; n.innerHTML = html;
  parent.append(n);
  return n;
};
export const CHECKS = '<svg class="checks" width="16" height="10" viewBox="0 0 16 10" fill="none" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"><path d="M1 5.3l2.900 3L9.600 1.400"/><path d="M6.900 7.600l.7.7L13.900 1.400"/></svg>';
const status = (m: Message) => `<span class="time">${m.time}${m.mine ? CHECKS : ''}</span>`;
const merges = (a?: Message, b?: Message) => !!a && !!b && a.mine === b.mine && a.who === b.who && a.day === b.day && b.minute - a.minute < 10;

export class Feed {
  items: Item[] = [];
  days: { y: number; node: HTMLElement }[] = [];
  faces: Face[] = [];
  height = 0;
  /** How much of the lower part of the screen is taken by something else. */
  rise = 0;
  readonly scroll = new Scroller();
  /** A new message pushes the history up smoothly. */
  readonly lift = new Spring(0, { stiffness: 230, damping: 27 });

  constructor(private list: HTMLElement, messages: Message[]) {
    this.lift.unit = 60;
    for (const m of messages) this.build(m);
    this.measure();
    this.scroll.place(this.scroll.max);
  }
  private measure() { this.scroll.max = Math.max(0, this.height + 6 - (FLOOR - 122)); }
  get resting() { return this.scroll.resting && this.lift.resting && this.faces.every((f) => f.y.resting) && this.items.every((it) => it.born.resting); }

  /** Feed coordinates to the screen. */
  screenY(y: number) { return FLOOR - this.height - 6 + y + this.scroll.max - this.scroll.value + this.lift.value - this.rise; }

  /** Messages from this one on are not seen yet: they come softly while the history is moved. */
  veil?: { from: number; at: number };

  /** A new message at the bottom. */
  append(m: Message) {
    const before = this.height, item = this.build(m);
    item.born.set(0); item.born.to(1, { stiffness: 260, damping: 23 });
    this.measure();
    this.scroll.place(this.scroll.max);
    this.lift.value += this.height - before; this.lift.to(0);
    return item;
  }

  private build(m: Message) {
    const last = this.items[this.items.length - 1], up = merges(last?.m, m), group = !!CHAT.people && !m.mine, person = CHAT.people?.[m.who];
    let y = this.height;
    if (!last || last.m.day !== m.day) {
      y += 6;
      this.days.push({ y, node: div('day', this.list, `<span>${m.day}</span>`) });
      y += 34 + 4;
    } else y += up ? 2.3 : 6.7;
    const node = div(`msg ${m.mine ? 'mine' : ''}`, this.list), fill = div('fill', node), item: Item = { m, x: 0, y, w: 0, h: 0, node, fill, born: new Spring(1), head: 0 };
    const max = W - 36 - EDGE - (group ? GROUP - EDGE : 0), wide = 300;
    if (group && !up && person) { div('name', node, person.name).style.color = person.color; item.head = 21; }
    const pictures = m.album ?? (m.photo ? [m.photo] : []);
    if (pictures.length) {
      const tall = HEIGHTS[m.album ? 'album' : m.photo!], top = item.head ? item.head + 5 : 1;
      item.w = wide + 2;
      item.media = div('photo', node);
      item.media.style.cssText = `width:${wide}px;height:${tall}px;top:${top}px;overflow:hidden`;
      if (m.album) item.shots = m.album.map((id) => { const s = div('shot', item.media!); s.style.backgroundImage = `url(${IMAGES[id]})`; return s; });
      else item.media.style.backgroundImage = `url(${IMAGES[m.photo!]})`;
      item.h = top + tall + 1;
      if (m.text) {
        const text = item.text = div('text', node, '<span></span><u class="gap"></u>');
        text.firstElementChild!.textContent = m.text;
        text.style.top = `${top + tall + 6}px`; text.style.width = `${wide - 20}px`;
        item.h = top + tall + PAD + PITCH * Math.round(text.offsetHeight / PITCH) + 1;
        div('stamp', node, status(m));
      } else div('chip', node, status(m));
    } else {
      const text = item.text = div('text', node, `<span></span><u class="gap${m.mine ? ' wide' : ''}"></u>`);
      text.firstElementChild!.textContent = m.text!;
      text.style.maxWidth = `${max - 22}px`;
      if (item.head) text.style.top = `${5.5 + item.head - 2}px`;
      item.w = Math.max(40, Math.ceil(text.offsetWidth * 3) / 3 + 22, item.head ? node.firstElementChild!.nextElementSibling!.clientWidth + 24 : 0);
      item.h = PAD + PITCH * Math.round(text.offsetHeight / PITCH) + (item.head ? item.head - 2 : 0);
      div('stamp', node, status(m));
    }
    item.x = m.mine ? W - EDGE - item.w : group ? GROUP : EDGE;
    node.style.width = `${item.w}px`; node.style.height = `${item.h}px`;
    node.style.transformOrigin = m.mine ? '100% 100%' : '0 100%';
    this.items.push(item);
    this.height = y + item.h;
    this.outline(this.items.length - 2); this.outline(this.items.length - 1);
    if (group) {
      const face = this.faces[this.faces.length - 1];
      if (up && face?.to === last) { face.to = item; face.y.to(this.height - FACE); } else {
        const n = avatar(person!.avatar, FACE);
        n.classList.add('ava'); this.list.append(n);
        this.faces.push({ node: n, from: item, to: item, y: new Spring(this.height - FACE, { stiffness: 230, damping: 27 }) });
      }
    }
    return item;
  }
  /** Corners and the tail depend on the neighbours. */
  private outline(i: number) {
    const it = this.items[i];
    if (!it) return;
    const { m } = it, up = merges(this.items[i - 1]?.m, m), down = merges(m, this.items[i + 1]?.m), small = up ? MERGED : RADIUS, low = down ? MERGED : RADIUS;
    const corners = m.mine ? [RADIUS, small, low, RADIUS] : [small, RADIUS, RADIUS, low];
    it.fill.style.clipPath = `path("${bubblePath(6, 0, it.w, it.h, corners, !down && (!it.media || !!m.text), m.mine)}")`;
    if (it.media) it.media.style.borderRadius = [...(it.head ? [3, 3] : [corners[0], corners[1]]), ...(m.text ? [3, 3] : [corners[2], corners[3]])].map((v) => `${v - 1}px`).join(' ');
  }

  step(dt: number) {
    this.scroll.step(dt); this.lift.step(dt);
    for (const f of this.faces) f.y.step(dt);
    for (const it of this.items) if (!it.born.resting) it.born.step(dt);
  }
  draw() {
    const veil = this.veil, shown = veil && this.scroll.max > veil.at ? clamp((this.scroll.value - veil.at) / Math.min(60, this.scroll.max - veil.at)) : 1;
    if (shown === 1) this.veil = undefined;
    for (const [i, it] of this.items.entries()) {
      const y = this.screenY(it.y), b = it.born.value, seen = veil && i >= veil.from ? shown : 1;
      it.node.style.transform = `translate(${it.x.toFixed(2)}px,${y.toFixed(2)}px)${b === 1 ? '' : ` scale(${(0.7 + 0.3 * b).toFixed(4)})`}`;
      it.node.style.opacity = b === 1 && seen === 1 ? '' : String(clamp(b * 1.6) * seen);
      // The colour of an own message depends on its place on the screen: the bubble is a window into one gradient.
      if (it.m.mine) it.fill.style.backgroundPosition = `${(6 - it.x).toFixed(1)}px ${(-y).toFixed(1)}px`;
    }
    for (const f of this.faces) { f.node.style.transform = `translate(8px,${this.screenY(f.y.value).toFixed(2)}px)`; f.node.style.opacity = veil && this.items.indexOf(f.from) >= veil.from ? String(shown) : ''; }
    for (const d of this.days) {
      const y = this.screenY(d.y);
      d.node.style.transform = `translate(0,${y.toFixed(2)}px)`;
      d.node.style.opacity = String(clamp((y - 100) / 14));
    }
  }
}
export { GRID };
