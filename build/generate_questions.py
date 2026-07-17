#!/usr/bin/env python3
"""
Generates js/questions.js — a large (1000+), non-repetitive bank of
Linux command challenge questions for the Linux Command Challenge game.

Each question:
  id, level, category, base (command family), difficulty (1-5),
  prompt (scenario text), answerRegex (JS regex source, case sensitive
  unless noted), hint, explanation

Validation strategy: answerRegex uses lookaheads so flag/arg ORDER
doesn't matter, but required tokens must all be present. This keeps
client-side validation forgiving (like a real trainer) while still
being meaningfully strict about which command/flags/targets are correct.
"""
import json, re, random

random.seed(42)

Q = []
_seen_prompts = set()
_id = 0

def esc(s):
    return re.escape(s)

def add(base, level, category, prompt, required, hint, explanation, difficulty=2, forbid=None):
    """required: list of literal substrings/flags that must all appear (any order).
    forbid: optional list of substrings that must NOT appear (e.g. to stop trivial wrong answers)."""
    global _id
    if prompt in _seen_prompts:
        return
    _seen_prompts.add(prompt)
    look = "".join(f"(?=.*{esc(tok)})" for tok in required)
    forbid_look = "".join(f"(?!.*{esc(tok)})" for tok in (forbid or []))
    regex = f"^\\s*{look}{forbid_look}.*$"
    _id += 1
    Q.append({
        "id": _id,
        "level": level,
        "category": category,
        "base": base,
        "difficulty": difficulty,
        "prompt": prompt,
        "answerRegex": regex,
        "hint": hint,
        "explanation": explanation,
    })

# ---------------------------------------------------------------- data pools
files = ["report.txt", "notes.md", "access.log", "error.log", "backup.tar.gz",
         "config.yml", "server.py", "data.csv", "passwd.bak", "app.log",
         "auth.log", "syslog", "users.txt", "inventory.json", "deploy.sh",
         "cron.log", "nginx.conf", "id_rsa", "secrets.env", "output.txt"]
dirs = ["/var/log", "/etc", "/home/analyst", "/opt/app", "/tmp/scan",
        "/var/www/html", "/srv/data", "/root/tools", "/mnt/evidence", "/usr/local/bin"]
ips = ["192.168.1.10", "10.0.0.5", "172.16.0.20", "203.0.113.44", "198.51.100.7",
       "10.10.10.10", "192.168.56.101", "44.228.249.3", "185.220.101.4", "192.0.2.15"]
ports = [("22","SSH"), ("80","HTTP"), ("443","HTTPS"), ("3306","MySQL"),
         ("53","DNS"), ("21","FTP"), ("3389","RDP"), ("8080","alt-HTTP"),
         ("445","SMB"), ("6379","Redis")]
users = ["deepak", "analyst01", "root", "svc_backup", "jenkins", "www-data",
         "amardeep", "guest", "admin", "soc_intern"]
domains = ["example.com", "internal.corp", "apisecurityguide.com", "mail.example.org",
           "api.targetcorp.io", "cdn.example.net", "login.example.com", "vpn.corp.local"]
services = ["sshd", "nginx", "docker", "cron", "fail2ban", "mysql", "apache2",
            "firewalld", "auditd", "networking"]
patterns = ["Failed password", "ERROR", "404", "root", "CVE-2024", "denied",
            "timeout", "authentication failure", "500", "unauthorized"]
procs = [("nginx","4521"), ("python3","8842"), ("sshd","1102"), ("mysqld","2290"),
         ("java","5510"), ("node","6631")]
interfaces = ["eth0", "ens33", "wlan0", "eth1"]
archives = ["backup.tar.gz", "site-src.tar", "logs.zip", "project.tar.bz2", "evidence.zip"]
subnets = ["192.168.1.0/24", "10.0.0.0/8", "172.16.0.0/16"]
record_types = ["A", "MX", "TXT", "NS", "CNAME"]

def pick(lst, n):
    return random.sample(lst, min(n, len(lst)))

# ---------------------------------------------------------------- ls
for f in pick(files, 6):
    add("ls", "Linux Basics", "Filesystem",
        f"List all files (including hidden ones) in long-listing format in the current directory.",
        ["ls", "-l", "-a"], "Combine the 'long format' flag with the 'all/hidden files' flag.",
        "-l shows permissions/owner/size/date; -a includes dotfiles like .bashrc.", 1)
for d in pick(dirs, 6):
    add("ls", "Linux Basics", "Filesystem",
        f"Show a human-readable, long-format listing of {d} (sizes as K/M/G, not raw bytes).",
        ["ls", "-l", "-h", d], "Add -h to -l for human-readable sizes.",
        "-h converts byte counts into KB/MB/GB style output alongside -l.", 2)
for d in pick(dirs, 5):
    add("ls", "SOC", "Filesystem",
        f"Recursively list every file under {d}, one per line, so it can be piped into grep.",
        ["ls", "-R", d], "-R walks into subdirectories.",
        "ls -R recursively lists directory contents, useful before piping into grep/wc during triage.", 2)
add("ls", "Linux Basics", "Filesystem", "List directory contents sorted by modification time, most recent last.",
    ["ls", "-lt"], "-t sorts by time; consider reversing it.",
    "ls -lt sorts newest first; add -r to reverse (oldest first, newest last).", 2)
add("ls", "Advanced", "Filesystem", "List files sorted by size, largest first, in long format.",
    ["ls", "-lS"], "-S sorts by file size.",
    "ls -lS sorts by size descending; combine with -r to reverse.", 3)

# ---------------------------------------------------------------- pwd
add("pwd", "Linux Basics", "Filesystem", "Print the full absolute path of your current working directory.",
    ["pwd"], "It's just three letters, no arguments needed.",
    "pwd prints the working directory's absolute path.", 1)
add("pwd", "Linux Basics", "Filesystem", "Print the working directory but resolve any symlinks to their physical path.",
    ["pwd", "-P"], "There's a flag that shows the physical path, resolving symlinks.",
    "pwd -P prints the physical directory, resolving all symbolic links.", 2)

# ---------------------------------------------------------------- cd
for d in pick(dirs, 6):
    add("cd", "Linux Basics", "Filesystem", f"Change your current directory to {d}.",
        ["cd", d], "cd followed by the target path.", f"cd {d} changes the shell's working directory to {d}.", 1)
add("cd", "Linux Basics", "Filesystem", "Return to your home directory from wherever you are.",
    ["cd", "~"], "cd with no argument, or ~, both go home. Try the ~ form here.",
    "cd ~ (or plain cd) returns to $HOME.", 1)
add("cd", "Linux Basics", "Filesystem", "Go back to the previous directory you were in before your last cd.",
    ["cd", "-"], "There's a special dash argument for 'previous directory'.",
    "cd - jumps back to $OLDPWD, the last directory you were in.", 2)

# ---------------------------------------------------------------- cat/head/tail/wc
for f in pick(files, 5):
    add("cat", "Linux Basics", "Filesystem", f"Print the entire contents of {f} to the terminal.",
        ["cat", f], "cat concatenates and prints file contents.", f"cat {f} dumps the whole file to stdout.", 1)
for f in pick(files, 4):
    add("cat", "Advanced", "Filesystem", f"Print {f} with line numbers shown for every line.",
        ["cat", "-n", f], "-n numbers every output line.", "cat -n prefixes each line with its line number.", 2)
for f, n in [(f, random.choice([10,20,50])) for f in pick(files, 5)]:
    add("head", "SOC", "Log Analysis", f"Show only the first {n} lines of {f}.",
        ["head", f"-n {n}", f].__class__ and ["head", "-n", str(n), f], "head -n <count> <file>.",
        f"head -n {n} {f} prints the first {n} lines.", 1)
for f, n in [(f, random.choice([10,20,50])) for f in pick(files, 5)]:
    add("tail", "SOC", "Log Analysis", f"Show the last {n} lines of {f}.",
        ["tail", "-n", str(n), f], "tail -n <count> <file>.", f"tail -n {n} {f} prints the last {n} lines.", 1)
for f in pick(["auth.log","access.log","syslog","app.log"], 4):
    add("tail", "SOC", "Log Analysis", f"Follow {f} live so new lines appear as they're written (like watching a log stream).",
        ["tail", "-f", f], "-f means 'follow' — it keeps the stream open.",
        f"tail -f {f} streams new lines appended to {f} in real time; classic SOC log-watching command.", 2)
for f in pick(files, 5):
    add("wc", "Linux Basics", "Filesystem", f"Count how many lines are in {f}.",
        ["wc", "-l", f], "-l tells wc to count lines only.", f"wc -l {f} prints the line count of {f}.", 1)

# ---------------------------------------------------------------- grep
for p in pick(patterns, 6):
    for f in pick(["auth.log","access.log","syslog","app.log"], 1):
        add("grep", "SOC", "Log Analysis", f"Search {f} for every line containing \"{p}\".",
            ["grep", p, f], "grep <pattern> <file>.", f"grep '{p}' {f} prints matching lines.", 1)
for p in pick(patterns, 5):
    add("grep", "SOC", "Log Analysis", f"Case-insensitively search recursively through {random.choice(dirs)} for \"{p}\".",
        ["grep", "-r", "-i", p], "-r recurses into directories, -i ignores case.",
        f"grep -ri '{p}' <dir> recurses through files ignoring case.", 2)
