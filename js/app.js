// ============================================================================
// App state, challenge engine, terminal wiring, progress, certificates.
// ============================================================================

const LEVELS = ["Linux Basics", "SOC", "Cloud", "DevOps", "Security", "Advanced"];
const LEVEL_CERT_THRESHOLD = { "Linux Basics": 30, SOC: 40, Cloud: 25, DevOps: 40, Security: 50, Advanced: 35 };
const MASTER_THRESHOLD = 150;
const STORAGE_KEY = "lcc_progress_v1";

const INTERVIEW_QUESTIONS = [
  { level: "Linux Basics", q: "What's the difference between a hard link and a symbolic link?", a: "A hard link is another directory entry pointing to the same inode/data — it survives the original being deleted. A symlink is a separate file that stores a path to the target; it breaks if the target is removed." },
  { level: "Linux Basics", q: "What do the three permission triplets in 'rwxr-xr--' represent?", a: "Owner (rwx), group (r-x), and others (r--) — read, write, execute permissions for each class of user." },
  { level: "Linux Basics", q: "What does the exit status $? tell you after running a command?", a: "The exit code of the last command: 0 means success, any non-zero value indicates a specific failure reason." },
  { level: "Linux Basics", q: "What's stored in /etc/passwd vs /etc/shadow?", a: "/etc/passwd holds user account info (username, UID, GID, home, shell) and is world-readable. /etc/shadow holds the actual hashed passwords and is restricted to root." },
  { level: "Linux Basics", q: "How does absolute path differ from relative path?", a: "An absolute path starts from root (/) and is unambiguous regardless of current directory; a relative path is resolved against the current working directory." },
  { level: "SOC", q: "Why is /var/log/auth.log important during an investigation?", a: "It records authentication events — SSH logins, sudo usage, failed passwords — often the first place to spot brute-force attempts or unauthorized access." },
  { level: "SOC", q: "How would you quickly find repeated failed SSH login attempts from one IP?", a: "Something like grep 'Failed password' auth.log | awk '{print $11}' | sort | uniq -c | sort -nr to tally failures per source IP." },
  { level: "SOC", q: "What's the difference between syslog and the systemd journal?", a: "Syslog is the traditional plain-text logging framework (e.g. /var/log/syslog); the systemd journal (journald) stores structured, indexed binary logs queried with journalctl, often alongside or instead of syslog." },
  { level: "SOC", q: "What does a SYN flood look like in a packet capture?", a: "A large volume of TCP SYN packets from many (often spoofed) sources with no completing ACK, exhausting the target's connection backlog." },
  { level: "SOC", q: "Why use 'tail -f' during live incident response?", a: "It streams new log lines as they're written, letting an analyst watch activity unfold in real time without repeatedly re-reading the file." },
  { level: "SOC", q: "What's the value of correlating access.log with auth.log during an investigation?", a: "Access logs show what a web-facing attacker touched; auth logs show if/when they escalated to authenticated system access — together they reconstruct the full attack timeline." },
  { level: "Cloud", q: "What's the difference between an S3 bucket policy and an IAM policy?", a: "A bucket policy is attached to the resource (the bucket) and controls who can access it; an IAM policy is attached to a principal (user/role) and controls what that identity can do across resources." },
  { level: "Cloud", q: "Why might you use 'kubectl describe pod' instead of 'kubectl get pod'?", a: "'get' gives a quick summary line; 'describe' shows full details including recent events, which is essential for diagnosing why a pod is pending, crashing, or failing to schedule." },
  { level: "Cloud", q: "What's the security risk of an overly permissive Docker container (e.g. --privileged)?", a: "It grants the container near-host-level access to devices and kernel capabilities, meaning a container compromise can escalate to full host compromise." },
  { level: "Cloud", q: "Why is least-privilege important for cloud IAM roles?", a: "It limits blast radius — if credentials are compromised, the attacker can only do what that narrowly-scoped role permits, not everything the account could do." },
  { level: "Cloud", q: "What's the purpose of Terraform state?", a: "It's Terraform's record of what infrastructure it currently manages and its last-known configuration, used to compute diffs on the next plan/apply." },
  { level: "DevOps", q: "What's the difference between systemctl 'stop' and 'disable'?", a: "'stop' halts the running service now but leaves it enabled to start on next boot; 'disable' prevents it from starting on boot but doesn't affect the currently running instance." },
  { level: "DevOps", q: "Why use rsync instead of scp for large recurring transfers?", a: "rsync only transfers the differences (delta) between source and destination and can resume, making repeated syncs far faster than scp's full-file copy every time." },
  { level: "DevOps", q: "What's a systemd unit file, in one sentence?", a: "A configuration file describing how systemd should start, stop, and manage a service or other unit (dependencies, restart policy, executable path, etc.)." },
  { level: "DevOps", q: "What does 'git commit -am' do differently from 'git commit -m'?", a: "-a stages all modified tracked files automatically before committing (it does NOT add new untracked files); -m alone requires you to have already staged changes with git add." },
  { level: "DevOps", q: "Why might a cron job that works when run manually fail when scheduled?", a: "Cron runs with a minimal environment (different PATH, no interactive shell profile), so scripts relying on user environment variables or relative paths often break — use absolute paths and explicit environment setup." },
  { level: "Security", q: "Why is chmod 777 almost always a bad idea?", a: "It grants read/write/execute to everyone on the system, removing any access control and making the file/directory trivially tamperable by any local user or compromised process." },
  { level: "Security", q: "What's the purpose of the SUID bit, and why is it a common privilege-escalation target?", a: "SUID makes a binary run with the file owner's privileges (often root) regardless of who executes it; if such a binary can be manipulated to run arbitrary code, it grants instant privilege escalation." },
  { level: "Security", q: "What's the difference between iptables' ACCEPT, DROP, and REJECT targets?", a: "ACCEPT allows the packet through; DROP silently discards it with no response; REJECT discards it but sends back an explicit error (e.g. ICMP unreachable), which is noisier but sometimes friendlier for debugging." },
  { level: "Security", q: "Why prefer SSH key authentication over password authentication?", a: "Keys are far more resistant to brute-forcing and credential-stuffing, aren't reused across services, and can be individually revoked without changing a shared secret." },
  { level: "Security", q: "What does fail2ban actually do?", a: "It watches log files for repeated failure patterns (like failed SSH logins) and automatically creates temporary firewall bans against offending IPs." },
  { level: "Security", q: "What's the difference between symmetric and asymmetric encryption, briefly?", a: "Symmetric encryption uses the same key to encrypt and decrypt (fast, but the key must be shared securely); asymmetric uses a public/private key pair, so encryption and decryption use different keys." },
  { level: "Advanced", q: "How would you pipe together tools to list the top 5 IPs by failed SSH attempts?", a: "grep 'Failed password' auth.log | awk '{print $11}' | sort | uniq -c | sort -nr | head -5 — extract IPs, tally, sort by count descending, take the top 5." },
  { level: "Advanced", q: "What's the difference between 'find -exec' and piping find into xargs?", a: "-exec runs the command once per file (or once for all with +), staying within find's own process; piping to xargs batches arguments into fewer command invocations, which is usually faster for large result sets." },
  { level: "Advanced", q: "Why does 'tcpdump tcp[tcpflags] & tcp-syn != 0' detect SYN packets specifically?", a: "It inspects the raw TCP flags byte in each packet and checks whether the SYN bit is set, isolating connection-initiation packets — useful for spotting port scans." },
  { level: "Advanced", q: "What's the risk of running 'rm -rf' with a variable that might be empty, e.g. rm -rf $DIR/*?", a: "If $DIR is unset or empty, the command can expand to 'rm -rf /*' or similar, deleting far more than intended — always quote and validate variables before destructive operations." },
  { level: "Advanced", q: "Why might 'sed -i' be dangerous to run without a backup flag?", a: "It edits the file in place immediately with no undo; a wrong regex can silently corrupt the file. Using 'sed -i.bak' preserves the original as a safety net." },
  { level: "Linux Basics", q: "What does 'chmod u+x file' do differently from 'chmod 755 file'?", a: "u+x only adds the execute bit for the owner without touching any other existing permission bits; 755 sets the full absolute permission set (rwxr-xr-x) regardless of what it was before." },
  { level: "SOC", q: "What's a quick way to see which process is listening on a suspicious open port?", a: "lsof -i :<port> or ss -tlp will show the PID and process name bound to that port." },
  { level: "Cloud", q: "What does 'kubectl get svc' type ClusterIP mean versus LoadBalancer?", a: "ClusterIP is only reachable from inside the cluster; LoadBalancer provisions an external cloud load balancer with a public-facing IP." },
  { level: "DevOps", q: "What's the purpose of 'terraform plan' before 'terraform apply'?", a: "It's a dry run that shows exactly what will be created, changed, or destroyed, letting you review before making real infrastructure changes." },
  { level: "Security", q: "Why does UFW exist when iptables already works?", a: "UFW is a simplified frontend to iptables/netfilter with human-friendly commands (ufw allow 22), making common firewall tasks less error-prone than writing raw iptables rules." },
  { level: "Advanced", q: "How would you find every SUID binary on a box in one command?", a: "find / -perm -4000 -type f 2>/dev/null searches the whole filesystem for files with the SUID bit set, silencing permission-denied noise." },
];

