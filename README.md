# Nói Lái — Team Building Game

Lightweight Vietnamese **nói lái** icebreaker for a projector. One big flashing word for the room; host controls in a side drawer. Plain HTML/CSS/JS — no build step.

## How to run (Windows 11)

### Option A — open the file
1. Double-click `index.html`, or right-click → Open with → Microsoft Edge / Chrome.
2. Press **F** for fullscreen, **P** for the host panel.

> Tip: some browsers restrict `localStorage` / audio for `file://`. If anything fails, use Option B.

### Option B — tiny local server (recommended)
From this folder in PowerShell or Terminal:

```bash
# Python 3
python -m http.server 8080

# or Node
npx --yes serve -p 8080
```

Then open `http://localhost:8080` in the browser.

Works offline after first font load (Google Fonts). Core UI still works if fonts are blocked — system fallbacks apply.

## Host keyboard shortcuts

| Key | Action |
| --- | --- |
| **Space** | Play / stop flash + drum beat |
| **Esc** | Close help/panel, or stop playback |
| **← / →** | Previous / next word (manual); new random pick in random mode |
| **R** | Force a random word now |
| **1 / 2** | Mode: random / manual |
| **↑ / ↓** or **[ / ]** | Tempo down / up |
| **M** | Mute / unmute Web Audio drums |
| **P** or **Tab** | Toggle host panel |
| **F** | Fullscreen |
| **H** or **?** | Help overlay |

## What you get

- **Projection stage** — huge Vietnamese word with quick pulse/flash synced to tempo
- **Host panel** — play/stop, random vs manual pick, tempo slider, live add/edit/remove words
- **Default word list** — party-safe-enough pairs with intensity (`nhẹ` / `cay` / `nóng`); editable mid-session
- **Persistence** — word list + settings saved in `localStorage`
- **Import / export** — JSON round-trip for prepared lists
- **Music** — kick / snare / hat via Web Audio API (no audio files), locked to BPM

## Projector tips

1. Open host panel (**P**), set mode & tempo, close the panel so the audience mainly sees the word.
2. Start with **Space**; raise BPM if the room needs more chaos.
3. Use intensity tags to skip `nóng` entries for mixed or formal groups.
4. Prefer Edge or Chrome on Windows 11 for fullscreen + audio resume after a click/key.

## Files

| File | Role |
| --- | --- |
| `index.html` | Shell & host UI |
| `styles.css` | Projection look |
| `app.js` | Controls, storage, Web Audio |
| `words.js` | Seed word list |

## License

Use freely for internal team events.
