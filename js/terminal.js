// ============================================================================
// Command execution engine. Parses a typed line, runs it against the virtual
// filesystem for real file ops, and produces realistic simulated output for
// network/system/cloud commands that can't truly execute in a browser.
// ============================================================================

class Terminal {
  constructor() {
    this.root = buildFilesystem();
    this.cwd = "/home/analyst";
    this.history = [];
    this.sim = SIM_DATA;
  }

  // ---- path helpers -------------------------------------------------------
  resolve(path) {
    if (!path) return this.cwd;
    if (path === "~") return "/home/analyst";
    if (path === "-") return this._prevCwd || this.cwd;
    let base = path.startsWith("/") ? [] : this.cwd.split("/").filter(Boolean);
    for (const part of path.split("/")) {
      if (!part || part === ".") continue;
      if (part === "..") base.pop();
      else if (part === "~") base = [];
      else base.push(part);
    }
    return "/" + base.join("/");
  }

  getNode(path) {
    const parts = path.split("/").filter(Boolean);
    let node = this.root;
    for (const p of parts) {
      if (!node.children || !node.children[p]) return null;
      node = node.children[p];
    }
    return node;
  }

  getParent(path) {
    const parts = path.split("/").filter(Boolean);
    const name = parts.pop();
    const parentPath = "/" + parts.join("/");
    return { parent: this.getNode(parentPath), name, parentPath };
  }

  // ---- tokenizer (quote aware) --------------------------------------------
  tokenize(line) {
    const tokens = [];
    let cur = "", inQuote = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (inQuote) {
        if (c === inQuote) inQuote = null;
        else cur += c;
      } else if (c === '"' || c === "'") {
        inQuote = c;
      } else if (c === " ") {
        if (cur) { tokens.push(cur); cur = ""; }
      } else {
        cur += c;
      }
    }
    if (cur) tokens.push(cur);
    return tokens;
  }

  // ---- entry point ----------------------------------------------------------
  run(line) {
    line = line.trim();
    if (!line) return { out: [], err: [] };
    this.history.push(line);
    const segments = line.split("|").map((s) => s.trim());
    let pipedInput = null;
    let lastOut = [], lastErr = [];
    for (const seg of segments) {
      const tokens = this.tokenize(seg);
      const base = tokens[0];
      const args = tokens.slice(1);
      const handler = HANDLERS[base];
      let result;
      if (handler) {
        try {
          result = handler.call(this, args, pipedInput);
        } catch (e) {
          result = { out: [], err: [`${base}: internal error`] };
        }
      } else {
        result = { out: [], err: [`bash: ${base}: command not found`] };
      }
      lastOut = result.out || [];
      lastErr = result.err || [];
      pipedInput = lastOut;
    }
    return { out: lastOut, err: lastErr };
  }
}

// ============================================================================
// helpers shared by handlers
// ============================================================================
function flagsOf(args) { return args.filter((a) => a.startsWith("-")); }
function positional(args) { return args.filter((a) => !a.startsWith("-")); }
function hasFlag(args, ...names) { return args.some((a) => names.includes(a) || (a.startsWith("-") && !a.startsWith("--") && names.some((n) => a.includes(n.replace("-", ""))))); }
function fmtSize(n) { return n < 1024 ? n + "B" : n < 1024 * 1024 ? (n / 1024).toFixed(1) + "K" : (n / 1024 / 1024).toFixed(1) + "M"; }

function extractIp(args) { const m = args.join(" ").match(/\b\d{1,3}(\.\d{1,3}){3}(\/\d+)?\b/); return m ? m[0] : "10.0.0.5"; }
function extractDomain(args) {
  const joined = args.join(" ");
  const url = joined.match(/https?:\/\/([^\/\s]+)/);
  if (url) return url[1];
  const dom = joined.match(/\b[a-z0-9-]+\.(com|org|net|io|corp|local)\b/i);
  return dom ? dom[0] : "example.com";
}
function extractPort(args) { const m = args.join(" ").match(/\b\d{2,5}\b/); return m ? m[0] : "443"; }

// ============================================================================
// HANDLERS — one function per command base. `this` is the Terminal instance.
// Each returns { out: string[], err: string[] }.
// ============================================================================
const HANDLERS = {};
function reg(names, fn) { for (const n of names.split(" ")) HANDLERS[n] = fn; }

// ---------- filesystem: ls ----------
reg("ls", function (args) {
  const flags = flagsOf(args).join("");
  const targets = positional(args);
  const path = this.resolve(targets[0] || ".");
  const node = this.getNode(path);
  if (!node) return { out: [], err: [`ls: cannot access '${targets[0] || "."}': No such file or directory`] };
  if (node.type === "file") return { out: [node.name], err: [] };
  let entries = Object.values(node.children || {});
  if (!flags.includes("a")) entries = entries.filter((e) => !e.name.startsWith("."));
  if (flags.includes("t")) entries.sort((a, b) => (a.name < b.name ? 1 : -1));
  if (flags.includes("S")) entries.sort((a, b) => b.size - a.size);
  if (flags.includes("l")) {
    const lines = entries.map((e) => {
      const size = flags.includes("h") ? fmtSize(e.size) : String(e.size);
      return `${e.perms} 1 ${e.owner} ${e.group} ${size.padStart(6)} ${e.mtime} ${e.name}`;
    });
    return { out: lines, err: [] };
  }
  return { out: [entries.map((e) => e.name).join("  ")], err: [] };
});

reg("pwd", function (args) { return { out: [this.cwd], err: [] }; });