// ---------------------------------------------------------------- state
const state = {
  level: "All",
  queue: [],
  currentQ: null,
  hintUsed: false,
  progress: loadProgress(),
  term: new Terminal(),
  dailyMode: false,
  dailyQueue: [],
  dailyIndex: 0,
};

function loadProgress() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) {}
  return { solvedIds: [], score: 0, streak: 0, bestStreak: 0, dailyLastDate: null, dailyStreak: 0, certsUnlocked: [] };
}
function saveProgress() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress)); } catch (e) {}
}

// ---------------------------------------------------------------- queue management (shuffle-bag, no repeats until exhausted)
function shuffledIds(level) {
  const pool = QUESTION_BANK.filter((q) => level === "All" || q.level === level).map((q) => q.id);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool;
}

function nextQuestion() {
  if (!state.queue.length) state.queue = shuffledIds(state.level);
  const id = state.queue.pop();
  state.currentQ = QUESTION_BANK.find((q) => q.id === id);
  state.hintUsed = false;
  renderChallenge();
}

function solvedCountForLevel(level) {
  const ids = new Set(state.progress.solvedIds);
  return QUESTION_BANK.filter((q) => q.level === level && ids.has(q.id)).length;
}

// ---------------------------------------------------------------- DOM refs
let $ = (id) => document.getElementById(id);
let termOutputEl, termInputEl, termCwdEl, promptTextEl, categoryBadgeEl, difficultyEl,
    hintBoxEl, scoreEl, streakEl, progressBarEl, progressTextEl, levelTabsEl, feedbackEl;