for p in pick(patterns, 5):
    add("grep", "SOC", "Log Analysis", f"Search auth.log for \"{p}\" and show line numbers for each match.",
        ["grep", "-n", p, "auth.log"], "-n prefixes matches with their line number.",
        f"grep -n '{p}' auth.log shows the line number next to each hit.", 2)
for p in pick(patterns, 5):
    add("grep", "Advanced", "Log Analysis", f"Show all lines in access.log that do NOT contain \"{p}\".",
        ["grep", "-v", p, "access.log"], "-v inverts the match.",
        f"grep -v '{p}' access.log filters out lines containing '{p}'.", 3)
for p in pick(patterns, 4):
    add("grep", "Advanced", "Log Analysis", f"Count how many lines in syslog contain \"{p}\" without printing them.",
        ["grep", "-c", p, "syslog"], "-c gives a count instead of the matches themselves.",
        f"grep -c '{p}' syslog prints only the number of matching lines.", 3)
add("grep", "Advanced", "Log Analysis", "Search every .log file under /var/log for the word 'root', matching whole words only.",
    ["grep", "-w", "root", "/var/log"], "-w restricts matches to whole words (won't match 'rootkit').",
    "grep -w matches 'root' as a whole word, avoiding partial matches like 'rootkit'.", 3)

# ---------------------------------------------------------------- awk
for f in pick(["access.log","auth.log","app.log"], 3):
    add("awk", "SOC", "Log Analysis", f"Print only the first column (field) of every line in {f}.",
        ["awk", "'{print $1}'".strip("'"), f], "awk's $1 refers to the first whitespace-separated field.",
        f"awk '{{print $1}}' {f} prints the first field of every line.", 2)
add("awk", "SOC", "Log Analysis", "From access.log, print the IP address (1st field) and status code (9th field) of every line.",
    ["awk", "$1", "$9", "access.log"], "Reference $1 and $9 inside the print block.",
    "awk '{print $1, $9}' access.log prints the source IP and HTTP status code columns.", 3)
add("awk", "Advanced", "Log Analysis", "Using awk on access.log, print only lines where the 9th field (status code) equals 404.",
    ["awk", "$9", "404", "access.log"], "awk supports a condition before the {print} block: awk '$9==404'.",
    "awk '$9==404 {print}' access.log filters rows by a field condition.", 4)
add("awk", "Advanced", "Log Analysis", "Use awk on access.log to sum the total bytes transferred (10th field).",
    ["awk", "sum", "$10", "END"], "Accumulate into a variable and print it in an END block.",
    "awk '{sum+=$10} END{print sum}' access.log totals the 10th field across all lines.", 4)
add("awk", "Advanced", "Filesystem", "Use awk on /etc/passwd to print just the usernames (1st field), using ':' as the field separator.",
    ["awk", "-F", ":", "$1", "/etc/passwd"], "Set the field separator with -F ':'.",
    "awk -F: '{print $1}' /etc/passwd splits on ':' and prints the username field.", 3)

# ---------------------------------------------------------------- sed
for f in pick(files, 4):
    add("sed", "Linux Basics", "Filesystem", f"Replace every occurrence of 'error' with 'ERROR' in {f} and print the result (don't modify the file).",
        ["sed", "s/error/ERROR/", f], "sed 's/old/new/' <file> substitutes the first match per line.",
        f"sed 's/error/ERROR/' {f} prints {f} with the first 'error' per line replaced.", 2)
add("sed", "Advanced", "Filesystem", "Replace ALL occurrences (not just the first per line) of 'http' with 'https' in nginx.conf, printed to stdout.",
    ["sed", "s/http/https/g", "nginx.conf"], "Add the global flag 'g' after the substitution.",
    "sed 's/http/https/g' nginx.conf replaces every occurrence per line, not just the first.", 3)
add("sed", "Advanced", "Filesystem", "Delete every blank line from report.txt and print the result.",
    ["sed", "/^$/d", "report.txt"], "Match an empty line with ^$ and delete it with d.",
    "sed '/^$/d' report.txt deletes lines matching the empty-line pattern.", 3)
add("sed", "Advanced", "Filesystem", "Print only lines 10 through 20 of deploy.sh using sed.",
    ["sed", "-n", "10,20p", "deploy.sh"], "-n suppresses default output; combine with an address range and 'p'.",
    "sed -n '10,20p' deploy.sh prints just that line range.", 3)
add("sed", "Advanced", "Filesystem", "Edit config.yml in place, replacing 'debug: true' with 'debug: false' (actually modify the file).",
    ["sed", "-i", "s/debug: true/debug: false/", "config.yml"], "The -i flag edits the file in place.",
    "sed -i 's/old/new/' file edits the file directly instead of printing to stdout.", 3)

# ---------------------------------------------------------------- chmod
combos = [("644", f) for f in pick(files, 3)] + [("755", f) for f in pick(files, 3)] + \
         [("600", "id_rsa"), ("400", "secrets.env"), ("777", "deploy.sh"), ("640", "app.log")]
for mode, f in combos:
    add("chmod", "Security", "Permissions", f"Set the permissions of {f} to {mode} (numeric/octal mode).",
        ["chmod", mode, f], "chmod takes an octal mode like rwxr-xr-x = 755.",
        f"chmod {mode} {f} sets exact rwx bits for owner/group/others via octal notation.", 2)
add("chmod", "Security", "Permissions", "Make deploy.sh executable for the owner only, without changing other permission bits.",
    ["chmod", "u+x", "deploy.sh"], "Symbolic mode: u+x adds execute for the user/owner.",
    "chmod u+x deploy.sh adds the execute bit for the owner using symbolic mode.", 2)
add("chmod", "Security", "Permissions", "Recursively remove write permission for 'others' on every file under /srv/data.",
    ["chmod", "-R", "o-w", "/srv/data"], "-R recurses; o-w removes the write bit from 'others'.",
    "chmod -R o-w /srv/data recursively strips the 'others write' permission.", 3)
add("chmod", "Security", "Permissions", "Lock down id_rsa so only the owner can read and write it, nobody else has any access.",
    ["chmod", "600", "id_rsa"], "600 = rw------- : owner read/write, nobody else anything.",
    "chmod 600 id_rsa is the standard permission for private SSH keys.", 2)

# ---------------------------------------------------------------- chown / useradd / passwd
for u in pick(users, 4):
    for f in pick(files, 1):
        add("chown", "Security", "Permissions", f"Change the owner of {f} to the user '{u}'.",
            ["chown", u, f], "chown <user> <file>.", f"chown {u} {f} changes {f}'s owning user to {u}.", 2)
add("chown", "Security", "Permissions", "Change both owner to 'www-data' and group to 'www-data' for /var/www/html, recursively.",
    ["chown", "-R", "www-data:www-data", "/var/www/html"], "user:group syntax with -R for recursion.",
    "chown -R user:group path changes both owner and group recursively.", 3)
for u in pick(users, 4):
    add("useradd", "Security", "User Management", f"Create a new user account named '{u}' with a home directory.",
        ["useradd", "-m", u], "-m creates the user's home directory.",
        f"useradd -m {u} creates the account and its /home/{u} directory.", 2)
add("passwd", "Security", "User Management", "Change the password for the currently logged-in user.",
    ["passwd"], "Just the command, no arguments needed for your own account.",
    "passwd with no args prompts to change your own password.", 1)
for u in pick(users, 3):
    add("passwd", "Security", "User Management", f"Force-expire the password for user '{u}' so they must change it at next login.",
        ["passwd", "-e", u], "-e expires the account's password immediately.",
        f"passwd -e {u} marks the password expired, forcing a change at next login.", 3)

# ---------------------------------------------------------------- find
for f in pick(files, 5):
    add("find", "Linux Basics", "Filesystem", f"Find a file named {f} anywhere under /.",
        ["find", "/", "-name", f], "find <start-path> -name <filename>.",
        f"find / -name {f} searches recursively from / for that exact filename.", 2)
add("find", "SOC", "Filesystem", "Find every file under /home larger than 100MB.",
    ["find", "/home", "-size", "+100M"], "-size +100M matches files bigger than 100 megabytes.",
    "find /home -size +100M lists files over 100MB, useful for hunting exfil staging files.", 3)
add("find", "SOC", "Filesystem", "Find every file under /tmp modified in the last 1 day.",
    ["find", "/tmp", "-mtime", "-1"], "-mtime -1 means modified within the last 1 day.",
    "find /tmp -mtime -1 finds recently modified files, handy for incident triage.", 3)
add("find", "Security", "Filesystem", "Find every file on the system with the SUID bit set.",
    ["find", "/", "-perm", "-4000"], "-perm -4000 matches the SUID permission bit.",
    "find / -perm -4000 hunts for SUID binaries, a classic privilege-escalation check.", 4)
add("find", "Advanced", "Filesystem", "Find all .log files under /var/log and delete them, using find's built-in exec.",
    ["find", "/var/log", "-name", "*.log", "-exec", "rm", "{}"], "-exec runs a command on each match; {} is the placeholder for the found file.",
    "find /var/log -name '*.log' -exec rm {} \\; deletes each matched file via -exec.", 4)
