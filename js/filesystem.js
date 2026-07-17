// ============================================================================
// Virtual filesystem + simulated environment for the Linux Command Challenge.
// Everything here is fake/self-contained — no real network or OS calls.
// ============================================================================

function fakeLines(n, gen) {
  return Array.from({ length: n }, (_, i) => gen(i));
}

const LOG_IPS = ["192.168.1.10", "203.0.113.44", "10.0.0.5", "185.220.101.4", "198.51.100.7"];
const LOG_USERS = ["root", "deepak", "admin", "svc_backup", "guest"];

function genAuthLog() {
  const lines = [];
  for (let i = 0; i < 40; i++) {
    const ip = LOG_IPS[i % LOG_IPS.length];
    const user = LOG_USERS[i % LOG_USERS.length];
    if (i % 5 === 0) {
      lines.push(`Jul 17 0${(i % 9) + 1}:12:0${i % 6} kali sshd[10${i}]: Failed password for ${user} from ${ip} port 5${1000 + i} ssh2`);
    } else if (i % 7 === 0) {
      lines.push(`Jul 17 0${(i % 9) + 1}:15:2${i % 6} kali sudo: ${user} : COMMAND=/usr/bin/systemctl restart sshd`);
    } else {
      lines.push(`Jul 17 0${(i % 9) + 1}:1${i % 6}:0${i % 9} kali sshd[10${i}]: Accepted password for ${user} from ${ip} port 5${2000 + i} ssh2`);
    }
  }
  return lines.join("\n");
}

function genAccessLog() {
  const paths = ["/", "/login", "/api/status", "/admin", "/backup.zip", "/report.pdf", "/wp-login.php"];
  const codes = [200, 200, 200, 404, 403, 500, 301];
  const lines = [];
  for (let i = 0; i < 40; i++) {
    const ip = LOG_IPS[i % LOG_IPS.length];
    const path = paths[i % paths.length];
    const code = codes[i % codes.length];
    lines.push(`${ip} - - [17/Jul/2026:0${(i % 9) + 1}:2${i % 6}:1${i % 9} +0000] "GET ${path} HTTP/1.1" ${code} ${120 + i * 7}`);
  }
  return lines.join("\n");
}

function genSyslog() {
  const svcs = ["sshd", "cron", "systemd", "networking", "dockerd", "fail2ban"];
  const lines = [];
  for (let i = 0; i < 30; i++) {
    lines.push(`Jul 17 0${(i % 9) + 1}:0${i % 6}:1${i % 9} kali ${svcs[i % svcs.length]}[${2000 + i}]: ${i % 6 === 0 ? "ERROR: connection timeout" : "service heartbeat ok"}`);
  }
  return lines.join("\n");
}

function file(name, content, perms = "-rw-r--r--", owner = "analyst") {
  return { type: "file", name, content, perms, owner, group: owner, size: content.length, mtime: "Jul 17 09:14" };
}
function dir(name, children, perms = "drwxr-xr-x", owner = "analyst") {
  return { type: "dir", name, children, perms, owner, group: owner, size: 4096, mtime: "Jul 17 09:14" };
}