reg("cd", function (args) {
  const target = args.find((a) => !a.startsWith("-")) || "~";
  const path = this.resolve(target);
  const node = this.getNode(path);
  if (!node || node.type !== "dir") return { out: [], err: [`bash: cd: ${target}: No such file or directory`] };
  this._prevCwd = this.cwd;
  this.cwd = path;
  return { out: [], err: [] };
});

reg("cat", function (args, piped) {
  const flags = flagsOf(args);
  const targets = positional(args);
  if (!targets.length && piped) return { out: piped, err: [] };
  let out = [];
  for (const t of targets) {
    const node = this.getNode(this.resolve(t));
    if (!node || node.type !== "file") { out.push(`cat: ${t}: No such file or directory`); continue; }
    let lines = node.content.split("\n");
    if (flags.includes("-n")) lines = lines.map((l, i) => `${String(i + 1).padStart(6)}\t${l}`);
    out = out.concat(lines);
  }
  return { out, err: [] };
});

function headTail(isHead) {
  return function (args, piped) {
    const nIdx = args.indexOf("-n");
    const n = nIdx >= 0 ? parseInt(args[nIdx + 1], 10) : 10;
    const targets = positional(args).filter((a) => !/^\d+$/.test(a));
    let lines;
    if (piped) lines = piped;
    else {
      const node = this.getNode(this.resolve(targets[0]));
      if (!node) return { out: [], err: [`${isHead ? "head" : "tail"}: cannot open '${targets[0]}'`] };
      lines = node.content.split("\n");
    }
    if (args.includes("-f")) return { out: lines.slice(-5).concat(["-- following live output (simulated) --"]), err: [] };
    return { out: isHead ? lines.slice(0, n) : lines.slice(-n), err: [] };
  };
}
reg("head", headTail(true));
reg("tail", headTail(false));

reg("wc", function (args, piped) {
  const flags = flagsOf(args);
  const targets = positional(args);
  let text;
  if (piped) text = piped.join("\n");
  else {
    const node = this.getNode(this.resolve(targets[0]));
    if (!node) return { out: [], err: [`wc: ${targets[0]}: No such file or directory`] };
    text = node.content;
  }
  const lines = text.split("\n").length;
  const words = text.split(/\s+/).filter(Boolean).length;
  const chars = text.length;
  if (flags.includes("-l")) return { out: [`${lines} ${targets[0] || ""}`.trim()], err: [] };
  if (flags.includes("-w")) return { out: [`${words} ${targets[0] || ""}`.trim()], err: [] };
  if (flags.includes("-c")) return { out: [`${chars} ${targets[0] || ""}`.trim()], err: [] };
  return { out: [`${lines} ${words} ${chars} ${targets[0] || ""}`.trim()], err: [] };
});

reg("grep", function (args, piped) {
  const flags = flagsOf(args);
  const rest = positional(args);
  const pattern = rest[0];
  const targets = rest.slice(1);
  const ci = flags.includes("-i");
  const invert = flags.includes("-v");
  const countOnly = flags.includes("-c");
  const namesOnly = flags.includes("-l");
  const showNum = flags.includes("-n");
  const wholeWord = flags.includes("-w");
  const recursive = flags.includes("-r") || flags.includes("-R");
  let re;
  try { re = new RegExp(wholeWord ? `\\b${pattern}\\b` : pattern, ci ? "i" : ""); }
  catch { re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), ci ? "i" : ""); }

  const matchLines = (lines) => lines.filter((l) => (invert ? !re.test(l) : re.test(l)));

  if (piped && !targets.length) {
    const matched = matchLines(piped);
    if (countOnly) return { out: [String(matched.length)], err: [] };
    return { out: matched, err: [] };
  }

  const collectFiles = (path) => {
    const node = this.getNode(path);
    if (!node) return [];
    if (node.type === "file") return [{ path, node }];
    let out = [];
    for (const child of Object.values(node.children || {})) {
      out = out.concat(collectFiles(path.replace(/\/$/, "") + "/" + child.name));
    }
    return out;
  };

  let files = [];
  if (recursive || !targets.length) {
    const base = this.resolve(targets[0] || ".");
    files = collectFiles(base);
  } else {
    files = targets.map((t) => ({ path: t, node: this.getNode(this.resolve(t)) })).filter((f) => f.node);
  }

  let out = [];
  const matchedFileNames = new Set();
  for (const f of files) {
    if (f.node.type !== "file") continue;
    const lines = f.node.content.split("\n");
    const matched = matchLines(lines);
    if (matched.length) matchedFileNames.add(f.path);
    if (countOnly) { out.push(`${f.path}:${matched.length}`); continue; }
    for (let i = 0; i < lines.length; i++) {
      if (matched.includes(lines[i])) {
        const prefix = (files.length > 1 || recursive ? f.path + ":" : "") + (showNum ? (i + 1) + ":" : "");
        out.push(prefix + lines[i]);
      }
    }
  }
  if (namesOnly) return { out: Array.from(matchedFileNames), err: [] };
  return { out, err: [] };
});

reg("find", function (args) {
  const start = this.resolve(positional(args)[0] || ".");
  const nameIdx = args.indexOf("-name");
  const namePattern = nameIdx >= 0 ? args[nameIdx + 1] : null;
  const perm = args.includes("-perm");
  const empty = args.includes("-empty");
  const results = [];
  const walk = (path, node) => {
    if (!node) return;
    const matchesName = !namePattern || new RegExp("^" + namePattern.replace(/\*/g, ".*") + "$").test(node.name);
    const matchesPerm = !perm || (node.perms && node.perms.includes("s"));
    const matchesEmpty = !empty || node.size === 0 || (node.type === "dir" && !Object.keys(node.children || {}).length);
    if (matchesName && matchesPerm && matchesEmpty && path !== start) results.push(path);
    if (node.type === "dir") {
      for (const child of Object.values(node.children || {})) walk(path.replace(/\/$/, "") + "/" + child.name, child);
    }
  };
  const startNode = this.getNode(start);
  walk(start, startNode);
  if (args.includes("-exec")) results.push(`(-exec) action applied to ${results.length} matched file(s) [simulated]`);
  return { out: results.length ? results : [`find: no matches under ${start}`], err: [] };
});