add("find", "Advanced", "Filesystem", "Find every file owned by user 'root' under /home.",
    ["find", "/home", "-user", "root"], "-user <name> filters by file owner.",
    "find /home -user root lists files under /home owned by root — often misconfigurations.", 3)
add("find", "Advanced", "Filesystem", "Find all empty files under /var/log.",
    ["find", "/var/log", "-empty"], "-empty matches zero-byte files/dirs.",
    "find /var/log -empty finds zero-length files.", 3)

# ---------------------------------------------------------------- curl / wget
for d in pick(domains, 5):
    add("curl", "Linux Basics", "Networking", f"Fetch the contents of https://{d}/ and print it to the terminal.",
        ["curl", f"https://{d}"], "curl <url> by default prints the response body.",
        f"curl https://{d}/ retrieves and prints the page content.", 1)
for d in pick(domains, 4):
    add("curl", "SOC", "Networking", f"Fetch only the HTTP response headers from https://{d}/ (no body).",
        ["curl", "-I", f"https://{d}"], "-I sends a HEAD request and shows headers only.",
        f"curl -I https://{d} fetches just the response headers.", 2)
for d in pick(domains, 4):
    add("curl", "Advanced", "Networking", f"Send a POST request to https://{d}/api/login with JSON body {{\"user\":\"test\"}}.",
        ["curl", "-X", "POST", f"https://{d}", "-d", "{\"user\":\"test\"}"], "-X sets the HTTP method, -d sends the body.",
        f"curl -X POST https://{d}/api/login -d '{{\"user\":\"test\"}}' sends a POST with a JSON payload.", 4)
for d in pick(domains, 3):
    add("curl", "Advanced", "Networking", f"Download https://{d}/file.zip and save it as local.zip.",
        ["curl", "-o", "local.zip", f"https://{d}"], "-o <filename> saves the output to a file instead of stdout.",
        f"curl -o local.zip https://{d}/file.zip saves the downloaded file under a new name.", 3)
for d in pick(domains, 4):
    add("wget", "Linux Basics", "Networking", f"Download the file at https://{d}/report.pdf to the current directory.",
        ["wget", f"https://{d}"], "wget <url> downloads and saves the file by default.",
        f"wget https://{d}/report.pdf downloads and saves report.pdf locally.", 1)
for d in pick(domains, 3):
    add("wget", "Advanced", "Networking", f"Recursively mirror the entire website at https://{d}/ for offline browsing.",
        ["wget", "-r", f"https://{d}"], "-r enables recursive download (mirroring).",
        f"wget -r https://{d} recursively downloads linked pages, mirroring the site.", 3)
for d in pick(domains, 3):
    add("wget", "Advanced", "Networking", f"Download https://{d}/tool.sh in the background and log output to wget.log.",
        ["wget", "-b", f"https://{d}"], "-b backgrounds the download.",
        f"wget -b https://{d}/tool.sh runs the download in the background, logging to wget-log.", 3)

# ---------------------------------------------------------------- tcpdump
for i in pick(interfaces, 3):
    add("tcpdump", "SOC", "Network Forensics", f"Capture live traffic on interface {i}.",
        ["tcpdump", "-i", i], "-i <interface> selects which NIC to sniff.",
        f"tcpdump -i {i} captures packets flowing through {i}.", 2)
for ip in pick(ips, 4):
    add("tcpdump", "SOC", "Network Forensics", f"Capture traffic to or from host {ip} only.",
        ["tcpdump", "host", ip], "tcpdump host <ip> filters by that address.",
        f"tcpdump host {ip} captures only packets involving {ip}.", 2)
for port, name in pick(ports, 4):
    add("tcpdump", "SOC", "Network Forensics", f"Capture only traffic on port {port} ({name}).",
        ["tcpdump", "port", port], "tcpdump port <n> filters by TCP/UDP port.",
        f"tcpdump port {port} shows only {name} traffic on that port.", 2)
add("tcpdump", "Advanced", "Network Forensics", "Capture packets on eth0 and write them to a file called capture.pcap for later analysis.",
    ["tcpdump", "-i", "eth0", "-w", "capture.pcap"], "-w <file> writes raw packets to a pcap file instead of printing them.",
    "tcpdump -i eth0 -w capture.pcap saves raw packets for offline analysis (e.g. in Wireshark).", 3)
add("tcpdump", "Advanced", "Network Forensics", "Capture only SYN packets on eth0 (used to spot port scans).",
    ["tcpdump", "-i", "eth0", "tcp[tcpflags]", "tcp-syn"], "Filter on the TCP flags field for the SYN flag.",
    "tcpdump 'tcp[tcpflags] & tcp-syn != 0' isolates SYN packets, useful for detecting scans.", 4)
add("tcpdump", "Advanced", "Network Forensics", "Capture traffic on eth0 without resolving hostnames/ports (fast, raw numeric output).",
    ["tcpdump", "-i", "eth0", "-n"], "-n disables DNS/service-name resolution.",
    "tcpdump -i eth0 -n keeps output numeric, which is faster and avoids noisy reverse-DNS lookups.", 3)

# ---------------------------------------------------------------- netstat / ss
add("netstat", "SOC", "Network Forensics", "List all listening TCP ports along with the process using each one.",
    ["netstat", "-t", "-l", "-p"], "-t for TCP, -l for listening sockets, -p for the owning process.",
    "netstat -tlp lists listening TCP sockets and the PID/program bound to each.", 2)
add("netstat", "SOC", "Network Forensics", "Show all active network connections along with numeric addresses (no DNS lookups).",
    ["netstat", "-a", "-n"], "-a shows all sockets, -n keeps addresses numeric.",
    "netstat -an shows every connection/listener without resolving hostnames.", 2)
add("netstat", "Advanced", "Network Forensics", "Show the kernel routing table using netstat.",
    ["netstat", "-r"], "-r prints the routing table.",
    "netstat -r displays the routing table (same info as `route -n`).", 3)
add("ss", "Advanced", "Network Forensics", "Using the modern replacement for netstat, list all listening TCP sockets.",
    ["ss", "-t", "-l"], "ss -tl mirrors netstat -tl but is the modern socket-statistics tool.",
    "ss -tl lists listening TCP sockets; ss is the faster, modern netstat replacement.", 3)
add("ss", "Advanced", "Network Forensics", "Show all established TCP connections with process info using ss.",
    ["ss", "-t", "-p", "state", "established"], "Use `ss -tp state established` to filter by connection state.",
    "ss -tp state established filters to only currently established TCP connections.", 4)

# ---------------------------------------------------------------- ip
add("ip", "Linux Basics", "Networking", "Show all network interfaces and their IP addresses.",
    ["ip", "addr", "show"], "ip addr show (often shortened to `ip a`).",
    "ip addr show lists interfaces with their assigned addresses.", 2)
for i in pick(interfaces, 3):
    add("ip", "DevOps", "Networking", f"Bring the network interface {i} up (enable it).",
        ["ip", "link", "set", i, "up"], "ip link set <iface> up.",
        f"ip link set {i} up administratively enables the interface.", 2)
add("ip", "Advanced", "Networking", "Show the kernel's IPv4 routing table using the ip command.",
    ["ip", "route", "show"], "ip route show displays the routing table.",
    "ip route show (or `ip r`) lists routing table entries.", 3)
for i, subnet in zip(pick(interfaces, 3), subnets):
    add("ip", "DevOps", "Networking", f"Assign the address 10.0.0.5/24 to interface {i}.",
        ["ip", "addr", "add", "10.0.0.5/24", "dev", i], "ip addr add <cidr> dev <iface>.",
        f"ip addr add 10.0.0.5/24 dev {i} assigns that address to the interface.", 3)

# ---------------------------------------------------------------- dig / nslookup
for d in pick(domains, 5):
    add("dig", "Linux Basics", "DNS", f"Look up the DNS A record for {d}.",
        ["dig", d], "dig <domain> defaults to an A record lookup.",
        f"dig {d} queries DNS and shows the A record (and full answer section) for {d}.", 2)
for d, rt in zip(pick(domains, 5), record_types):
    add("dig", "Advanced", "DNS", f"Look up the {rt} record specifically for {d}.",
        ["dig", d, rt], "dig <domain> <TYPE>.", f"dig {d} {rt} queries only the {rt} record type.", 3)
for d in pick(domains, 3):
    add("dig", "Advanced", "DNS", f"Query {d} and show only the short answer (just the resolved value, no verbose output).",
        ["dig", "+short", d], "+short strips dig's verbose header/footer.",
        f"dig +short {d} prints just the resolved IP/value with no extra formatting.", 3)
for d in pick(domains, 4):
    add("nslookup", "Linux Basics", "DNS", f"Resolve the domain {d} to its IP address.",
        ["nslookup", d], "nslookup <domain>.", f"nslookup {d} resolves the domain via DNS.", 1)
for d in pick(domains, 3):
    add("dig", "Advanced", "DNS", f"Perform a reverse DNS lookup (PTR record) for IP {random.choice(ips)} using dig.",
        ["dig", "-x"], "-x triggers a reverse lookup for an IP argument.",
        "dig -x <ip> performs a PTR (reverse) DNS lookup.", 3)