function initDom() {
  termOutputEl = $("term-output");
  termInputEl = $("term-input");
  termCwdEl = $("term-cwd");
  promptTextEl = $("prompt-text");
  categoryBadgeEl = $("category-badge");
  difficultyEl = $("difficulty-stars");
  hintBoxEl = $("hint-box");
  scoreEl = $("score-value");
  streakEl = $("streak-value");
  progressBarEl = $("progress-bar-fill");
  progressTextEl = $("progress-text");
  levelTabsEl = $("level-tabs");
  feedbackEl = $("feedback-banner");

  levelTabsEl.innerHTML = ["All"].concat(LEVELS).map((lv) =>
    `<button class="level-tab${lv === state.level ? " active" : ""}" data-level="${lv}">${lv}</button>`
  ).join("");
  levelTabsEl.querySelectorAll(".level-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      state.level = btn.dataset.level;
      levelTabsEl.querySelectorAll(".level-tab").forEach((b) => b.classList.toggle("active", b === btn));
      state.queue = [];
      nextQuestion();
      updateProgressUI();
    });
  });

  termInputEl.addEventListener("keydown", onTermKeydown);
  $("btn-hint").addEventListener("click", showHint);
  $("btn-skip").addEventListener("click", skipQuestion);
  $("btn-next").addEventListener("click", () => { nextQuestion(); });
  $("btn-daily").addEventListener("click", openDaily);
  $("btn-interview").addEventListener("click", openInterview);
  $("btn-certs").addEventListener("click", openCertificates);
  $("btn-reset").addEventListener("click", resetProgress);
  document.querySelectorAll(".modal-close").forEach((b) => b.addEventListener("click", closeModals));

  updateScoreUI();
  updateProgressUI();
  nextQuestion();
  termInputEl.focus();
}

