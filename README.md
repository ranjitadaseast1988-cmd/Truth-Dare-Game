# Truth & Dare Ultimate 🎴

A premium, mobile-first Truth & Dare party game built with **pure HTML, CSS
and JavaScript** — no frameworks, no backend, no API. Works out of the box
on **GitHub Pages** and inside **Web Into App** (or any WebView wrapper).

## ✨ What's inside

- **3,120 unique Hindi truths & dares** — 520 each across 6 categories
  (Funny Truth, Serious Truth, Dark Truth, Funny Dare, Serious Dare, Dark Dare).
- A single **"living tarot card"**: a 3D-flip glass card whose color, glow,
  particle system and sound all transform per category.
- **Canvas-based animated backgrounds** per category — confetti for Funny,
  soft drifting particles + neon lines for Serious, embers/glitch/fog for Dark.
- **Synthesized sound effects** (Web Audio API oscillators) for clicks, card
  flips, and category-specific stings — no audio files to host or license.
- **Favorites & History**, both persisted in `localStorage` (last 100 items
  kept in history).
- **Settings drawer**: music on/off, sound on/off, animations on/off,
  light/dark mode — all persisted.
- **Copy** and **Share** (uses the native Web Share API where available,
  falls back to clipboard copy).
- Fully responsive, glassmorphism UI, typing-effect card reveal, smart
  "avoid immediate repeat" randomizer.

## 📁 File structure

```
index.html      → App shell / markup
style.css       → Design system (themes, layout, animations)
script.js       → Game logic, canvas backgrounds, sound, storage
questions.js    → The 3,120-entry Hindi content database + category metadata
sounds/         → (empty — all SFX are synthesized in JS, no files needed)
images/         → (empty — all visuals are CSS/canvas/emoji, no image assets needed)
README.md       → You are here
```

> **Why are `sounds/` and `images/` empty?** Every sound effect is generated
> live with the Web Audio API and every visual effect is drawn with CSS or
> the Canvas API. This keeps the app extremely lightweight (loads instantly,
> no missing-asset errors) and avoids any copyright/licensing concerns with
> third-party audio or image files. If you'd like to swap in real MP3s or
> images later, drop them in these folders and reference them from
> `script.js` / `style.css`.

## 🚀 Deploy to GitHub Pages

1. Create a new GitHub repo and push these files to the root (or `/docs`).
2. In the repo **Settings → Pages**, set the source branch/folder.
3. Visit the generated `https://<username>.github.io/<repo>/` URL.

No build step, no `npm install` — it's static HTML/CSS/JS.

## 📱 Wrapping with "Web Into App" (or similar WebView tools)

1. Deploy the site (GitHub Pages URL, or any static host).
2. Point the WebView-app builder at that URL.
3. Since everything is self-contained (no external APIs, no cookies/login),
   it works fully offline after the first load if the tool caches assets.

## 🎮 How the game works

1. Tap **Truth** or **Dare**.
2. The app randomly picks one of that mode's 3 sub-categories (Funny /
   Serious / Dark), then randomly picks one entry from that sub-category's
   520-item pool — avoiding immediate repeats.
3. The card flips over with a typing animation revealing the text; the
   background, glow color, and a short sound cue all shift to match the mood.
4. Use **Next Card**, **❤️ Favorite**, **Copy**, or **Share** at any time.
5. Open **History** (last 100 cards) or **Favorites** from the top bar.

## 🛠 Editing the content

All questions/dares live in `questions.js` as plain arrays:

```js
const TND_DATA = {
  funnyTruth: [ '...', '...', ... ],
  seriousTruth: [ ... ],
  darkTruth: [ ... ],
  funnyDare: [ ... ],
  seriousDare: [ ... ],
  darkDare: [ ... ],
};
```

Add, remove, or edit strings freely — the game reads directly from these
arrays, so there's nothing else to update. Category emoji/labels/theme
classes live in `TND_CATEGORY_META` just below the data, and the loading
messages live in `TND_LOADING_TEXTS`.

## ⚠️ Content note

The content was generated using structured Hindi sentence templates crossed
with large fillers (relationships, places, times, emotions, fears) to
guarantee genuine uniqueness across all 3,120 entries while keeping every
question family-appropriate — no illegal, hateful, or sexually explicit
content, per the original brief. "Dark" mode leans into spooky/horror and
emotionally honest territory (fears, secrets, mysteries) rather than
anything harmful.

Feel free to hand-edit any entries in `questions.js` to add your own local
flavor, slang, or friend-group inside jokes.