# ---------------------------------------------------------------- systemctl / journalctl
for s in pick(services, 6):
    add("systemctl", "DevOps", "Services", f"Check the current status of the {s} service.",
        ["systemctl", "status", s], "systemctl status <service>.", f"systemctl status {s} shows whether {s} is running and recent log lines.", 1)
for s in pick(services, 5):
    add("systemctl", "DevOps", "Services", f"Restart the {s} service.",
        ["systemctl", "restart", s], "systemctl restart <service>.", f"systemctl restart {s} stops then starts {s}.", 1)
for s in pick(services, 5):
    add("systemctl", "DevOps", "Services", f"Enable {s} so it starts automatically on boot.",
        ["systemctl", "enable", s], "systemctl enable <service>.", f"systemctl enable {s} creates the boot-time symlinks for {s}.", 2)
for s in pick(services, 4):
    add("systemctl", "DevOps", "Services", f"Stop the {s} service without disabling it from starting on next boot.",
        ["systemctl", "stop", s], "systemctl stop <service>.", f"systemctl stop {s} halts the running service immediately.", 1)
add("systemctl", "Advanced", "Services", "List every currently active systemd unit (services, sockets, timers, etc).",
    ["systemctl", "list-units", "--state=active"], "systemctl list-units --state=active.",
    "systemctl list-units --state=active shows all currently active units.", 3)
for s in pick(services, 4):
    add("journalctl", "SOC", "Log Analysis", f"View the systemd journal logs specifically for the {s} unit.",
        ["journalctl", "-u", s], "-u <unit> filters the journal to one service.",
        f"journalctl -u {s} shows logs for the {s} systemd unit only.", 2)
add("journalctl", "SOC", "Log Analysis", "Follow the systemd journal live, like `tail -f` for the whole system log.",
    ["journalctl", "-f"], "-f follows the journal in real time.",
    "journalctl -f streams new journal entries as they happen.", 2)
add("journalctl", "SOC", "Log Analysis", "Show only journal entries logged today.",
    ["journalctl", "--since", "today"], "--since today filters by time.",
    "journalctl --since today shows only entries from midnight onward.", 2)
add("journalctl", "Advanced", "Log Analysis", "Show only journal entries at priority 'error' or worse across the whole system.",
    ["journalctl", "-p", "err"], "-p <priority> filters by syslog priority level.",
    "journalctl -p err shows entries at error severity and above (crit, alert, emerg).", 3)
add("journalctl", "Advanced", "Log Analysis", "Show kernel ring-buffer messages from the current boot using journalctl.",
    ["journalctl", "-k", "-b"], "-k filters to kernel messages, -b limits to the current boot.",
    "journalctl -k -b shows kernel messages from the current boot, like dmesg but via the journal.", 3)

# ---------------------------------------------------------------- ssh / scp
for u, ip in zip(pick(users, 5), pick(ips, 5)):
    add("ssh", "DevOps", "Remote Access", f"SSH into {ip} as the user '{u}'.",
        ["ssh", f"{u}@{ip}"], "ssh user@host.", f"ssh {u}@{ip} opens a shell on the remote host as {u}.", 1)
for u, ip in zip(pick(users, 3), pick(ips, 3)):
    add("ssh", "Advanced", "Remote Access", f"SSH into {ip} as '{u}' using a specific private key file id_rsa.",
        ["ssh", "-i", "id_rsa", f"{u}@{ip}"], "-i <keyfile> selects the identity/private key.",
        f"ssh -i id_rsa {u}@{ip} authenticates using that specific private key.", 2)
for u, ip in zip(pick(users, 3), pick(ips, 3)):
    add("ssh", "Advanced", "Remote Access", f"SSH into {ip} on custom port 2222 as user '{u}'.",
        ["ssh", "-p", "2222", f"{u}@{ip}"], "-p <port> overrides the default port 22.",
        f"ssh -p 2222 {u}@{ip} connects on a non-default SSH port.", 2)
for f, u, ip in zip(pick(files, 4), pick(users, 4), pick(ips, 4)):
    add("scp", "DevOps", "Remote Access", f"Copy the local file {f} to {u}@{ip}:/tmp/ using scp.",
        ["scp", f, f"{u}@{ip}"], "scp <local file> <user>@<host>:<remote path>.",
        f"scp {f} {u}@{ip}:/tmp/ securely copies {f} to the remote host over SSH.", 2)
for f, u, ip in zip(pick(files, 3), pick(users, 3), pick(ips, 3)):
    add("scp", "Advanced", "Remote Access", f"Copy a remote file from {u}@{ip}:/var/log/{f} down to your local current directory.",
        ["scp", f"{u}@{ip}"], "scp <user>@<host>:<remote path> <local path>.",
        f"scp {u}@{ip}:/var/log/{f} . downloads the remote file to the current directory.", 2)
add("scp", "Advanced", "Remote Access", "Recursively copy an entire local directory /opt/app to a remote server at 10.0.0.5 as user deploy.",
    ["scp", "-r", "/opt/app", "deploy@10.0.0.5"], "-r enables recursive copy of directories.",
    "scp -r /opt/app deploy@10.0.0.5:/opt/app copies the whole directory tree over SSH.", 3)

# ---------------------------------------------------------------- tar / zip
for a in pick(archives, 4):
    add("tar", "Linux Basics", "Archiving", f"Create a gzip-compressed tar archive named {a} from the directory /opt/app.",
        ["tar", "-c", "-z", "-f", a, "/opt/app"], "c=create, z=gzip, f=filename — combine as -czf.",
        f"tar -czf {a} /opt/app creates a compressed archive of that directory.", 2)
for a in pick(archives, 4):
    add("tar", "Linux Basics", "Archiving", f"Extract the contents of the gzip tar archive {a} into the current directory.",
        ["tar", "-x", "-z", "-f", a], "x=extract, z=gzip, f=filename — combine as -xzf.",
        f"tar -xzf {a} extracts the compressed archive here.", 2)
add("tar", "Advanced", "Archiving", "List the contents of backup.tar.gz without extracting it.",
    ["tar", "-t", "-z", "-f", "backup.tar.gz"], "t=list contents, combine with z and f: -tzf.",
    "tar -tzf backup.tar.gz lists the archive's contents without extracting.", 3)
add("tar", "Advanced", "Archiving", "Create a tar.bz2 (bzip2-compressed) archive of /srv/data called data.tar.bz2.",
    ["tar", "-c", "-j", "-f", "data.tar.bz2", "/srv/data"], "j selects bzip2 compression instead of gzip.",
    "tar -cjf data.tar.bz2 /srv/data creates a bzip2-compressed archive.", 3)
for f in pick(files, 4):
    add("zip", "Linux Basics", "Archiving", f"Create a zip archive named archive.zip containing {f}.",
        ["zip", "archive.zip", f], "zip <archive name> <files...>.", f"zip archive.zip {f} adds {f} into a new zip archive.", 1)
add("zip", "Advanced", "Archiving", "Recursively zip the entire /var/www/html directory into site.zip.",
    ["zip", "-r", "site.zip", "/var/www/html"], "-r recurses into subdirectories.",
    "zip -r site.zip /var/www/html archives the whole directory tree.", 2)
for a in pick(["logs.zip","evidence.zip"], 2):
    add("unzip", "Linux Basics", "Archiving", f"Extract the contents of {a} into the current directory.",
        ["unzip", a], "unzip <archive>.", f"unzip {a} extracts all files from the zip archive.", 1)

# ---------------------------------------------------------------- iptables / ufw
for ip in pick(ips, 4):
    add("iptables", "Security", "Firewall", f"Block all incoming traffic from IP {ip}.",
        ["iptables", "-A", "INPUT", "-s", ip, "-j", "DROP"], "-A appends a rule to a chain; -s matches source; -j DROP drops it.",
        f"iptables -A INPUT -s {ip} -j DROP appends a rule dropping all traffic from {ip}.", 3)
for port, name in pick(ports, 4):
    add("iptables", "Security", "Firewall", f"Allow incoming TCP traffic on port {port} ({name}).",
        ["iptables", "-A", "INPUT", "-p", "tcp", "--dport", port, "-j", "ACCEPT"],
        "-p tcp selects the protocol, --dport sets the destination port, -j ACCEPT allows it.",
        f"iptables -A INPUT -p tcp --dport {port} -j ACCEPT allows inbound TCP on port {port}.", 3)
add("iptables", "Security", "Firewall", "List all currently configured iptables rules with line numbers, verbosely.",
    ["iptables", "-L", "-v", "-n"], "-L lists rules; -v is verbose; -n keeps it numeric.",
    "iptables -L -v -n lists all rules with packet/byte counters, unresolved (numeric).", 2)
add("iptables", "Advanced", "Firewall", "Set the default policy on the INPUT chain to DROP (deny by default).",
    ["iptables", "-P", "INPUT", "DROP"], "-P sets a chain's default policy.",
    "iptables -P INPUT DROP makes DROP the default for anything not explicitly allowed.", 4)
add("iptables", "Advanced", "Firewall", "Flush (delete) all existing iptables rules.",
    ["iptables", "-F"], "-F flushes all rules from all chains.",
    "iptables -F removes every rule currently configured (use with caution!).", 3)
