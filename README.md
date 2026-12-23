# Brain Fart


https://brain-fart.onrender.com

A party puzzle game for the living room. Your computer runs the game and shows a live leaderboard on the TV. Everyone plays on their own phone by scanning a QR code.

## Run it

You need [Node.js](https://nodejs.org) 22 or newer.

```bash
npm install
npm start
```

The TV screen opens in your browser at `http://localhost:3000`. Plug the computer into the TV with HDMI and press **F** for fullscreen.

Friends scan the QR code with their phone camera. **Phones must be on the same Wi-Fi as the computer.** The first time you run it, Windows may ask whether Node can use the network: allow it on **private networks**.

## How a game goes

1. Players scan and enter a name. The first player gets a 👑 and can start from their phone.
2. In the lobby, tap game names on the TV to switch them on or off. Every game that is on gets played, unless you lower the round count.
3. Each round: a short how-to screen, then everyone plays the same puzzle at the same time.
4. The TV leaderboard updates live as points come in. Finishing faster earns a bigger bonus.
5. After the last round the TV shows a podium and a table of everyone's points in each game (best score per game highlighted). Phones show your own breakdown. Press **Space** to play again.

## The games

| Game | What you do | Time |
|---|---|---|
| Word Hunt | Guess a hidden 5-letter word in 6 tries (about 2,000 possible answers) | 2:30 |
| Link Four | Sort 16 words into 4 hidden groups (40 puzzles) | 3:00 |
| Mini Sudoku | Fill a 6×6 grid | 4:00 |
| Quick Maths | Solve as many as you can: sums, missing numbers, squares, percents, two-step problems, money and time | 1:00 |
| Scramble | Unscramble 5 words (about 1,500 possible words; any real word using all the letters counts) | 2:00 |
| Flash Grid | Remember which squares lit up; grids grow to 7×7, every 4th level must be tapped in order | 2:00 |
| Letter Hive | Make words from 7 letters, center letter required (about 12,000 generated puzzles, no repeats per session) | 2:30 |
| Letter Grid | Drag through touching letters to spell words; about 2 rounds in 5 use a 5×5 big board (4+ letter words) | 2:00 |
| Globe Hunt | Find the secret country using distance hints (194 possible answers, every UN member included) | 2:30 |
| Rare Find | Name things in a category; rarer answers score more, one secret answer is a jackpot | 1:30 |

A round ends early once everyone is done.

## TV controls

| Key | Action |
|---|---|
| Space | Start game, or play again at the end |
| N or → | Skip to the next screen |
| F | Fullscreen |

Hover the bottom right corner for Skip, End game and Fullscreen buttons. Hover a player in the lobby and click ✕ to remove them.

## Themes

Pick a theme on the TV lobby: Night, Under the Sea, Desert, Tundra, Arctic, Jungle, City, Outer Space or Halloween. It changes the colors and moving background on the TV and every phone. Phones with reduced motion turned on get a still background.

## Settings

| Variable | Default | What it does |
|---|---|---|
| `PORT` | 3000 | Port to run on |
| `HOST_IP` | auto | Address put in the QR code, if the wrong network adapter is picked |
| `NO_OPEN` | unset | Set to stop the browser opening on start |
| `PUBLIC_URL` | unset | Public address of the site when hosted somewhere other than Render (Render sets `RENDER_EXTERNAL_URL` itself) |

## Rooms

Every TV screen gets its own room with a 4-letter code (consonants only, so it never spells a word). The QR code includes the code, or players can open `/play` and type it. Refreshing the TV keeps its room; opening the TV page in a new tab starts a new one. Rooms nobody is connected to are deleted after 20 minutes.

## Put it online (Render)

1. Sign in at [render.com](https://render.com) with GitHub.
2. Choose **New > Blueprint** and pick this repo. Render reads `render.yaml` and sets everything up on the free plan.
3. When it finishes, open the `onrender.com` link it gives you on the TV. That page is the TV screen; share the same link with friends, or just let them scan the QR code.

Every push to `main` redeploys it. On the free plan the site sleeps after 15 minutes with no visits (an open TV screen keeps it awake) and takes about a minute to wake on the next one. A redeploy or a sleep ends any game in progress, and the TV gets a new code.

## Troubleshooting

- **Phones can't load the page:** check they're on the same Wi-Fi (not guest Wi-Fi or mobile data), and allow Node through Windows Firewall.
- **QR code shows the wrong address:** run with `HOST_IP` set to your computer's Wi-Fi address (find it with `ipconfig`).
- **A phone locked or dropped:** reopen the page. The player rejoins with the same name and score.

## Adding puzzles

- Word Hunt answers (on top of the common words from the dictionary), Scramble words, Link Four puzzles and Rare Find categories are in [data.js](data.js). Rare Find answers are grouped by tier (common, uncommon, rare, deep cut); `a|b` makes `b` an accepted alias.
- Each game is one object in [games.js](games.js) with `setup`, `init`, `view`, `act` and `progress`. Its phone screen is in [public/play.js](public/play.js).

## Credits

- Word lists: [SCOWL](http://wordlist.aspell.net/) via `wordlist-english` (MIT)
- Map: [Natural Earth](https://www.naturalearthdata.com/) 1:50m and 1:110m via `world-atlas` (ISC), drawn with `d3-geo`