// ---------- chmod / chown / mkdir / touch / cp / mv / rm ----------
reg("chmod", function (args) {
  const mode = positional(args)[0];
  const target = positional(args)[1];
  const recursive = flagsOf(args).includes("-R");
  const node = this.getNode(this.resolve(target));
  if (!node) return { out: [], err: [`chmod: cannot access '${target}': No such file or directory`] };
  const applyMode = (n) => {
    if (/^[0-7]{3,4}$/.test(mode)) n.perms = octalToPerm(mode, n.type === "dir");
    else n.perms = n.perms; // symbolic mode: accepted, note only
  };
  applyMode(node);
  if (recursive && node.type === "dir") {
    const walk = (n) => { Object.values(n.children || {}).forEach((c) => { applyMode(c); if (c.type === "dir") walk(c); }); };
    walk(node);
  }
  return { out: [], err: [] };
});
function octalToPerm(mode, isDir) {
  const digits = mode.padStart(4, "0").slice(-3).split("").map(Number);
  const map = ["---", "--x", "-w-", "-wx", "r--", "r-x", "rw-", "rwx"];
  return (isDir ? "d" : "-") + digits.map((d) => map[d]).join("");
}

reg("chown", function (args) {
  const spec = positional(args)[0];
  const target = positional(args)[1];
  const [owner, group] = spec.includes(":") ? spec.split(":") : [spec, null];
  const node = this.getNode(this.resolve(target));
  if (!node) return { out: [], err: [`chown: cannot access '${target}': No such file or directory`] };
  node.owner = owner; if (group) node.group = group;
  return { out: [], err: [] };
});

reg("mkdir", function (args) {
  const target = positional(args)[0];
  const path = this.resolve(target);
  const { parent, name } = this.getParent(path);
  if (!parent) return { out: [], err: [`mkdir: cannot create directory '${target}': No such file or directory`] };
  parent.children[name] = dir(name, {}, "drwxr-xr-x", "analyst");
  return { out: [], err: [] };
});

reg("touch", function (args) {
  const target = positional(args)[0];
  const path = this.resolve(target);
  const { parent, name } = this.getParent(path);
  if (!parent) return { out: [], err: [`touch: cannot touch '${target}': No such file or directory`] };
  if (!parent.children[name]) parent.children[name] = file(name, "", "-rw-r--r--", "analyst");
  else parent.children[name].mtime = "just now";
  return { out: [], err: [] };
});

reg("cp", function (args) {
  const [src, destArg] = positional(args);
  const srcNode = this.getNode(this.resolve(src));
  if (!srcNode) return { out: [], err: [`cp: cannot stat '${src}': No such file or directory`] };
  const destPath = this.resolve(destArg);
  const { parent, name } = this.getParent(destPath);
  if (parent) parent.children[name] = JSON.parse(JSON.stringify(srcNode));
  return { out: [], err: [] };
});
reg("mv", function (args) {
  const [src, destArg] = positional(args);
  const srcPath = this.resolve(src);
  const srcParentInfo = this.getParent(srcPath);
  const srcNode = this.getNode(srcPath);
  if (!srcNode) return { out: [], err: [`mv: cannot stat '${src}': No such file or directory`] };
  const destPath = this.resolve(destArg);
  const destNode = this.getNode(destPath);
  const target = destNode && destNode.type === "dir" ? destPath.replace(/\/$/, "") + "/" + srcNode.name : destPath;
  const { parent, name } = this.getParent(target);
  if (parent) { parent.children[name] = srcNode; delete srcParentInfo.parent.children[srcParentInfo.name]; }
  return { out: [], err: [] };
});
reg("rm", function (args) {
  const targets = positional(args);
  for (const t of targets) {
    const path = this.resolve(t);
    const { parent, name } = this.getParent(path);
    if (parent && parent.children[name]) delete parent.children[name];
  }
  return { out: [], err: [] };
});

// ---------- sed / awk / cut / sort / uniq / xargs ----------
reg("sed", function (args, piped) {
  const prog = args.find((a) => a.startsWith("s/") || a.includes("p") && a.match(/^\d/));
  const targets = positional(args).filter((a) => a !== prog);
  let lines = piped;
  if (!lines) {
    const node = this.getNode(this.resolve(targets[0]));
    if (!node) return { out: [], err: [`sed: can't read ${targets[0]}: No such file or directory`] };
    lines = node.content.split("\n");
  }
  const substMatch = (args.join(" ").match(/s\/(.*?)\/(.*?)\/(g)?/));
  if (substMatch) {
    const [, from, to, global] = substMatch;
    lines = lines.map((l) => (global ? l.split(from).join(to) : l.replace(from, to)));
  }
  if (args.includes("-n")) {
    const rangeMatch = args.join(" ").match(/(\d+),(\d+)p/);
    if (rangeMatch) lines = lines.slice(Number(rangeMatch[1]) - 1, Number(rangeMatch[2]));
  }
  if (args.join(" ").includes("/^$/d")) lines = lines.filter((l) => l !== "");
  if (args.includes("-i") && targets.length) {
    const node = this.getNode(this.resolve(targets[0]));
    if (node) node.content = lines.join("\n");
    return { out: [`(in-place edit applied to ${targets[0]})`], err: [] };
  }
  return { out: lines, err: [] };
});