// ---------------------------------------------------------------- terminal rendering
function printLines(lines, cls) {
  for (const l of lines) {
    const div = document.createElement("div");
    div.className = "term-line" + (cls ? " " + cls : "");
    div.textContent = l;
    termOutputEl.appendChild(div);
  }
  termOutputEl.scrollTop = termOutputEl.scrollHeight;
}

function shortCwd() {
  return state.term.cwd.replace("/home/analyst", "~");
}

function onTermKeydown(e) {
  if (e.key === "Enter") {
    const line = termInputEl.value;
    if (!line.trim()) return;
    printLines([`analyst@kali:${shortCwd()}$ ${line}`], "term-cmd-echo");
    const result = state.term.run(line);
    if (result.out && result.out.length) printLines(result.out);
    if (result.err && result.err.length) printLines(result.err, "term-error");
    termInputEl.value = "";
    termCwdEl.textContent = shortCwd();
    checkAnswer(line);
  } else if (e.key === "Tab") {
    e.preventDefault();
    autocomplete();
  } else if (e.key === "ArrowUp") {
    if (state.term.history.length) termInputEl.value = state.term.history[state.term.history.length - 1];
  }
}

function autocomplete() {
  const val = termInputEl.value;
  const parts = val.split(" ");
  const partial = parts[parts.length - 1];
  let candidates;
  if (parts.length === 1) {
    candidates = Object.keys(HANDLERS).filter((c) => c.startsWith(partial));
  } else {
    const node = state.term.getNode(state.term.cwd);
    const names = node && node.children ? Object.keys(node.children) : [];
    candidates = names.filter((n) => n.startsWith(partial));
  }
  if (candidates.length === 1) {
    parts[parts.length - 1] = candidates[0];
    termInputEl.value = parts.join(" ");
  } else if (candidates.length > 1) {
    printLines([candidates.join("   ")], "term-hint-line");
  }
}

// ---------------------------------------------------------------- challenge rendering + validation
function renderChallenge() {
  const q = state.currentQ;
  promptTextEl.textContent = q.prompt;
  categoryBadgeEl.textContent = `${q.level} · ${q.category}`;
  difficultyEl.textContent = "★".repeat(q.difficulty) + "☆".repeat(5 - q.difficulty);
  hintBoxEl.textContent = "";
  hintBoxEl.classList.remove("visible");
  feedbackEl.className = "feedback-banner";
  feedbackEl.textContent = "";
}

function checkAnswer(input) {
  const q = state.currentQ;
  if (!q) return;
  let re;
  try { re = new RegExp(q.answerRegex, "i"); } catch { re = null; }
  const isCorrect = re && re.test(input.trim());
  if (isCorrect) {
    correctAnswer();
  } else {
    incorrectAnswer();
  }
}

function correctAnswer() {
  const q = state.currentQ;
  const already = state.progress.solvedIds.includes(q.id);
  const points = q.difficulty * 10 - (state.hintUsed ? 3 : 0);
  if (!already) {
    state.progress.solvedIds.push(q.id);
    state.progress.score += Math.max(points, 2);
  } else {
    state.progress.score += Math.max(Math.floor(points / 2), 1);
  }
  state.progress.streak += 1;
  state.progress.bestStreak = Math.max(state.progress.bestStreak, state.progress.streak);
  saveProgress();
  updateScoreUI();
  updateProgressUI();
  feedbackEl.className = "feedback-banner correct";
  feedbackEl.textContent = `✔ Correct! ${q.explanation}`;
  checkCertUnlocks();
  setTimeout(() => { if (!state.dailyMode) nextQuestion(); else advanceDaily(); }, 1600);
}

function incorrectAnswer() {
  state.progress.streak = 0;
  saveProgress();
  updateScoreUI();
  feedbackEl.className = "feedback-banner incorrect";
  feedbackEl.textContent = "✘ Not quite the expected command for this challenge — try again, or use a hint.";
}

function showHint() {
  const q = state.currentQ;
  hintBoxEl.textContent = `💡 ${q.hint}`;
  hintBoxEl.classList.add("visible");
  state.hintUsed = true;
}

