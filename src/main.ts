/**
 * Telegram for iOS where a draft is edited by words, not by letters. Hold the text in the input field, and its words become tiles: flick away what is not
 * needed, drag the rest into the right order, send.
 */
import { CHAT, DRAFT, message, NEWS } from './chat';
import { H, W, type Feed } from './feed';
import { settled } from './glass';
import { ICONS } from './icons';
import { Keyboard, KEYS_TOP } from './keyboard';
import { Tracker } from './motion';
import { backButton, chatScreen, el, title } from './screen';
import { Draft } from './tiles';

if (/iPhone|iPad|Macintosh/.test(navigator.userAgent)) document.body.classList.add('apple');
const phone = document.getElementById('phone')!, bare = new URLSearchParams(location.search).has('bare');
const UP = 806 - (KEYS_TOP - 48);                  // pt: how far the keyboard pushes the input field
const HOLD = 0.32;                                  // s: how long the text is held before it becomes tiles
let clock = 0, feed: Feed, field: HTMLElement, hint: HTMLElement, draft: Draft, keys: Keyboard;
let plan: { at: number; run: () => void }[] = [];

async function start() {
  await document.fonts.ready;
  const s = chatScreen(phone);
  ({ feed, field } = s);
  hint = field.querySelector<HTMLElement>('.hint')!;
  draft = new Draft(field, s.parts, phone);
  keys = new Keyboard(s.root, (key) => { if (key === 'enter' && !draft.edited) return; draft.type(key); });
  title(phone); backButton(phone);
  el('island', phone); el('clock', phone, '14:24'); el('system', phone, ICONS.system);
  draft.set(DRAFT); keys.shift = false;
  frame(0); feed.scroll.place(feed.scroll.max);
  if (!bare) plan.push({ at: 1.2, run: news });
  listen(); fit(); wake();
  Object.assign(window, { __settled: settled, __scene: { feed, draft, keys, news, again, get running() { return running; } }, __ready: true });
}
function news() { feed.append(message('Today', NEWS)); }
function send() {
  const text = draft.text;
  if (!text) return;
  const grown = draft.growth, item = feed.append({ who: 'w', mine: true, time: '14:24', minute: 864, day: 'Today', text });
  item.born.set(1);
  frame(0);                                          // the place of the new bubble has to be known before the words go there
  draft.launch(item, up());
  feed.lift.value -= grown;                          // the field is one line high again, and the history does not jump
  keys.shift = true;
  navigator.vibrate?.(8);
}
const up = () => UP * Math.min(1.1, Math.max(0, keys.open.value));
/** For the loop of the video: the same conversation once more, further down, with the same draft. */
function again(slowly = true) {
  const from = feed.scroll.value;
  feed.veil = { from: feed.items.length, at: from };
  for (const m of CHAT.messages) feed.append(m).born.set(1);
  feed.lift.set(0); feed.scroll.place(from);
  draft.set(DRAFT, slowly); keys.shift = false;
  wake();
}

function frame(dt: number) {
  clock += dt;
  for (const p of plan.filter((q) => q.at <= clock)) p.run();
  plan = plan.filter((q) => q.at > clock);
  if (grab?.kind === 'field') { grab.held += dt; if (grab.held > HOLD) { draft.spread(grab.x, grab.y + up()); grab.kind = 'idle'; navigator.vibrate?.(12); } }
  keys.step(dt); draft.step(dt); feed.step(dt);
  const lift = up();
  feed.rise = lift + draft.growth;
  field.style.transform = `translateY(${(-lift).toFixed(2)}px)`;
  hint.style.opacity = draft.words.length ? '0' : '1';
  feed.draw(); keys.draw(); draft.draw((y) => feed.screenY(y));
}

// ---------- touch and a real keyboard ----------
type Grab = { kind: 'key' | 'send' | 'field' | 'tile' | 'drag' | 'tap' | 'scroll' | 'idle'; key?: ReturnType<Keyboard['under']>; tile?: ReturnType<Draft['at']>; held: number; x: number; y: number; last: number; tx: Tracker; ty: Tracker };
let grab: Grab | undefined;
const local = (e: PointerEvent): [number, number] => { const b = phone.getBoundingClientRect(), k = b.width / W; return [(e.clientX - b.left) / k, (e.clientY - b.top) / k]; };