reg("awk", function (args, piped) {
  const prog = args.find((a) => a.includes("{")) || args.join(" ");
  const fSep = args.includes("-F") ? args[args.indexOf("-F") + 1] : /\s+/;
  const targets = positional(args).filter((a) => a !== prog);
  let lines = piped;
  if (!lines) {
    const node = this.getNode(this.resolve(targets[targets.length - 1]));
    if (!node) return { out: [], err: [`awk: can't open file`] };
    lines = node.content.split("\n");
  }
  const fieldNums = [...prog.matchAll(/\$(\d+)/g)].map((m) => Number(m[1]));
  const condMatch = prog.match(/\$(\d+)\s*==\s*"?(\w+)"?/);
  let out = lines.map((l) => {
    const fields = fSep === "-F" ? l.split(fSep) : l.split(typeof fSep === "string" ? fSep : /\s+/);
    if (condMatch && fields[Number(condMatch[1]) - 1] !== condMatch[2]) return null;
    if (!fieldNums.length) return l;
    return fieldNums.map((n) => fields[n - 1] ?? "").join(" ");
  }).filter((x) => x !== null);
  if (prog.includes("sum") && prog.includes("END")) {
    const idx = fieldNums[0] || 1;
    const sum = lines.reduce((acc, l) => acc + (Number(l.split(/\s+/)[idx - 1]) || 0), 0);
    return { out: [String(sum)], err: [] };
  }
  return { out, err: [] };
});

reg("cut", function (args, piped) {
  const d = args.includes("-d") ? args[args.indexOf("-d") + 1] : ",";
  const f = args.includes("-f") ? args[args.indexOf("-f") + 1] : "1";
  const targets = positional(args).filter((a) => a !== d && a !== f);
  let lines = piped;
  if (!lines) {
    const node = this.getNode(this.resolve(targets[0]));
    if (!node) return { out: [], err: [`cut: ${targets[0]}: No such file or directory`] };
    lines = node.content.split("\n");
  }
  const idx = Number(f) - 1;
  return { out: lines.map((l) => l.split(d)[idx] ?? ""), err: [] };
});

reg("sort", function (args, piped) {
  const targets = positional(args);
  let lines = piped;
  if (!lines) {
    const node = this.getNode(this.resolve(targets[0]));
    if (!node) return { out: [], err: [`sort: cannot read: ${targets[0]}`] };
    lines = node.content.split("\n");
  }
  lines = [...lines].sort(args.includes("-n") ? (a, b) => parseFloat(a) - parseFloat(b) : undefined);
  return { out: lines, err: [] };
});

reg("uniq", function (args, piped) {
  const targets = positional(args);
  let lines = piped;
  if (!lines) {
    const node = this.getNode(this.resolve(targets[0]));
    if (!node) return { out: [], err: [`uniq: cannot read: ${targets[0]}`] };
    lines = node.content.split("\n");
  }
  const out = [];
  let count = 1;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i] === lines[i + 1]) { count++; continue; }
    out.push(args.includes("-c") ? `${String(count).padStart(4)} ${lines[i]}` : lines[i]);
    count = 1;
  }
  return { out, err: [] };
});

reg("xargs", function (args, piped) {
  const cmd = args.join(" ") || "echo";
  return { out: [`(xargs) would run '${cmd}' once per input item — ${piped ? piped.length : 0} item(s) processed [simulated]`], err: [] };
});

// ---------- archives ----------
reg("tar", function (args) {
  const flags = args.find((a) => /^-?[a-z]{2,4}$/i.test(a) && !a.startsWith("--")) || "";
  const fIdx = args.indexOf(args.find((a) => a.includes("f")) || "");
  if (flags.includes("c") || args.join(" ").includes("c")) return { out: [`tar: archive created (simulated)`], err: [] };
  if (flags.includes("x") || args.join(" ").includes("x")) return { out: [`tar: archive extracted (simulated)`], err: [] };
  if (flags.includes("t") || args.join(" ").includes("t")) return { out: ["file1.txt", "file2.log", "config.yml"], err: [] };
  return { out: [`tar: operation completed (simulated)`], err: [] };
});
reg("zip", function (args) { return { out: [`  adding: ${positional(args).slice(1).join(", ") || "files"} (simulated)`], err: [] }; });
reg("unzip", function (args) { return { out: [`Archive:  ${positional(args)[0]}`, "  inflating: file1.txt (simulated)", "  inflating: file2.txt (simulated)"], err: [] }; });

