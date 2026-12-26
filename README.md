# Word tiles: edit what you type by words, not by letters

Hold the text in the input field, and its words become tiles.
Flick away the extra ones, drag the rest into the right order, send.

[![The words of a message in the input field are tiles](Media/preview.jpg)](Media/demo.mp4)

* [Media/demo.mp4](Media/demo.mp4): the concept (1080×1080, 60 fps, loops)
* [Media/calm.mp4](Media/calm.mp4): the same story with an almost still camera
* [Media/interface.mp4](Media/interface.mp4): a plain screen recording, without the 3D phone

## Why

To change the middle of a message on a phone you have to get the cursor between two letters, then hold the delete key, then type again.
It is easier to take a word by hand.

* **Hold the text.** The words come apart, the nearest to the finger first.
* **Flick a word up**, and it is gone.
* **Drag a word** to another place. The others make room for it.
* **Tap a word** and type another one instead.
* **Send**, or tap aside, and it is a line of text again.

The first word always gets the capital letter, whichever word it is.

## Try it

Download [prototype.html](prototype.html) and open it in a browser, on a computer or on a phone. One file, works offline.

Build it yourself (Node 18+):

```sh
npm install
node build.mjs      # dist/word-tiles.html
```

## Status

This is a **working standalone prototype** in TypeScript: every gesture and animation in the videos runs from this code.
It is not wired into a Telegram client yet, that would be the next step.

Everything is live: type your own text and take it apart.

## How it could plug into Telegram iOS

The prototype follows the metrics and behaviour of the official sources (`4334a025cfdf`, 30 Nov 2026).

| Step | What is already there |
|---|---|
| The input field | `ChatTextInputPanelNode`. The tiles are only another way to show the same text |
| Holding the text | Now it opens the system menu with Select and Paste. The menu can stay for a tap on the cursor |
| Formatting | Bold, links and custom emoji stay with their words |

**What is open.** Long messages: more than four rows of tiles should scroll. Languages without spaces need a dictionary to find the words.
A word thrown away by mistake should come back with the usual undo.

## Repository

| Path | What |
|---|---|
| `src/tiles.ts` | The words: lines, tiles, dragging, flicking, sending |
| `src/keyboard.ts` | The keyboard on the screen |
| `src/main.ts` | Gestures |
| `src/feed.ts`, `src/screen.ts` | Chat history, title bar, input field |
| `src/motion.ts` | Exact springs, finger velocity, scrolling with inertia |
| `src/glass.ts`, `src/liquid.ts` | The glass of the buttons |
| `src/chat.ts` | The conversation in the prototype |

## Good to know

* No libraries. The render loop sleeps when nothing moves.
* Works with a real keyboard too.
* The conversation and the people are made up. The authors of the photos are in [PHOTOS.md](PHOTOS.md).
* The bubble shape is ported from Telegram iOS, the icons and the chat pattern come from its resources, so the code is under
  [GPL-2.0](LICENSE).

Concept and design: [@waxe07](https://t.me/waxe07)