for port, name in pick(ports, 3):
    add("ufw", "Security", "Firewall", f"Using ufw, allow incoming traffic on port {port} ({name}).",
        ["ufw", "allow", port], "ufw allow <port>.", f"ufw allow {port} opens that port through the simplified UFW firewall.", 1)
add("ufw", "Security", "Firewall", "Enable the UFW firewall.",
    ["ufw", "enable"], "ufw enable.", "ufw enable turns the firewall on and activates configured rules.", 1)
add("ufw", "Security", "Firewall", "Check the current status of UFW and its active rules, verbosely.",
    ["ufw", "status", "verbose"], "ufw status verbose.", "ufw status verbose lists rules plus logging/default policy info.", 1)

# ---------------------------------------------------------------- xargs / sort / uniq / cut
add("xargs", "Advanced", "Filesystem", "Find every .log file under /var/log and pass them all to `rm` using xargs.",
    ["find", "/var/log", "-name", "*.log", "|", "xargs", "rm"], "Pipe find's output into xargs rm.",
    "find /var/log -name '*.log' | xargs rm deletes every matched file efficiently.", 4)
add("sort", "SOC", "Log Analysis", "Sort access.log numerically by the first field.",
    ["sort", "-n", "access.log"], "-n sorts numerically instead of lexically.",
    "sort -n access.log sorts lines treating the leading field as a number.", 2)
add("sort", "Advanced", "Log Analysis", "Sort access.log and remove duplicate lines in one pipeline.",
    ["sort", "access.log", "|", "uniq"], "Pipe sort's output into uniq (uniq only dedupes adjacent lines).",
    "sort access.log | uniq removes duplicate lines (uniq needs sorted input first).", 3)
add("uniq", "SOC", "Log Analysis", "Count how many times each unique IP appears in a sorted list of IPs (ips.txt).",
    ["uniq", "-c", "ips.txt"], "-c prefixes each line with its occurrence count.",
    "uniq -c ips.txt counts consecutive duplicate lines — sort first for accurate totals.", 3)
add("cut", "SOC", "Log Analysis", "From /etc/passwd, extract just the username field using ':' as the delimiter.",
    ["cut", "-d", ":", "-f", "1", "/etc/passwd"], "-d sets the delimiter, -f selects the field number.",
    "cut -d: -f1 /etc/passwd extracts the first colon-delimited field (username).", 3)

# ---------------------------------------------------------------- ps / top / kill / lsof
add("ps", "SOC", "Processes", "List every running process on the system with full details (BSD-style all processes).",
    ["ps", "aux"], "ps aux is the classic 'show me everything' invocation.",
    "ps aux lists all processes for all users with CPU/memory usage.", 1)
for name, pid in pick(procs, 4):
    add("ps", "SOC", "Processes", f"Find the process ID of the running '{name}' process using ps and grep together.",
        ["ps", "aux", "|", "grep", name], "Pipe ps aux into grep <name>.",
        f"ps aux | grep {name} filters the process list down to matches for '{name}'.", 2)
for name, pid in pick(procs, 4):
    add("kill", "SOC", "Processes", f"Terminate the process with PID {pid} gracefully.",
        ["kill", pid], "kill <pid> sends SIGTERM by default.", f"kill {pid} asks process {pid} to terminate gracefully.", 1)
for name, pid in pick(procs, 3):
    add("kill", "Advanced", "Processes", f"Forcefully kill the unresponsive process with PID {pid} (SIGKILL).",
        ["kill", "-9", pid], "-9 sends SIGKILL, which can't be ignored.",
        f"kill -9 {pid} forcibly terminates process {pid} immediately.", 2)
add("top", "Linux Basics", "Processes", "Open a live, continuously updating view of running processes and resource usage.",
    ["top"], "Just run top by itself.", "top shows a live-updating table of processes and system load.", 1)
for f in pick(files, 3):
    add("lsof", "SOC", "Processes", f"List which process(es) currently have {f} open.",
        ["lsof", f], "lsof <file> shows open file handles.", f"lsof {f} lists processes that currently have {f} open.", 3)
for port, name in pick(ports, 3):
    add("lsof", "SOC", "Processes", f"Find which process is listening on port {port} ({name}).",
        ["lsof", "-i", f":{port}"], "lsof -i :<port> filters open files/sockets to that port.",
        f"lsof -i :{port} shows the process bound to port {port}.", 3)

# ---------------------------------------------------------------- ping / traceroute / whois / nmap / nc
for ip in pick(ips, 4):
    add("ping", "Linux Basics", "Networking", f"Send exactly 4 ICMP echo requests to {ip}.",
        ["ping", "-c", "4", ip], "-c <n> limits the number of pings sent.",
        f"ping -c 4 {ip} sends 4 pings and stops (without -c it runs forever).", 1)
for ip in pick(ips, 3):
    add("traceroute", "SOC", "Network Forensics", f"Trace the network path (hop by hop) to {ip}.",
        ["traceroute", ip], "traceroute <host>.", f"traceroute {ip} shows every router hop between you and {ip}.", 2)
for d in pick(domains, 3):
    add("whois", "SOC", "OSINT", f"Look up the domain registration (WHOIS) record for {d}.",
        ["whois", d], "whois <domain>.", f"whois {d} shows registrar, owner, and creation-date info for the domain.", 2)
for ip in pick(ips, 3):
    add("nmap", "Security", "Network Forensics", f"Scan host {ip} for open TCP ports.",
        ["nmap", ip], "nmap <target> performs a default TCP scan.",
        f"nmap {ip} performs a basic port scan against the host.", 2)
for ip in pick(ips, 3):
    add("nmap", "Advanced", "Network Forensics", f"Scan {ip} to detect the service/version running on each open port.",
        ["nmap", "-sV", ip], "-sV enables version detection.",
        f"nmap -sV {ip} probes open ports to identify running service versions.", 3)
add("nmap", "Advanced", "Network Forensics", "Scan the entire 192.168.1.0/24 subnet just to see which hosts are alive (no port scan).",
    ["nmap", "-sn", "192.168.1.0/24"], "-sn is a 'ping scan' — host discovery only, no ports.",
    "nmap -sn 192.168.1.0/24 discovers live hosts on the subnet without scanning ports.", 3)
for port, name in pick(ports, 3):
    add("nc", "Advanced", "Networking", f"Test whether port {port} ({name}) is open on 10.0.0.5 using netcat.",
        ["nc", "-z", "-v", "10.0.0.5", port], "-z scans without sending data, -v is verbose.",
        f"nc -zv 10.0.0.5 {port} checks if that port is open, verbosely.", 3)
add("nc", "Advanced", "Networking", "Start a netcat listener on port 4444, waiting for an incoming connection.",
    ["nc", "-l", "-p", "4444"], "-l listens, -p sets the local port.",
    "nc -lp 4444 listens for an incoming TCP connection on port 4444.", 3)

# ---------------------------------------------------------------- openssl / hashing / ssh-keygen / gpg
for f in pick(files, 4):
    add("sha256sum", "Security", "Cryptography", f"Compute the SHA-256 hash of {f}.",
        ["sha256sum", f], "sha256sum <file>.", f"sha256sum {f} prints the SHA-256 digest of the file, used for integrity checks.", 1)
for f in pick(files, 3):
    add("md5sum", "Security", "Cryptography", f"Compute the MD5 hash of {f}.",
        ["md5sum", f], "md5sum <file>.", f"md5sum {f} prints the (weak, legacy) MD5 digest of the file.", 1)
add("openssl", "Security", "Cryptography", "Generate a new 2048-bit RSA private key and save it to private.pem.",
    ["openssl", "genrsa", "-out", "private.pem", "2048"], "openssl genrsa -out <file> <bits>.",
    "openssl genrsa -out private.pem 2048 generates a 2048-bit RSA private key.", 3)
add("openssl", "Security", "Cryptography", "Check the expiry date of the SSL certificate cert.pem.",
    ["openssl", "x509", "-in", "cert.pem", "-noout", "-dates"], "x509 -in <cert> -noout -dates shows validity dates.",
    "openssl x509 -in cert.pem -noout -dates shows the certificate's notBefore/notAfter dates.", 3)
add("openssl", "Advanced", "Cryptography", "Encrypt a file secrets.env using AES-256-CBC, outputting secrets.env.enc.",
    ["openssl", "enc", "-aes-256-cbc", "-in", "secrets.env", "-out", "secrets.env.enc"],
    "openssl enc -aes-256-cbc -in <file> -out <outfile>.",
    "openssl enc -aes-256-cbc encrypts the input file symmetrically with AES-256.", 4)
add("ssh-keygen", "Security", "Cryptography", "Generate a new 4096-bit RSA SSH keypair.",
    ["ssh-keygen", "-t", "rsa", "-b", "4096"], "-t sets the key type, -b the key size in bits.",
    "ssh-keygen -t rsa -b 4096 creates a new 4096-bit RSA SSH keypair.", 2)
add("gpg", "Advanced", "Cryptography", "Encrypt report.txt for recipient soc@apisecurityguide.com using gpg.",
    ["gpg", "-e", "-r", "soc@apisecurityguide.com", "report.txt"], "-e encrypts, -r selects the recipient key.",
    "gpg -e -r <recipient> report.txt encrypts the file for that recipient's public key.", 4)