// ---------- network ----------
reg("curl", function (args) {
  const domain = extractDomain(args);
  if (args.includes("-I")) return { out: [`HTTP/1.1 200 OK`, `Server: nginx`, `Content-Type: text/html`, `Date: Fri, 17 Jul 2026 09:00:00 GMT`], err: [] };
  if (args.includes("-X") && args[args.indexOf("-X") + 1] === "POST") return { out: [`{"status":"ok","received":true}`], err: [] };
  return { out: [`<!doctype html><html><body>Response from ${domain} (simulated)</body></html>`], err: [] };
});
reg("wget", function (args) {
  const domain = extractDomain(args);
  return { out: [`--2026-07-17-- https://${domain}/`, `Resolving ${domain}...`, `HTTP request sent, awaiting response... 200 OK`, `Saving to: 'downloaded_file' (simulated)`], err: [] };
});
reg("tcpdump", function (args) {
  const iface = args.includes("-i") ? args[args.indexOf("-i") + 1] : "eth0";
  const lines = [`tcpdump: listening on ${iface}, link-type EN10MB (Ethernet)`];
  for (let i = 0; i < 6; i++) {
    lines.push(`09:1${i}:0${i}.${i}00000 IP ${LOG_IPS[i % LOG_IPS.length]}.5${i}222 > 10.0.0.5.443: Flags [S], seq ${1000 + i}, win 64240, length 0`);
  }
  return { out: lines, err: [] };
});
reg("netstat", function (args) {
  return { out: [
    "Active Internet connections",
    "Proto Recv-Q Send-Q Local Address           Foreign Address         State",
    "tcp        0      0 0.0.0.0:22              0.0.0.0:*               LISTEN      1102/sshd",
    "tcp        0      0 0.0.0.0:80              0.0.0.0:*               LISTEN      4521/nginx",
    "tcp        0      0 10.0.0.5:443            203.0.113.44:51322      ESTABLISHED 8842/python3",
  ], err: [] };
});
reg("ss", function (args) {
  return { out: [
    "State    Recv-Q  Send-Q   Local Address:Port    Peer Address:Port  Process",
    "LISTEN   0       128      0.0.0.0:22            0.0.0.0:*          users:((\"sshd\",pid=1102))",
    "ESTAB    0       0        10.0.0.5:443          203.0.113.44:51322 users:((\"python3\",pid=8842))",
  ], err: [] };
});
reg("ip", function (args) {
  if (args[0] === "addr" || args[0] === "a") return { out: [
    "1: lo: <LOOPBACK,UP> mtu 65536 ... inet 127.0.0.1/8",
    "2: eth0: <BROADCAST,MULTICAST,UP> mtu 1500 ... inet 10.0.0.5/24 brd 10.0.0.255 scope global eth0",
  ], err: [] };
  if (args[0] === "route" || args[0] === "r") return { out: ["default via 10.0.0.1 dev eth0", "10.0.0.0/24 dev eth0 proto kernel scope link src 10.0.0.5"], err: [] };
  if (args[0] === "link") return { out: [`(ip link) ${args.slice(1).join(" ")} — simulated OK`], err: [] };
  return { out: ["(ip) command executed (simulated)"], err: [] };
});
reg("dig", function (args) {
  const nonFlags = positional(args);
  if (args.includes("-x")) return { out: [`;; ANSWER SECTION:`, `44.7.0.203.in-addr.arpa. 300 IN PTR host-203-0-113-44.example.com.`], err: [] };
  const domain = nonFlags.find((a) => a.includes(".")) || "example.com";
  const type = nonFlags.find((a) => DNS_RECORDS[a]) || "A";
  const answer = DNS_RECORDS[type] ? DNS_RECORDS[type](domain) : DNS_RECORDS.A(domain);
  if (args.includes("+short")) return { out: [answer.split("\t").pop()], err: [] };
  return { out: [`; <<>> DiG 9.18 <<>> ${domain} ${type}`, ";; ANSWER SECTION:", answer], err: [] };
});
reg("nslookup", function (args) {
  const domain = positional(args)[0] || "example.com";
  return { out: [`Server:\t\t127.0.0.53`, `Address:\t127.0.0.53#53`, ``, `Name:\t${domain}`, `Address: ${LOG_IPS[Math.abs(hashStr(domain)) % LOG_IPS.length]}`], err: [] };
});
reg("ping", function (args) {
  const target = positional(args)[0] || "10.0.0.5";
  const cIdx = args.indexOf("-c");
  const count = cIdx >= 0 ? parseInt(args[cIdx + 1], 10) : 4;
  const lines = [`PING ${target} 56(84) bytes of data.`];
  for (let i = 0; i < Math.min(count, 8); i++) lines.push(`64 bytes from ${target}: icmp_seq=${i + 1} ttl=57 time=1${i}.${i} ms`);
  lines.push(`--- ${target} ping statistics ---`, `${Math.min(count,8)} packets transmitted, ${Math.min(count,8)} received, 0% packet loss`);
  return { out: lines, err: [] };
});
reg("traceroute", function (args) {
  const target = positional(args)[0] || "10.0.0.5";
  const lines = [`traceroute to ${target}, 30 hops max`];
  for (let i = 1; i <= 5; i++) lines.push(`${i}  10.0.${i}.1  ${i * 3}.${i} ms`);
  lines.push(`6  ${target}  ${18}.4 ms`);
  return { out: lines, err: [] };
});
reg("whois", function (args) {
  const domain = positional(args)[0] || "example.com";
  return { out: [`Domain Name: ${domain.toUpperCase()}`, `Registrar: Fake Registrar Inc.`, `Creation Date: 2015-03-11T00:00:00Z`, `Registrant Organization: REDACTED FOR PRIVACY`], err: [] };
});
reg("nmap", function (args) {
  const target = positional(args)[0] || "10.0.0.5";
  const lines = [`Starting Nmap scan on ${target}`, `PORT    STATE SERVICE`, `22/tcp  open  ssh`, `80/tcp  open  http`, `443/tcp open  https`];
  if (args.includes("-sV")) lines.push("22/tcp  open  ssh     OpenSSH 8.9", "80/tcp  open  http    nginx 1.24.0");
  if (args.includes("-sn")) return { out: [`Host ${target} appears up (simulated ping scan)`, `Nmap done: 1 host up`], err: [] };
  return { out: lines, err: [] };
});
reg("nc", function (args) {
  const target = positional(args)[0] || "10.0.0.5";
  const port = extractPort(args);
  if (args.includes("-l")) return { out: [`listening on [any] ${port} ... (simulated)`], err: [] };
  return { out: [`Connection to ${target} ${port} port [tcp/*] succeeded! (simulated)`], err: [] };
});