function buildFilesystem() {
  return dir("/", {
    home: dir("home", {
      analyst: dir("analyst", {
        "notes.md": file("notes.md", "# SOC Shift Notes\n- Watch 203.0.113.44, repeated failed logins\n- Ticket #4471 open\n"),
        "report.txt": file("report.txt", "Incident Report\n================\nSeverity: Medium\nHost: 192.168.1.10\nSummary: multiple failed SSH attempts detected.\n"),
        "deploy.sh": file("deploy.sh", "#!/bin/bash\necho 'deploying app...'\nsystemctl restart nginx\n", "-rwxr-xr-x", "analyst"),
        "id_rsa": file("id_rsa", "-----BEGIN OPENSSH PRIVATE KEY-----\n[REDACTED]\n-----END OPENSSH PRIVATE KEY-----\n", "-rw-------", "analyst"),
        "secrets.env": file("secrets.env", "DB_PASSWORD=hunter2\nAPI_KEY=sk-fake-key-0001\n", "-rw-------", "analyst"),
        projects: dir("projects", {
          "server.py": file("server.py", "import flask\napp = flask.Flask(__name__)\n"),
          "data.csv": file("data.csv", "id,name,score\n1,alpha,92\n2,beta,81\n"),
        }),
      }),
    }),
    var: dir("var", {
      log: dir("log", {
        "auth.log": file("auth.log", genAuthLog(), "-rw-r-----", "root"),
        "access.log": file("access.log", genAccessLog(), "-rw-r--r--", "root"),
        "syslog": file("syslog", genSyslog(), "-rw-r-----", "root"),
        "app.log": file("app.log", "INFO starting app\nINFO listening on :8080\nERROR db connection lost\nINFO reconnected\n", "-rw-r--r--", "root"),
        "cron.log": file("cron.log", "CRON[1021]: (root) CMD (backup.sh)\nCRON[1099]: (root) CMD (cleanup.sh)\n", "-rw-r--r--", "root"),
        "audit.log": file("audit.log", "type=SYSCALL msg=audit(1752700000.123): success=yes\n", "-rw-------", "root"),
      }, "drwxr-xr-x", "root"),
      www: dir("www", { html: dir("html", { "index.html": file("index.html", "<h1>It works</h1>\n") }) }, "drwxr-xr-x", "root"),
      backups: dir("backups", { "backup.tar.gz": file("backup.tar.gz", "[binary archive]", "-rw-r--r--", "root") }, "drwxr-xr-x", "root"),
    }),
    etc: dir("etc", {
      "passwd": file("passwd", "root:x:0:0:root:/root:/bin/bash\nanalyst:x:1000:1000::/home/analyst:/bin/bash\nwww-data:x:33:33::/var/www:/usr/sbin/nologin\n", "-rw-r--r--", "root"),
      "shadow": file("shadow", "[permission denied to view]", "-rw-------", "root"),
      "nginx.conf": file("nginx.conf", "server {\n  listen 80;\n  server_name apisecurityguide.com;\n}\n", "-rw-r--r--", "root"),
      "hosts": file("hosts", "127.0.0.1 localhost\n192.168.1.10 kali\n"),
      ssh: dir("ssh", { "sshd_config": file("sshd_config", "PermitRootLogin no\nPasswordAuthentication yes\n") }, "drwxr-xr-x", "root"),
    }, "drwxr-xr-x", "root"),
    tmp: dir("tmp", { scan: dir("scan", {}) }),
    opt: dir("opt", { app: dir("app", { "config.yml": file("config.yml", "debug: true\nport: 8080\n") }) }),
    srv: dir("srv", { data: dir("data", {}) }),
    root: dir("root", { tools: dir("tools", {}) }, "drwx------", "root"),
  }, "drwxr-xr-x", "root");
}

// -------------------------------------------------------------- fake "live" data used by simulated command output
const SIM_DATA = {
  processes: [
    { user: "root", pid: "1102", cpu: "0.1", mem: "0.4", cmd: "/usr/sbin/sshd -D" },
    { user: "www-data", pid: "4521", cpu: "0.3", mem: "1.2", cmd: "nginx: worker process" },
    { user: "analyst", pid: "8842", cpu: "2.1", mem: "3.4", cmd: "python3 server.py" },
    { user: "mysql", pid: "2290", cpu: "0.8", mem: "5.6", cmd: "mysqld" },
    { user: "root", pid: "990", cpu: "0.0", mem: "0.1", cmd: "cron" },
    { user: "analyst", pid: "6631", cpu: "1.4", mem: "2.0", cmd: "node app.js" },
  ],
  services: {
    sshd: "active (running)", nginx: "active (running)", docker: "active (running)",
    cron: "active (running)", "fail2ban": "active (running)", mysql: "active (running)",
    apache2: "inactive (dead)", firewalld: "active (running)", auditd: "active (running)",
    networking: "active (running)",
  },
  iptablesRules: [],
  ufw: { enabled: false, rules: [] },
};

const DNS_RECORDS = {
  A: (d) => `${d}.\t\t300\tIN\tA\t${LOG_IPS[Math.abs(hashStr(d)) % LOG_IPS.length]}`,
  MX: (d) => `${d}.\t\t300\tIN\tMX\t10 mail.${d}.`,
  TXT: (d) => `${d}.\t\t300\tIN\tTXT\t"v=spf1 include:_spf.${d} ~all"`,
  NS: (d) => `${d}.\t\t300\tIN\tNS\tns1.${d}.`,
  CNAME: (d) => `${d}.\t\t300\tIN\tCNAME\tcdn.${d}.`,
};
function hashStr(s) { let h = 0; for (const c of s) h = (h * 31 + c.charCodeAt(0)) | 0; return h; }

if (typeof module !== "undefined") {
  module.exports = { buildFilesystem, SIM_DATA, DNS_RECORDS, file, dir };
}