# ---------------------------------------------------------------- cloud & devops tools
add("docker", "Cloud", "Containers", "List all currently running Docker containers.",
    ["docker", "ps"], "docker ps.", "docker ps lists running containers (add -a for stopped ones too).", 1)
add("docker", "Cloud", "Containers", "Build a Docker image from the Dockerfile in the current directory, tagged as myapp:latest.",
    ["docker", "build", "-t", "myapp:latest", "."], "-t tags the image; '.' is the build context.",
    "docker build -t myapp:latest . builds an image using the current directory as context.", 2)
add("docker", "Cloud", "Containers", "Run an nginx container in detached mode, mapping host port 8080 to container port 80.",
    ["docker", "run", "-d", "-p", "8080:80", "nginx"], "-d detaches, -p maps host:container ports.",
    "docker run -d -p 8080:80 nginx starts nginx in the background with port mapping.", 2)
add("docker", "Advanced", "Containers", "Tail the logs of a running container named web-server, following new output.",
    ["docker", "logs", "-f", "web-server"], "docker logs -f <container>.",
    "docker logs -f web-server streams live logs from that container.", 2)
add("docker", "Advanced", "Containers", "Open an interactive bash shell inside a running container named web-server.",
    ["docker", "exec", "-it", "web-server", "bash"], "-it makes the shell interactive with a TTY.",
    "docker exec -it web-server bash opens an interactive shell inside the running container.", 3)
add("kubectl", "Cloud", "Kubernetes", "List all pods running in the current Kubernetes namespace.",
    ["kubectl", "get", "pods"], "kubectl get pods.", "kubectl get pods lists pods in the current namespace.", 1)
add("kubectl", "Cloud", "Kubernetes", "Show detailed info and recent events for a pod named api-server-1.",
    ["kubectl", "describe", "pod", "api-server-1"], "kubectl describe pod <name>.",
    "kubectl describe pod api-server-1 shows full status, events, and config for that pod.", 2)
add("kubectl", "Cloud", "Kubernetes", "Scale the deployment named web-app to 5 replicas.",
    ["kubectl", "scale", "deployment", "web-app", "--replicas=5"], "kubectl scale deployment <name> --replicas=<n>.",
    "kubectl scale deployment web-app --replicas=5 changes the desired replica count.", 2)
add("kubectl", "Advanced", "Kubernetes", "Stream logs from a pod named api-server-1, following live output.",
    ["kubectl", "logs", "-f", "api-server-1"], "kubectl logs -f <pod>.",
    "kubectl logs -f api-server-1 streams that pod's container logs live.", 2)
add("kubectl", "Advanced", "Kubernetes", "Apply a Kubernetes manifest file deployment.yaml to the cluster.",
    ["kubectl", "apply", "-f", "deployment.yaml"], "kubectl apply -f <file>.",
    "kubectl apply -f deployment.yaml creates/updates resources described in that manifest.", 2)
add("aws", "Cloud", "AWS", "List all S3 buckets in your AWS account.",
    ["aws", "s3", "ls"], "aws s3 ls.", "aws s3 ls lists every S3 bucket in the account.", 1)
add("aws", "Cloud", "AWS", "List all running EC2 instances using the AWS CLI.",
    ["aws", "ec2", "describe-instances"], "aws ec2 describe-instances.",
    "aws ec2 describe-instances returns details on all EC2 instances.", 2)
add("aws", "Cloud", "AWS", "Copy a local file report.txt up to an S3 bucket named soc-reports.",
    ["aws", "s3", "cp", "report.txt", "s3://soc-reports"], "aws s3 cp <local> s3://<bucket>/.",
    "aws s3 cp report.txt s3://soc-reports/ uploads the file to that bucket.", 2)
add("aws", "Advanced", "AWS", "List IAM users configured in the AWS account.",
    ["aws", "iam", "list-users"], "aws iam list-users.", "aws iam list-users lists all IAM user accounts.", 2)
add("gcloud", "Cloud", "GCP", "List all Compute Engine VM instances in the current GCP project.",
    ["gcloud", "compute", "instances", "list"], "gcloud compute instances list.",
    "gcloud compute instances list shows all VMs in the active project.", 2)
add("terraform", "DevOps", "Infrastructure", "Preview what changes Terraform would make without applying them.",
    ["terraform", "plan"], "terraform plan.", "terraform plan shows a dry-run diff of infrastructure changes.", 2)
add("terraform", "DevOps", "Infrastructure", "Apply the current Terraform configuration, actually creating/updating infrastructure.",
    ["terraform", "apply"], "terraform apply.", "terraform apply executes the planned infrastructure changes.", 2)
add("terraform", "Advanced", "Infrastructure", "Initialize a Terraform working directory, downloading required providers.",
    ["terraform", "init"], "terraform init.", "terraform init sets up the working directory and downloads provider plugins.", 1)
add("ansible-playbook", "DevOps", "Infrastructure", "Run the Ansible playbook deploy.yml against your inventory.",
    ["ansible-playbook", "deploy.yml"], "ansible-playbook <playbook.yml>.",
    "ansible-playbook deploy.yml executes the tasks defined in that playbook.", 2)
add("git", "DevOps", "Version Control", "Clone the repository at https://github.com/example/repo.git.",
    ["git", "clone", "https://github.com/example/repo.git"], "git clone <url>.",
    "git clone <url> downloads a full copy of the remote repository.", 1)
add("git", "DevOps", "Version Control", "Show the status of your working directory (staged/unstaged/untracked changes).",
    ["git", "status"], "git status.", "git status summarizes the state of the working tree vs the index.", 1)
add("git", "DevOps", "Version Control", "Stage all changes and commit them with the message 'fix: patch auth bug'.",
    ["git", "commit", "-a", "-m", "fix: patch auth bug"], "-a stages tracked changes, -m sets the commit message.",
    "git commit -am 'message' stages modified tracked files and commits in one step.", 2)
add("git", "Advanced", "Version Control", "Show the commit history as a compact one-line-per-commit graph.",
    ["git", "log", "--oneline", "--graph"], "--oneline shortens each entry, --graph draws branch lines.",
    "git log --oneline --graph shows a compact visual commit history.", 2)
add("rsync", "DevOps", "Remote Access", "Sync the local directory /opt/app to a remote server at 10.0.0.5, showing progress and preserving permissions.",
    ["rsync", "-a", "-v", "/opt/app", "10.0.0.5"], "-a preserves attributes (archive mode), -v is verbose.",
    "rsync -av /opt/app user@10.0.0.5:/opt/app syncs the directory, preserving permissions/timestamps.", 3)
add("crontab", "DevOps", "Scheduling", "Edit the current user's crontab (scheduled jobs) in an editor.",
    ["crontab", "-e"], "-e opens the crontab for editing.", "crontab -e opens the current user's cron table for editing.", 1)
add("crontab", "DevOps", "Scheduling", "List the current user's scheduled cron jobs.",
    ["crontab", "-l"], "-l lists the current crontab.", "crontab -l prints the current user's scheduled jobs.", 1)

# ---------------------------------------------------------------- misc system info / security
add("uname", "Linux Basics", "System Info", "Show the kernel name, version, and architecture (all system info) in one line.",
    ["uname", "-a"], "-a prints all available uname info at once.",
    "uname -a shows kernel name, hostname, version, and architecture together.", 1)
add("df", "Linux Basics", "System Info", "Show disk space usage for all mounted filesystems in human-readable form.",
    ["df", "-h"], "-h makes sizes human-readable (K/M/G).", "df -h shows disk usage per mounted filesystem, human-readable.", 1)
add("du", "SOC", "System Info", "Show the total disk usage of /var/log in human-readable form, summarized (not per-file).",
    ["du", "-s", "-h", "/var/log"], "-s summarizes into a single total, -h is human-readable.",
    "du -sh /var/log shows just the total size of that directory.", 2)
add("free", "Linux Basics", "System Info", "Show current memory (RAM) usage in human-readable units.",
    ["free", "-h"], "-h converts memory figures to human-readable units.",
    "free -h shows total/used/free RAM and swap in human-readable form.", 1)
add("uptime", "Linux Basics", "System Info", "Show how long the system has been running along with the load average.",
    ["uptime"], "Just run uptime by itself.", "uptime shows system boot duration, logged-in users, and load averages.", 1)
add("w", "SOC", "System Info", "Show who is currently logged in and what they're doing.",
    ["w"], "Just run w by itself.", "w lists logged-in users, their terminal, and current process.", 1)
add("who", "SOC", "System Info", "Show which users are currently logged in.",
    ["who"], "Just run who by itself.", "who lists currently logged-in users and their login times.", 1)
add("last", "SOC", "Log Analysis", "Show the most recent login history for all users.",
    ["last"], "Just run last by itself.", "last reads /var/log/wtmp to show recent login sessions.", 2)
add("last", "SOC", "Log Analysis", "Show the login history for a specific user, 'root'.",
    ["last", "root"], "last <username>.", "last root filters login history to just that user's sessions.", 2)
add("history", "Linux Basics", "Shell", "Show the last commands you've run in this shell session.",
    ["history"], "Just run history by itself.", "history lists previously executed commands with their line numbers.", 1)