// ---------- systemctl / journalctl ----------
reg("systemctl", function (args) {
  const action = args[0];
  const svc = args.find((a, i) => i > 0 && !a.startsWith("-"));
  if (!svc) return { out: [`systemctl: usage: systemctl <action> <service>`], err: [] };
  const state = this.sim.services[svc] || "inactive (dead)";
  if (action === "status") return { out: [`● ${svc}.service`, `   Loaded: loaded (/lib/systemd/system/${svc}.service; enabled)`, `   Active: ${state}`], err: [] };
  if (action === "start" || action === "restart") { this.sim.services[svc] = "active (running)"; return { out: [], err: [] }; }
  if (action === "stop") { this.sim.services[svc] = "inactive (dead)"; return { out: [], err: [] }; }
  if (action === "is-active") return { out: [state.split(" ")[0]], err: [] };
  if (action === "enable") return { out: [`Created symlink /etc/systemd/system/multi-user.target.wants/${svc}.service`], err: [] };
  if (action === "mask") return { out: [`Created symlink ${svc}.service -> /dev/null`], err: [] };
  return { out: [`systemctl: ${action} applied to ${svc} (simulated)`], err: [] };
});
reg("journalctl", function (args) {
  const uIdx = args.indexOf("-u");
  const svc = uIdx >= 0 ? args[uIdx + 1] : null;
  const lines = fakeLines(8, (i) => `Jul 17 09:0${i}:00 kali ${svc || "systemd"}[${1000 + i}]: ${i % 3 === 0 ? "error: request failed" : "heartbeat ok"}`);
  return { out: lines, err: [] };
});

// ---------- ssh / scp / rsync ----------
reg("ssh", function (args) {
  const target = positional(args).find((a) => a.includes("@")) || args[args.length - 1];
  return { out: [`Connecting to ${target}...`, `Welcome to Kali GNU/Linux (simulated session)`, `${target.split("@")[0] || "user"}@remote:~$ `], err: [] };
});
reg("scp", function (args) {
  const targets = positional(args);
  return { out: [`${targets[0]}  100%  1.2KB  120.0KB/s   00:00 (simulated transfer complete)`], err: [] };
});
reg("rsync", function (args) {
  const targets = positional(args);
  return { out: [`sending incremental file list`, `${targets[0] || "files"}/`, `sent 1,204 bytes  received 42 bytes  simulated`, `total size is 4,096  speedup is 3.29`], err: [] };
});

// ---------- iptables / ufw ----------
reg("iptables", function (args) {
  if (args.includes("-A")) { this.sim.iptablesRules.push(args.slice(1).join(" ")); return { out: [], err: [] }; }
  if (args.includes("-F")) { this.sim.iptablesRules = []; return { out: [], err: [] }; }
  if (args.includes("-P")) return { out: [], err: [] };
  if (args.includes("-L")) {
    const header = ["Chain INPUT (policy ACCEPT)", "target     prot opt source               destination"];
    const rows = this.sim.iptablesRules.map((r) => `RULE       --   ${r}`);
    return { out: header.concat(rows.length ? rows : ["(no rules yet)"]), err: [] };
  }
  return { out: [`iptables: rule applied (simulated)`], err: [] };
});
reg("ufw", function (args) {
  if (args[0] === "enable") { this.sim.ufw.enabled = true; return { out: ["Firewall is active and enabled on system startup"], err: [] }; }
  if (args[0] === "allow") { this.sim.ufw.rules.push(args[1]); return { out: [`Rule added`], err: [] }; }
  if (args[0] === "status") return { out: [`Status: ${this.sim.ufw.enabled ? "active" : "inactive"}`].concat(this.sim.ufw.rules.map((r) => `${r}/tcp    ALLOW  Anywhere`)), err: [] };
  return { out: [`ufw: applied (simulated)`], err: [] };
});
reg("fail2ban-client", function (args) {
  if (args[0] === "status") return { out: [`Status for the jail: ${args[1] || "sshd"}`, `|- Currently banned: 2`, "`- Banned IP list: 203.0.113.44 185.220.101.4"], err: [] };
  return { out: [`fail2ban-client: ${args.join(" ")} (simulated)`], err: [] };
});
reg("auditctl", function (args) { return { out: [`audit rule added (simulated): ${args.join(" ")}`], err: [] }; });