function skipQuestion() {
  const q = state.currentQ;
  feedbackEl.className = "feedback-banner incorrect";
  feedbackEl.textContent = `⏭ Skipped. Explanation: ${q.explanation}`;
  state.progress.streak = 0;
  saveProgress();
  updateScoreUI();
  setTimeout(() => { if (!state.dailyMode) nextQuestion(); else advanceDaily(); }, 1800);
}

function updateScoreUI() {
  scoreEl.textContent = state.progress.score;
  streakEl.textContent = state.progress.streak;
}

function updateProgressUI() {
  const level = state.level === "All" ? null : state.level;
  const total = level ? QUESTION_BANK.filter((q) => q.level === level).length : QUESTION_BANK.length;
  const solvedSet = new Set(state.progress.solvedIds);
  const solved = level ? QUESTION_BANK.filter((q) => q.level === level && solvedSet.has(q.id)).length : state.progress.solvedIds.length;
  const pct = total ? Math.round((solved / total) * 100) : 0;
  progressBarEl.style.width = pct + "%";
  progressTextEl.textContent = `${solved} / ${total} solved (${pct}%)`;
}

// ---------------------------------------------------------------- daily challenge
function dailySeed() {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}
function seededShuffleIds(seedStr, n) {
  let h = hashStr(seedStr);
  const ids = QUESTION_BANK.map((q) => q.id);
  for (let i = ids.length - 1; i > 0; i--) {
    h = (h * 9301 + 49297) % 233280;
    const j = Math.floor((h / 233280) * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.slice(0, n);
}

function openDaily() {
  const seed = dailySeed();
  state.dailyQueue = seededShuffleIds(seed, 5);
  state.dailyIndex = 0;
  state.dailyMode = true;
  $("modal-daily").classList.add("open");
  loadDailyQuestion();
}
function loadDailyQuestion() {
  if (state.dailyIndex >= state.dailyQueue.length) {
    finishDaily();
    return;
  }
  const id = state.dailyQueue[state.dailyIndex];
  state.currentQ = QUESTION_BANK.find((q) => q.id === id);
  state.hintUsed = false;
  renderChallenge();
  $("daily-progress").textContent = `Challenge ${state.dailyIndex + 1} of ${state.dailyQueue.length}`;
}
function advanceDaily() {
  state.dailyIndex += 1;
  loadDailyQuestion();
}
function finishDaily() {
  const today = dailySeed();
  if (state.progress.dailyLastDate !== today) {
    const y = new Date(); y.setDate(y.getDate() - 1);
    const yesterday = `${y.getFullYear()}-${y.getMonth() + 1}-${y.getDate()}`;
    state.progress.dailyStreak = state.progress.dailyLastDate === yesterday ? state.progress.dailyStreak + 1 : 1;
    state.progress.dailyLastDate = today;
    saveProgress();
  }
  $("daily-progress").textContent = `Daily challenge complete! 🔥 Streak: ${state.progress.dailyStreak} day(s)`;
  state.dailyMode = false;
  setTimeout(() => { closeModals(); nextQuestion(); }, 2200);
}

// ---------------------------------------------------------------- interview questions
function openInterview() {
  const list = $("interview-list");
  list.innerHTML = INTERVIEW_QUESTIONS.map((iq, i) => `
    <div class="interview-card" data-i="${i}">
      <div class="interview-q"><span class="interview-level">${iq.level}</span>${iq.q}</div>
      <div class="interview-a">${iq.a}</div>
    </div>`).join("");
  list.querySelectorAll(".interview-card").forEach((card) => {
    card.addEventListener("click", () => card.classList.toggle("open"));
  });
  $("modal-interview").classList.add("open");
}

// ---------------------------------------------------------------- certificates
function checkCertUnlocks() {
  for (const lv of LEVELS) {
    if (solvedCountForLevel(lv) >= LEVEL_CERT_THRESHOLD[lv] && !state.progress.certsUnlocked.includes(lv)) {
      state.progress.certsUnlocked.push(lv);
    }
  }
  if (state.progress.solvedIds.length >= MASTER_THRESHOLD && !state.progress.certsUnlocked.includes("Master")) {
    state.progress.certsUnlocked.push("Master");
  }
  saveProgress();
}

function openCertificates() {
  const wrap = $("cert-list");
  const entries = LEVELS.map((lv) => ({ name: lv, need: LEVEL_CERT_THRESHOLD[lv], have: solvedCountForLevel(lv) }))
    .concat([{ name: "Master", need: MASTER_THRESHOLD, have: state.progress.solvedIds.length }]);
  wrap.innerHTML = entries.map((e) => {
    const unlocked = e.have >= e.need;
    return `<div class="cert-row">
      <div>
        <div class="cert-title">${e.name === "Master" ? "🏆 Linux Command Master" : "Certified: " + e.name}</div>
        <div class="cert-sub">${Math.min(e.have, e.need)} / ${e.need} solved</div>
      </div>
      <button class="btn-small" ${unlocked ? "" : "disabled"} data-cert="${e.name}">${unlocked ? "Download" : "Locked"}</button>
    </div>`;
  }).join("");
  wrap.querySelectorAll("[data-cert]").forEach((btn) => {
    btn.addEventListener("click", () => downloadCertificate(btn.dataset.cert));
  });
  $("modal-certs").classList.add("open");
}

function downloadCertificate(title) {
  const name = prompt("Name to print on the certificate:", "Amardeep") || "Linux Command Challenger";
  const canvas = document.createElement("canvas");
  canvas.width = 1200; canvas.height = 800;
  const ctx = canvas.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 1200, 800);
  grad.addColorStop(0, "#0d1117"); grad.addColorStop(1, "#161b22");
  ctx.fillStyle = grad; ctx.fillRect(0, 0, 1200, 800);
  ctx.strokeStyle = "#39ff88"; ctx.lineWidth = 6; ctx.strokeRect(30, 30, 1140, 740);
  ctx.strokeStyle = "#1f6feb"; ctx.lineWidth = 2; ctx.strokeRect(45, 45, 1110, 710);
  ctx.textAlign = "center";
  ctx.fillStyle = "#39ff88"; ctx.font = "bold 26px monospace";
  ctx.fillText("$ whoami --certify", 600, 140);
  ctx.fillStyle = "#e6edf3"; ctx.font = "bold 48px monospace";
  ctx.fillText("Certificate of Completion", 600, 220);
  ctx.fillStyle = "#8b949e"; ctx.font = "22px monospace";
  ctx.fillText(title === "Master" ? "Linux Command Master" : `Linux Command Challenge — ${title} Track`, 600, 270);
  ctx.fillStyle = "#e6edf3"; ctx.font = "italic 40px monospace";
  ctx.fillText(name, 600, 400);
  ctx.strokeStyle = "#30363d"; ctx.beginPath(); ctx.moveTo(400, 430); ctx.lineTo(800, 430); ctx.stroke();
  ctx.fillStyle = "#8b949e"; ctx.font = "18px monospace";
  ctx.fillText("has successfully demonstrated proficiency across", 600, 480);
  ctx.fillText(title === "Master" ? "the full Linux Command Challenge question bank" : `the ${title} command challenge track`, 600, 508);
  ctx.fillStyle = "#39ff88"; ctx.font = "16px monospace";
  ctx.fillText(new Date().toDateString(), 600, 620);
  ctx.fillStyle = "#58a6ff"; ctx.font = "bold 20px monospace";
  ctx.fillText("linux.apisecurityguide.com", 600, 700);
  const link = document.createElement("a");
  link.download = `linux-command-challenge-${title.toLowerCase().replace(/\s+/g, "-")}-certificate.png`;
  link.href = canvas.toDataURL("image/png");
  link.click();
}

// ---------------------------------------------------------------- misc
function resetProgress() {
  if (!confirm("Reset all score, streak, and certificate progress?")) return;
  state.progress = { solvedIds: [], score: 0, streak: 0, bestStreak: 0, dailyLastDate: null, dailyStreak: 0, certsUnlocked: [] };
  saveProgress();
  updateScoreUI();
  updateProgressUI();
  state.queue = [];
  nextQuestion();
}

function closeModals() {
  document.querySelectorAll(".modal-overlay").forEach((m) => m.classList.remove("open"));
  state.dailyMode = false;
}

document.addEventListener("DOMContentLoaded", initDom);