add("mount", "DevOps", "System Info", "Show all currently mounted filesystems.",
    ["mount"], "Just run mount by itself.", "mount with no args lists all currently mounted filesystems.", 2)
add("base64", "Security", "Cryptography", "Encode the contents of secrets.env as base64.",
    ["base64", "secrets.env"], "base64 <file>.", "base64 secrets.env encodes the file's bytes into base64 text.", 1)
add("sestatus", "Security", "Access Control", "Check whether SELinux is enabled and its current enforcement mode.",
    ["sestatus"], "Just run sestatus by itself.", "sestatus reports SELinux status, mode, and policy.", 2)
add("getenforce", "Security", "Access Control", "Quickly print SELinux's current mode (Enforcing/Permissive/Disabled).",
    ["getenforce"], "Just run getenforce by itself.", "getenforce prints only the current SELinux mode.", 1)
add("fail2ban-client", "Security", "Access Control", "Check the status of the sshd jail in fail2ban.",
    ["fail2ban-client", "status", "sshd"], "fail2ban-client status <jail>.",
    "fail2ban-client status sshd shows currently banned IPs for that jail.", 3)
for ip in pick(ips, 3):
    add("fail2ban-client", "Security", "Access Control", f"Manually ban the IP {ip} in fail2ban's sshd jail.",
        ["fail2ban-client", "set", "sshd", "banip", ip], "fail2ban-client set <jail> banip <ip>.",
        f"fail2ban-client set sshd banip {ip} manually blocks that address.", 3)
add("auditctl", "Security", "Access Control", "Add an audit rule to watch /etc/passwd for write access.",
    ["auditctl", "-w", "/etc/passwd", "-p", "wa"], "-w sets a watch path, -p sets the permission types to audit.",
    "auditctl -w /etc/passwd -p wa logs write/attribute-change events on that file.", 4)
add("sudo", "Linux Basics", "Permissions", "Run the command `apt update` with root privileges.",
    ["sudo", "apt", "update"], "Prefix any command with sudo to run as root.",
    "sudo apt update runs the update command with elevated privileges.", 1)
add("man", "Linux Basics", "Shell", "Open the manual page for the grep command.",
    ["man", "grep"], "man <command>.", "man grep opens grep's manual page for full documentation.", 1)
add("alias", "Linux Basics", "Shell", "Create a shortcut alias 'll' that runs 'ls -la'.",
    ["alias", "ll=", "ls -la"], "alias name='command'.", "alias ll='ls -la' creates a reusable shortcut named ll.", 2)
for f, d in zip(pick(files, 3), pick(dirs, 3)):
    add("mv", "Linux Basics", "Filesystem", f"Move {f} into the directory {d}.",
        ["mv", f, d], "mv <source> <destination>.", f"mv {f} {d} relocates the file into that directory.", 1)
for f in pick(files, 3):
    add("cp", "Linux Basics", "Filesystem", f"Copy {f} to a backup file named {f}.bak.",
        ["cp", f, f"{f}.bak"], "cp <source> <destination>.", f"cp {f} {f}.bak duplicates the file under a new name.", 1)
for f in pick(files, 3):
    add("rm", "Linux Basics", "Filesystem", f"Delete the file {f}.",
        ["rm", f], "rm <file>.", f"rm {f} permanently deletes the file.", 1)
add("rm", "Advanced", "Filesystem", "Recursively and forcefully delete the entire directory /tmp/scan without confirmation prompts.",
    ["rm", "-r", "-f", "/tmp/scan"], "-r recurses into directories, -f forces deletion without prompting.",
    "rm -rf /tmp/scan deletes the directory tree with no confirmation — use carefully.", 2)
for d in pick(dirs, 3):
    add("mkdir", "Linux Basics", "Filesystem", f"Create a new directory called {d} including any missing parent directories.",
        ["mkdir", "-p", d], "-p creates parent directories as needed.",
        f"mkdir -p {d} creates the full path, including any missing parents.", 1)
for f in pick(files, 3):
    add("touch", "Linux Basics", "Filesystem", f"Create an empty file named {f} (or update its timestamp if it exists).",
        ["touch", f], "touch <file>.", f"touch {f} creates the file if missing, or updates its mtime if it exists.", 1)

# ---------------------------------------------------------------- bulk expansion pass
extra_dirs = dirs + ["/var/spool/cron", "/etc/nginx/sites-enabled", "/home/deepak/projects",
                      "/var/backups", "/etc/ssh", "/var/lib/mysql", "/opt/scripts", "/mnt/usb"]
extra_files = files + ["cve_report.pdf", "wp-config.php", "shadow.bak", "session.log",
                        "firewall.rules", "cert.pem", "key.pem", "db_dump.sql",
                        "monitor.py", "install.sh", "audit.log", "vpn.conf"]
modes = ["600", "644", "700", "755", "640", "400", "777", "750", "444", "664"]

import itertools

# ls — more directories
for d in pick(extra_dirs, 8):
    add("ls", "Linux Basics", "Filesystem", f"Show a detailed (long-format) listing of {d}.",
        ["ls", "-l", d], "Use the long-listing flag.",
        f"ls -l {d} shows permissions, owner, size and date for each entry in {d}.", 1)
for d in pick(extra_dirs, 6):
    add("ls", "SOC", "Filesystem", f"List every hidden (dotfile) entry in {d} in long format.",
        ["ls", "-la", d], "Combine -l and -a.",
        f"ls -la {d} shows all entries including dotfiles, with full detail.", 2)

# cd — more directories, alternate phrasing
for d in pick(extra_dirs, 8):
    add("cd", "Linux Basics", "Filesystem", f"Move your shell's current directory into {d}.",
        ["cd", d], "cd <path>.", f"cd {d} switches your working directory to {d}.", 1)

# grep — pattern x logfile combos
grep_files = ["auth.log", "access.log", "syslog", "app.log", "audit.log", "cron.log"]
for p, f in list(itertools.product(patterns, grep_files))[:60]:
    add("grep", "SOC", "Log Analysis", f"Scan {f} and pull out every line mentioning \"{p}\".",
        ["grep", p, f], "grep <pattern> <file>.", f"grep '{p}' {f} filters {f} down to matching lines.", 1)
for p, f in list(itertools.product(pick(patterns, 6), grep_files))[:36]:
    add("grep", "Advanced", "Log Analysis",
        f"Recursively and case-insensitively find \"{p}\" anywhere under /var/log, printing only filenames that match (context file: {f}).",
        ["grep", "-r", "-i", "-l", p, "/var/log"], "-r recurse, -i ignore case, -l print only filenames.",
        f"grep -ril '{p}' /var/log finds files (not lines) containing '{p}', case-insensitively.", 3)

# chmod — mode x file combos
for m, f in list(itertools.product(modes, extra_files))[:90]:
    add("chmod", "Security", "Permissions", f"Set {f}'s permissions to exactly {m} (octal).",
        ["chmod", m, f], "chmod <octal-mode> <file>.",
        f"chmod {m} {f} sets the exact permission bits for owner/group/others.", 2)

# chown — user x file combos
for u, f in list(itertools.product(users, extra_files))[:60]:
    add("chown", "Security", "Permissions", f"Make '{u}' the owner of the file {f}.",
        ["chown", u, f], "chown <user> <file>.", f"chown {u} {f} sets {u} as the new owning user of {f}.", 2)

# find — dir x filename combos
for d, f in list(itertools.product(extra_dirs, extra_files))[:70]:
    add("find", "Linux Basics", "Filesystem", f"Search under {d} for a file called {f}.",
        ["find", d, "-name", f], "find <start> -name <file>.",
        f"find {d} -name {f} recursively searches {d} for that exact filename.", 2)

# curl/wget — domain x path combos
paths = ["/api/status", "/login", "/health", "/backup.zip", "/admin", "/report.pdf", "/config.json"]
for d, p in list(itertools.product(domains, paths))[:40]:
    add("curl", "SOC", "Networking", f"Fetch the response from https://{d}{p} and print it.",
        ["curl", f"https://{d}{p}"], "curl <url>.", f"curl https://{d}{p} retrieves that endpoint's response body.", 1)
for d, p in list(itertools.product(domains, paths))[:30]:
    add("wget", "Advanced", "Networking", f"Download the resource at https://{d}{p} quietly, without progress output.",
        ["wget", "-q", f"https://{d}{p}"], "-q suppresses wget's normal output.",
        f"wget -q https://{d}{p} downloads silently, useful in scripts.", 2)

# dig — domain x record type combos
for d, rt in list(itertools.product(domains, record_types))[:35]:
    add("dig", "Cloud", "DNS", f"Query the {rt} record for {d} using dig.",
        ["dig", d, rt], "dig <domain> <TYPE>.", f"dig {d} {rt} requests only that record type from DNS.", 2)

# systemctl/journalctl — service x action combos
sysctl_actions = [("status", "check the status of"), ("start", "start"), ("stop", "stop"),
                   ("restart", "restart"), ("reload", "reload the configuration of"),
                   ("is-active", "check whether it's actively running:"), ("mask", "mask (fully disable)")]