// ---------- process / system info ----------
reg("ps", function (args) {
  const header = "USER       PID %CPU %MEM COMMAND";
  let procs = this.sim.processes;
  return { out: [header].concat(procs.map((p) => `${p.user.padEnd(10)} ${p.pid.padStart(4)} ${p.cpu.padStart(4)} ${p.mem.padStart(4)} ${p.cmd}`)), err: [] };
});
reg("kill", function (args) {
  const pid = positional(args)[0];
  const p = this.sim.processes.find((x) => x.pid === pid);
  if (p) this.sim.processes = this.sim.processes.filter((x) => x.pid !== pid);
  return { out: [], err: [] };
});
reg("top", function () {
  return { out: ["top - 09:14:00 up 3 days,  load average: 0.15, 0.10, 0.05", "Tasks: 112 total,   1 running", ""].concat(
    this.sim.processes.map((p) => `${p.pid.padStart(5)} ${p.user.padEnd(9)} ${p.cpu.padStart(5)} ${p.mem.padStart(5)} ${p.cmd}`)), err: [] };
});
reg("lsof", function (args) {
  if (args.includes("-i")) {
    const port = args[args.indexOf("-i") + 1].replace(":", "");
    return { out: [`COMMAND   PID  USER   FD   TYPE  NODE NAME`, `nginx    4521  www-data  6u  IPv4  TCP *:${port} (LISTEN)`], err: [] };
  }
  return { out: [`COMMAND   PID  USER   FD   TYPE NAME`, `python3  8842  analyst  3r   REG  ${positional(args)[0] || "file"}`], err: [] };
});
reg("uname", function (args) { return { out: [args.includes("-a") ? "Linux kali 6.6.15-kali-amd64 #1 SMP x86_64 GNU/Linux" : args.includes("-r") ? "6.6.15-kali-amd64" : "Linux"], err: [] }; });
reg("df", function () { return { out: ["Filesystem      Size  Used Avail Use% Mounted on", "/dev/sda1        40G   12G   26G  32% /", "tmpfs           2.0G  1.2M  2.0G   1% /tmp"], err: [] }; });
reg("du", function (args) { return { out: [args.includes("-s") ? "128M\t" + (positional(args)[0] || ".") : "4.0K\tfile1\n128M\ttotal"], err: [] }; });
reg("free", function () { return { out: ["              total        used        free      shared  buff/cache   available", "Mem:           7.7G        2.1G        3.2G        180M        2.4G        5.2G", "Swap:          2.0G          0B        2.0G"], err: [] }; });
reg("uptime", function () { return { out: ["09:14:00 up 3 days,  4:22,  2 users,  load average: 0.15, 0.10, 0.05"], err: [] }; });
reg("w", function () { return { out: ["USER     TTY      LOGIN@   IDLE   WHAT", "analyst  pts/0    08:10    0.00s  -bash"], err: [] }; });
reg("who", function () { return { out: ["analyst  pts/0        2026-07-17 08:10 (10.0.0.3)"], err: [] }; });
reg("last", function (args) {
  const user = positional(args)[0];
  const lines = ["analyst  pts/0   10.0.0.3   Fri Jul 17 08:10   still logged in", "root     pts/1   192.168.1.10 Thu Jul 16 22:03 - 22:40  (00:37)"];
  return { out: user ? lines.filter((l) => l.startsWith(user)) : lines, err: [] };
});
reg("history", function () { return { out: this.history.map((c, i) => `${i + 1}  ${c}`), err: [] }; });
reg("mount", function () { return { out: ["/dev/sda1 on / type ext4 (rw,relatime)", "tmpfs on /tmp type tmpfs (rw,nosuid)"], err: [] }; });
reg("sestatus", function () { return { out: ["SELinux status:                 enabled", "Current mode:                   enforcing"], err: [] }; });
reg("getenforce", function () { return { out: ["Enforcing"], err: [] }; });
reg("sudo", function (args) { return { out: [`[sudo] running as root: ${args.join(" ")} (simulated)`], err: [] }; });
reg("man", function (args) { return { out: [`${args[0]?.toUpperCase() || "CMD"}(1)`, `NAME`, `    ${args[0]} - manual page (simulated summary)`], err: [] }; });
reg("alias", function (args) { return { out: [`alias ${args.join(" ")}`], err: [] }; });
reg("crontab", function (args) { return { out: args.includes("-l") ? ["*/5 * * * * /opt/scripts/backup.sh", "0 2 * * * /opt/scripts/cleanup.sh"] : ["(crontab opened in editor — simulated)"], err: [] }; });
reg("date", function () { return { out: ["Fri Jul 17 09:14:00 UTC 2026"], err: [] }; });
reg("clear", function () { return { out: ["\x1bCLEAR\x1b"], err: [] }; });
reg("whoami", function () { return { out: ["analyst"], err: [] }; });
reg("echo", function (args) { return { out: [args.join(" ").replace("$SHELL", "/bin/bash")], err: [] }; });
reg("env", function () { return { out: ["SHELL=/bin/bash", "HOME=/home/analyst", "USER=analyst", "PATH=/usr/local/bin:/usr/bin:/bin"], err: [] }; });
reg("su", function (args) { return { out: [`Switched to user '${positional(args)[0] || "root"}' (simulated)`], err: [] }; });
reg("exit", function () { return { out: ["logout"], err: [] }; });

// ---------- crypto ----------
function fakeHash(len) { const chars = "0123456789abcdef"; let s = ""; for (let i = 0; i < len; i++) s += chars[Math.floor(Math.random() * 16)]; return s; }
reg("sha256sum", function (args) { return { out: [`${fakeHash(64)}  ${positional(args)[0] || "file"}`], err: [] }; });
reg("md5sum", function (args) { return { out: [`${fakeHash(32)}  ${positional(args)[0] || "file"}`], err: [] }; });
reg("base64", function (args) {
  const node = this.getNode(this.resolve(positional(args)[0]));
  const content = node ? node.content : "data";
  try { return { out: [btoa(unescape(encodeURIComponent(content))).slice(0, 120)], err: [] }; } catch { return { out: ["c2ltdWxhdGVkLWJhc2U2NA=="], err: [] }; }
});
reg("openssl", function (args) {
  if (args[0] === "genrsa") return { out: ["Generating RSA private key, 2048 bit long modulus", "..........+++", "writing new private key (simulated)"], err: [] };
  if (args[0] === "x509") return { out: ["notBefore=Jan  1 00:00:00 2026 GMT", "notAfter=Jan  1 00:00:00 2027 GMT"], err: [] };
  if (args[0] === "enc") return { out: ["(encrypted output written, simulated)"], err: [] };
  return { out: ["openssl: operation complete (simulated)"], err: [] };
});
reg("ssh-keygen", function (args) { return { out: ["Generating public/private rsa key pair.", "Your identification has been saved (simulated).", "Your public key has been saved (simulated)."], err: [] }; });
reg("gpg", function (args) { return { out: [`gpg: encrypted for ${args.find((a) => a.includes("@")) || "recipient"} (simulated)`], err: [] }; });

