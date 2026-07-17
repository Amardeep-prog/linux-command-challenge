# Linux Command Challenge — linux.apisecurityguide.com

An advanced, self-contained browser terminal trainer with a real (simulated)
Kali-style virtual filesystem and 1000+ non-repeating command challenges.

## Run it
Just open `index.html` in a browser — no build step, no server, no dependencies
beyond a Google Fonts CDN link. To deploy, upload the folder as-is to
`linux.apisecurityguide.com`.

## What's inside
- `index.html` — page structure
- `css/style.css` — Kali-inspired dark terminal theme
- `js/filesystem.js` — the virtual filesystem + fake logs/network/process data
- `js/terminal.js` — command execution engine (real FS ops for ls/cd/grep/find/
  chmod/sed/awk/etc., realistic simulated output for network/cloud/system tools)
- `js/questions.js` — auto-generated bank of 1126 unique challenge questions
- `js/app.js` — challenge engine, scoring, daily challenge, interview prep,
  certificates
- `build/generate_questions.py` — the generator script that produced
  questions.js (re-run it to regenerate/expand the question bank)

## Features implemented
- Real terminal feel: tokenized command parsing, working directory state,
  Tab autocomplete (commands + filenames), ↑ for last command, basic pipes
  (`ps aux | grep nginx`, `sort file | uniq`, etc.)
- Simulated Kali-style filesystem with logs, configs, SSH keys, /etc/passwd, etc.
- 1126 challenge questions across 6 levels (Linux Basics, SOC, Cloud, DevOps,
  Security, Advanced) and 89 distinct base commands, picked in random
  non-repeating order per level (shuffle-bag, reshuffles once exhausted)
- Live validation against the typed command (order-independent flag/arg
  matching), hints (small point penalty), skip, scoring & streaks
  (persisted in localStorage)
- Daily Challenge: 5 questions deterministically seeded by today's date,
  with a day-over-day streak counter
- Interview Prep: 38 flip-card conceptual Linux/SOC/Cloud/DevOps/Security
  interview questions with model answers
- Certificates: per-level completion thresholds unlock a downloadable PNG
  certificate (canvas-rendered), plus a "Linux Command Master" certificate
  for solving 150+ unique challenges overall

## Notes
- All network/cloud output (curl, dig, tcpdump, docker, kubectl, aws, ssh...)
  is realistically simulated client-side — there's no real network access,
  which keeps it 100% safe to run anywhere including as a public AdSense page.
- Progress is stored in the browser's localStorage per-device (no backend).