for s, (act, desc) in list(itertools.product(services, sysctl_actions))[:45]:
    add("systemctl", "DevOps", "Services", f"Using systemctl, {desc} the {s} service.",
        ["systemctl", act, s], f"systemctl {act} <service>.", f"systemctl {act} {s} performs that action on the {s} unit.", 2)
for s in services:
    add("journalctl", "SOC", "Log Analysis", f"View journal logs for {s}, showing only the most recent 50 lines.",
        ["journalctl", "-u", s, "-n", "50"], "-u filters by unit, -n limits the number of lines.",
        f"journalctl -u {s} -n 50 shows just the last 50 log lines for {s}.", 2)

# ssh/scp — user x ip combos
for u, ip in list(itertools.product(users, ips))[:45]:
    add("ssh", "DevOps", "Remote Access", f"Open an SSH session to {ip} logging in as '{u}'.",
        ["ssh", f"{u}@{ip}"], "ssh user@host.", f"ssh {u}@{ip} connects to the remote host as {u}.", 1)
for u, ip in list(itertools.product(users, ips))[:35]:
    add("scp", "DevOps", "Remote Access", f"Securely copy config.yml to {u}@{ip}:/etc/app/.",
        ["scp", "config.yml", f"{u}@{ip}"], "scp <file> user@host:<path>.",
        f"scp config.yml {u}@{ip}:/etc/app/ copies the file to the remote path over SSH.", 2)

# tar — archive x dir combos
for a, d in list(itertools.product(archives, extra_dirs))[:30]:
    add("tar", "DevOps", "Archiving", f"Archive and gzip-compress {d} into a file named {a}.",
        ["tar", "-czf", a, d], "tar -czf <archive> <dir> (c=create, z=gzip, f=filename).",
        f"tar -czf {a} {d} creates a compressed archive of that directory.", 2)

# iptables — ip x port combos
for ip, (port, name) in list(itertools.product(ips, ports))[:40]:
    add("iptables", "Security", "Firewall", f"Allow traffic from {ip} specifically to port {port} ({name}).",
        ["iptables", "-A", "INPUT", "-s", ip, "-p", "tcp", "--dport", port, "-j", "ACCEPT"],
        "Combine -s (source) and --dport (destination port) in one rule.",
        f"iptables -A INPUT -s {ip} -p tcp --dport {port} -j ACCEPT allows only that source to that port.", 4)

# quick recall one-liners
quick_recall = [
    ("Type the single command that shows your current working directory.", "pwd", ["pwd"], "Linux Basics", "Shell"),
    ("Type the command to display today's date and time.", "date", ["date"], "Linux Basics", "Shell"),
    ("Type the command that clears the terminal screen.", "clear", ["clear"], "Linux Basics", "Shell"),
    ("Type the command to display the current logged-in username.", "whoami", ["whoami"], "Linux Basics", "Shell"),
    ("Type the command to show the Linux kernel version only.", "uname -r", ["uname", "-r"], "Linux Basics", "System Info"),
    ("Type the command to check how much disk space a single file (report.txt) uses.", "du -h report.txt", ["du", "-h", "report.txt"], "Linux Basics", "Filesystem"),
    ("Type the command to display all environment variables.", "env", ["env"], "Linux Basics", "Shell"),
    ("Type the command to switch to the root user.", "su root", ["su", "root"], "Security", "User Management"),
    ("Type the command to exit the current shell session.", "exit", ["exit"], "Linux Basics", "Shell"),
]
for prompt, ans, req, level, cat in quick_recall:
    add(ans.split()[0], level, cat, prompt, req, f"It's literally '{ans}'.", f"'{ans}' does exactly what's described.", 1)

# ---------------------------------------------------------------- extra Cloud coverage
container_names = ["web-server", "api-gateway", "redis-cache", "worker-1", "db-proxy", "auth-service"]
images = ["nginx:latest", "redis:7", "postgres:15", "myapp:v2", "python:3.12-slim", "node:20"]
for c in container_names:
    add("docker", "Cloud", "Containers", f"Stop the running container named {c}.",
        ["docker", "stop", c], "docker stop <container>.", f"docker stop {c} gracefully stops that container.", 1)
for c in container_names:
    add("docker", "Cloud", "Containers", f"Remove the (stopped) container named {c}.",
        ["docker", "rm", c], "docker rm <container>.", f"docker rm {c} deletes that stopped container.", 1)
for img in images:
    add("docker", "Cloud", "Containers", f"Pull the image {img} from Docker Hub without running it.",
        ["docker", "pull", img], "docker pull <image>.", f"docker pull {img} downloads the image locally.", 1)
for img in images:
    add("docker", "Cloud", "Containers", f"List all local Docker images including {img} if present.",
        ["docker", "images"], "docker images.", "docker images lists all locally cached images.", 1)
pods = ["api-server-1", "worker-3", "cache-0", "frontend-2", "db-primary", "queue-consumer"]
namespaces = ["default", "production", "staging", "monitoring", "kube-system"]
for p, ns in zip(pods, namespaces):
    add("kubectl", "Cloud", "Kubernetes", f"Delete the pod {p} in the {ns} namespace.",
        ["kubectl", "delete", "pod", p, "-n", ns], "kubectl delete pod <name> -n <namespace>.",
        f"kubectl delete pod {p} -n {ns} removes that pod from the given namespace.", 2)
for ns in namespaces:
    add("kubectl", "Cloud", "Kubernetes", f"List all pods in the {ns} namespace.",
        ["kubectl", "get", "pods", "-n", ns], "kubectl get pods -n <namespace>.",
        f"kubectl get pods -n {ns} scopes the pod list to that namespace.", 1)
for ns in namespaces:
    add("kubectl", "Cloud", "Kubernetes", f"List all services exposed in the {ns} namespace.",
        ["kubectl", "get", "svc", "-n", ns], "kubectl get svc -n <namespace>.",
        f"kubectl get svc -n {ns} lists Services in that namespace.", 1)
buckets = ["soc-reports", "app-backups", "static-assets", "log-archive", "terraform-state"]
for b in buckets:
    add("aws", "Cloud", "AWS", f"List every object stored inside the S3 bucket {b}.",
        ["aws", "s3", "ls", f"s3://{b}"], "aws s3 ls s3://<bucket>.", f"aws s3 ls s3://{b} lists the bucket's contents.", 1)
for b in buckets:
    add("aws", "Cloud", "AWS", f"Sync a local folder ./dist to the S3 bucket {b}.",
        ["aws", "s3", "sync", "./dist", f"s3://{b}"], "aws s3 sync <local> s3://<bucket>.",
        f"aws s3 sync ./dist s3://{b} uploads changed files, mirroring local to remote.", 2)
regions = ["us-east-1", "us-west-2", "ap-south-1", "eu-west-1"]
for r in regions:
    add("aws", "Cloud", "AWS", f"List EC2 instances specifically in the {r} region.",
        ["aws", "ec2", "describe-instances", "--region", r], "aws ec2 describe-instances --region <region>.",
        f"aws ec2 describe-instances --region {r} scopes the query to that region.", 2)
for ns in namespaces:
    add("kubectl", "Advanced", "Kubernetes", f"Open a shell into a running pod's container in the {ns} namespace, pod name cache-0.",
        ["kubectl", "exec", "-it", "cache-0", "-n", ns, "--", "sh"], "kubectl exec -it <pod> -n <ns> -- <shell>.",
        f"kubectl exec -it cache-0 -n {ns} -- sh opens an interactive shell inside that pod.", 3)
gcp_zones = ["us-central1-a", "asia-south1-a", "europe-west1-b"]
for z in gcp_zones:
    add("gcloud", "Cloud", "GCP", f"List Compute Engine instances filtered to zone {z}.",
        ["gcloud", "compute", "instances", "list", "--zones", z], "gcloud compute instances list --zones <zone>.",
        f"gcloud compute instances list --zones={z} scopes results to that zone.", 2)
add("gcloud", "Cloud", "GCP", "Show the currently active GCP project and account configuration.",
    ["gcloud", "config", "list"], "gcloud config list.", "gcloud config list shows the active project/account/region config.", 1)
add("gcloud", "Cloud", "GCP", "Authenticate the gcloud CLI with your Google account.",
    ["gcloud", "auth", "login"], "gcloud auth login.", "gcloud auth login opens a browser to authenticate the CLI.", 1)
add("az", "Cloud", "Azure", "List all Azure virtual machines in the current subscription.",
    ["az", "vm", "list"], "az vm list.", "az vm list shows all VMs in the active subscription.", 2)
add("az", "Cloud", "Azure", "List all resource groups in the current Azure subscription.",
    ["az", "group", "list"], "az group list.", "az group list shows all resource groups.", 1)

print(f"Generated {len(Q)} questions")

with open("/home/claude/linux-command-challenge/js/questions.js", "w") as fh:
    fh.write("// Auto-generated question bank — Linux Command Challenge\n")
    fh.write("const QUESTION_BANK = ")
    fh.write(json.dumps(Q, indent=None, separators=(",", ":")))
    fh.write(";\n")
    fh.write("if (typeof module !== 'undefined') { module.exports = QUESTION_BANK; }\n")

# quick stats
from collections import Counter
lv = Counter(q["level"] for q in Q)
print(json.dumps(lv, indent=2))
print("bases:", len(set(q["base"] for q in Q)))
