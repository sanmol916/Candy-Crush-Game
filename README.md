# Candy Smash 🍬

A free, **browser-based match-3 puzzle game** inspired by Candy Crush — built with plain
HTML, CSS, and JavaScript. No frameworks, no build step, no dependencies. Just open it and play.

![Made with Vanilla JS](https://img.shields.io/badge/made%20with-vanilla%20JS-f7df1e?logo=javascript&logoColor=black)
![No build step](https://img.shields.io/badge/build-none-brightgreen)
![License: MIT](https://img.shields.io/badge/license-MIT-blue)

## ✨ Features

- 🎯 **Match-3 gameplay** — swap adjacent candies to line up 3 or more of a kind
- 🔗 **Cascading combos** — chain reactions score bonus points with a combo multiplier
- 📈 **Endless levels** — each level raises the target score and the move count
- 🎬 **Juicy animations** — drop-in, clear-pop, shake-on-invalid, and floating score popups
- 🔊 **Sound effects** — generated live with the Web Audio API (no audio files needed)
- 📱 **Mobile & desktop** — click-to-select *and* swipe/drag, fully responsive
- 💾 **Persistent best score** — saved in your browser via `localStorage`
- ♿ **Respects `prefers-reduced-motion`** for accessibility

## 🎮 How to play

1. Tap (or click) a candy, then tap an adjacent candy to swap them — or just **swipe** one candy
   into its neighbor.
2. Line up **3 or more** identical candies in a row or column to clear them and score.
3. Reach the **Target** score before you run out of **Moves** to clear the level.
4. Each cleared level increases the target and rewards you with more moves. How far can you go?

## 🗂️ Project structure

```
.
├── index.html      # markup: HUD, board, overlays
├── styles.css      # theme, responsive layout, animations
├── js/
│   └── game.js     # all game logic (grid, matching, cascades, input, sound)
└── .github/
    └── workflows/
        └── deploy.yml   # auto-deploy to GitHub Pages
```

## ▶️ Run locally

Because it is a pure static site, you can simply open `index.html` in a browser.
For best results (so the Web Audio and module loading behave consistently), serve it locally:

```bash
# Python 3
python3 -m http.server 8000
# then visit http://localhost:8000

# …or with Node
npx serve .
```

## 🚀 Deploy for free

This game is 100% static, so it hosts free on any of these platforms:

### Option 1 — GitHub Pages (automatic, recommended)

A workflow is already included at `.github/workflows/deploy.yml`. Once your code is on the
`main` branch:

1. Go to your repo on GitHub → **Settings** → **Pages**.
2. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. Push to `main` (or click **Run workflow** on the *Deploy to GitHub Pages* action).
4. Your game goes live at `https://<your-username>.github.io/Candy-Crush-Game/`.

### Option 2 — Netlify

1. Sign in at [netlify.com](https://www.netlify.com) and click **Add new site → Import an existing project**.
2. Pick this repository.
3. Leave the **build command empty** and set the **publish directory** to `.` (the root).
4. Deploy — you get a free `*.netlify.app` URL.

### Option 3 — Vercel

1. Sign in at [vercel.com](https://vercel.com) → **Add New → Project** and import this repo.
2. Framework preset: **Other**. No build command, output directory: `.`.
3. Deploy — you get a free `*.vercel.app` URL.

### Option 4 — Cloudflare Pages

1. In the Cloudflare dashboard → **Workers & Pages → Create → Pages → Connect to Git**.
2. Select this repo, leave the build command empty, output directory `/`.
3. Deploy — free `*.pages.dev` URL.

## 🛠️ Tweaking the game

Open `js/game.js` and adjust the config near the top:

| Setting | What it does |
| --- | --- |
| `SIZE` | Board dimensions (default `8` → 8×8) |
| `CANDIES` | The candy types (emoji + chip color). Add/remove to change difficulty |
| `POINTS_PER_CANDY` | Base points per cleared candy |
| `state.target` / `state.moves` | Starting target score and move budget |

## 📄 License

MIT — free to use, modify, and share.