// ---------- cloud / devops ----------
reg("docker", function (args) {
  if (args[0] === "ps") return { out: ["CONTAINER ID   IMAGE     STATUS         NAMES", "a1b2c3d4e5f6   nginx     Up 2 hours     web-server"], err: [] };
  if (args[0] === "build") return { out: [`Successfully built ${fakeHash(12)}`, `Successfully tagged ${args[args.indexOf("-t") + 1] || "app:latest"}`], err: [] };
  if (args[0] === "run") return { out: [fakeHash(64)], err: [] };
  if (args[0] === "logs") return { out: ["[info] server started", "[info] listening on :8080"], err: [] };
  if (args[0] === "exec") return { out: ["root@container:/# (simulated interactive shell)"], err: [] };
  if (args[0] === "stop" || args[0] === "rm") return { out: [args[1] || "container"], err: [] };
  if (args[0] === "pull") return { out: [`Pulling from library/${(args[1] || "image").split(":")[0]}`, "Status: Downloaded newer image (simulated)"], err: [] };
  if (args[0] === "images") return { out: ["REPOSITORY   TAG      IMAGE ID       SIZE", "nginx        latest   " + fakeHash(12) + "   187MB"], err: [] };
  return { out: ["docker: command executed (simulated)"], err: [] };
});
reg("kubectl", function (args) {
  if (args[0] === "get" && args[1] === "pods") return { out: ["NAME             READY   STATUS    RESTARTS   AGE", "api-server-1     1/1     Running   0          3d"], err: [] };
  if (args[0] === "get" && args[1] === "svc") return { out: ["NAME       TYPE        CLUSTER-IP     PORT(S)", "web-app    ClusterIP   10.96.0.15     80/TCP"], err: [] };
  if (args[0] === "describe") return { out: [`Name: ${args[2] || "pod"}`, "Status: Running", "Events: <none>"], err: [] };
  if (args[0] === "scale") return { out: [`deployment.apps/${args[2]} scaled`], err: [] };
  if (args[0] === "logs") return { out: ["[info] container started", "[info] ready to accept traffic"], err: [] };
  if (args[0] === "apply") return { out: [`deployment.apps/${(positional(args)[1]||"app").split(".")[0]} configured`], err: [] };
  if (args[0] === "delete") return { out: [`pod "${args[2]}" deleted`], err: [] };
  if (args[0] === "exec") return { out: ["/ # (simulated interactive shell)"], err: [] };
  return { out: ["kubectl: command executed (simulated)"], err: [] };
});
reg("aws", function (args) {
  if (args[1] === "ls") return { out: ["2026-06-01 10:22:01   soc-reports", "2026-05-11 09:15:44   app-backups"], err: [] };
  if (args[1] === "cp" || args[1] === "sync") return { out: ["upload: complete (simulated)"], err: [] };
  if (args[0] === "ec2") return { out: [`{"Reservations": ["i-0abcd1234efgh5678 (simulated)"]}`], err: [] };
  if (args[0] === "iam") return { out: ["analyst", "svc_backup", "admin"], err: [] };
  return { out: ["aws: command executed (simulated)"], err: [] };
});
reg("gcloud", function (args) {
  if (args[1] === "instances" && args[2] === "list") return { out: ["NAME       ZONE            STATUS", "web-vm-1   us-central1-a   RUNNING"], err: [] };
  if (args[0] === "config") return { out: ["[core]", "project = fake-project-123", "account = analyst@apisecurityguide.com"], err: [] };
  if (args[1] === "login") return { out: ["Opening browser for authentication (simulated)...", "You are now logged in."], err: [] };
  return { out: ["gcloud: command executed (simulated)"], err: [] };
});
reg("az", function (args) {
  if (args[0] === "vm") return { out: ["[{\"name\": \"vm-web-1\", \"powerState\": \"VM running\"}]"], err: [] };
  if (args[0] === "group") return { out: ["[{\"name\": \"rg-production\"}]"], err: [] };
  return { out: ["az: command executed (simulated)"], err: [] };
});
reg("terraform", function (args) {
  if (args[0] === "plan") return { out: ["Plan: 3 to add, 1 to change, 0 to destroy."], err: [] };
  if (args[0] === "apply") return { out: ["Apply complete! Resources: 3 added, 1 changed, 0 destroyed."], err: [] };
  if (args[0] === "init") return { out: ["Terraform has been successfully initialized!"], err: [] };
  return { out: ["terraform: command executed (simulated)"], err: [] };
});
reg("ansible-playbook", function (args) { return { out: [`PLAY [${args[0] || "playbook"}] ****`, "TASK [Gathering Facts] ****", "ok: [webserver1]", "PLAY RECAP ****", "webserver1: ok=3 changed=1 unreachable=0 failed=0"], err: [] }; });
reg("git", function (args) {
  if (args[0] === "status") return { out: ["On branch main", "Changes not staged for commit:", "  modified:   app.py"], err: [] };
  if (args[0] === "clone") return { out: [`Cloning into '${(args[1] || "repo").split("/").pop().replace(".git", "")}'...`, "remote: done (simulated)."], err: [] };
  if (args[0] === "commit") return { out: ["[main a1b2c3d] " + (args.includes("-m") ? args[args.indexOf("-m") + 1] : "commit"), " 1 file changed, 4 insertions(+)"], err: [] };
  if (args[0] === "log") return { out: ["* a1b2c3d fix: patch auth bug", "* e4f5g6h chore: update deps"], err: [] };
  return { out: ["git: command executed (simulated)"], err: [] };
});

if (typeof module !== "undefined") { module.exports = { Terminal, HANDLERS }; }