function listen() {
  phone.addEventListener('pointerdown', (e) => {
    if (grab) return;
    const [x, y] = local(e), fy = y + up(), now = performance.now();
    phone.setPointerCapture(e.pointerId);
    grab = { kind: 'idle', held: 0, x, y, last: y, tx: new Tracker(), ty: new Tracker() };
    grab.tx.reset(x, now); grab.ty.reset(y, now);
    const key = keys.under(x, y);
    if (key) { grab.kind = 'key'; grab.key = key; keys.press(key); }
    else if (draft.onSend(x, fy)) { grab.kind = 'send'; draft.press(true); }
    else if (draft.inside(x, fy)) { grab.tile = draft.at(x, fy); grab.kind = grab.tile ? 'tile' : draft.tiled ? 'tap' : 'field'; }
    else if (y > 112) { grab.kind = 'tap'; feed.scroll.grab(); }
    wake();
  });
  phone.addEventListener('pointermove', (e) => {
    const g = grab;
    if (!g) return;
    const [x, y] = local(e), now = performance.now(), far = Math.hypot(x - g.x, y - g.y);
    g.tx.push(x, now); g.ty.push(y, now);
    if (g.kind === 'tile' && far > 4) { g.kind = 'drag'; draft.grab(g.tile!, g.x, g.y + up()); navigator.vibrate?.(6); }
    if (g.kind === 'drag') draft.carry(x, y + up(), Math.hypot(g.tx.velocity(now), g.ty.velocity(now)));
    if (g.kind === 'field' && far > 10) g.kind = 'idle';
    if (g.kind === 'tap' && far > 8 && !draft.inside(g.x, g.y + up())) g.kind = 'scroll';
    if (g.kind === 'scroll') feed.scroll.drag(g.last - y);
    g.last = y;
    wake();
  });
  const finish = (e: PointerEvent) => {
    const g = grab;
    if (!g) return;
    const [x, y] = local(e), now = performance.now();
    grab = undefined;
    if (g.kind === 'key') keys.release(g.key!);
    if (g.kind === 'send') { draft.press(false); if (draft.onSend(x, y + up())) send(); }
    if (g.kind === 'drag') { if (e.type === 'pointercancel') draft.release(0, 0); else if (draft.release(g.tx.velocity(now), g.ty.velocity(now))) navigator.vibrate?.(8); }
    if (g.kind === 'tile') draft.tap(g.tile!);
    if (g.kind === 'field') keys.open.to(1);
    if (g.kind === 'tap' || g.kind === 'scroll') feed.scroll.release(g.kind === 'scroll' ? -g.ty.velocity(now) : 0);
    if (g.kind === 'tap') { if (draft.tiled) draft.fold(); else keys.open.to(0); }
    wake();
  };
  phone.addEventListener('pointerup', finish);
  phone.addEventListener('pointercancel', finish);
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === 'Backspace') draft.type('del'); else if (e.key === 'Enter') { if (draft.edited) draft.type('enter'); else send(); } else if (e.key.length === 1) { e.preventDefault(); draft.type(e.key); } else return;
    wake();
  });
}

// ---------- the loop runs only while something moves ----------
let running = false, last = 0;
function wake() {
  if (running || !draft) return;
  running = true; last = 0;
  requestAnimationFrame(loop);
}
function loop(now: number) {
  frame(last ? Math.min((now - last) / 1000, 1 / 24) : 1 / 60);
  last = now;
  if (grab || plan.length || keys.open.target || !keys.resting || !draft.resting || !feed.resting) requestAnimationFrame(loop); else running = false;      // the cursor blinks while the keyboard is open
}

/** On a computer - a phone in a frame, on a phone - the whole screen. */
function fit() {
  const w = innerWidth, h = innerHeight, wide = !bare && w > 520, k = bare ? 1 : wide ? Math.min(1.15, (h - 60) / (H + 24)) : Math.min(w / W, h / H);
  document.body.classList.toggle('framed', wide);
  document.body.classList.toggle('film', bare);          // recording without a graphics card: the blur needs a page to the right of the screen
  phone.style.transform = k === 1 ? '' : `scale(${k})`;
  if (bare) phone.style.cssText = 'left:0;top:0;margin:0';
}
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('resize', () => { fit(); wake(); });
start();
