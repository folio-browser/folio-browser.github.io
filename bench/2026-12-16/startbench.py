#!/usr/bin/env python3
"""startbench.py OUT.json ROUNDS ARM... : cold and warm start times for Gecko browsers (2026-12-16).
Each launch: a fresh copy of the arm's benchmark profile (run/p-<arm>, made by fb2.py), the window sent to workspace 4
silently (class benchbrowser), a local page http://127.0.0.1:8798/start.html opened from the command line.
  t_request = launch -> the browser asks for that page   (browser up, profile read, first network request)
  t_loaded  = launch -> the page's onload beacon          (first page fully loaded and painted)
Cold: before the launch every file of the browser's install folder and of the profile copy is dropped from the page
cache (posix_fadvise DONTNEED, no root needed), so binaries and libraries come from disk again.
Warm: the launch right after a cold one, files still cached. The browser quits between launches (process group kill).
"""
import http.server, json, os, shutil, signal, socketserver, statistics as st, subprocess, sys, threading, time

A = "/mnt/ssd/browser-bench/apps/"
B = "/mnt/ssd/firefox-build/bench/"
EXE = {"b3c": B + "linpkg-b3c/firefox/firefox", "bare": B + "linpkg-b3c/firefox/firefox", "fast": B + "linpkg-fast/firefox/firefox", "firefox161": "/usr/lib/firefox/firefox",
       "librewolf": A + "librewolf/librewolf", "zen126": A + "zen126/zen", "waterfox": A + "waterfox/waterfox",
       "floorp": A + "floorp/floorp/floorp"}
RUN = "/mnt/ssd/firefox-build/bench/suite/run"
TMP = "/mnt/ssd/firefox-build/tmp/startbench"
PORT = 8811
events = {}


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        now = time.monotonic()
        if self.path.startswith("/start.html"):
            events.setdefault("request", now)
            body = b"<!doctype html><title>start</title><p>Folio start test</p><script>onload=()=>{new Image().src='/loaded?'+Date.now()}</script>"
            self.send_response(200); self.send_header("Content-Type", "text/html"); self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(body))); self.end_headers(); self.wfile.write(body)
        else:
            if self.path.startswith("/loaded"): events.setdefault("loaded", now)
            self.send_response(204); self.end_headers()

    def log_message(self, *a):
        pass


def evict(path):
    for root, _, files in os.walk(path):
        for f in files:
            p = os.path.join(root, f)
            try:
                fd = os.open(p, os.O_RDONLY)
                os.posix_fadvise(fd, 0, 0, os.POSIX_FADV_DONTNEED)
                os.close(fd)
            except OSError:
                pass


def launch(arm, cold):
    prof = TMP + "/p-" + arm
    if os.path.isdir(prof):  # every browser keeps its own profile across launches, like a real user (2026-12-16)
        for f in ("lock", ".parentlock"):
            try: os.remove(prof + "/" + f)
            except OSError: pass
        return run(arm, prof, cold)
    shutil.copytree(RUN + "/p-" + ("b3c" if arm in ("fast", "bare") else arm), prof, ignore=shutil.ignore_patterns("*lock", ".parentlock", "sessionstore*", "startupCache", "MarionetteActivePort"))
    with open(prof + "/user.js", "a") as f:  # same for every browser: no session restore, no update/first-run tabs
        f.write('user_pref("browser.startup.page", 0);\nuser_pref("browser.sessionstore.resume_from_crash", false);\n'
                'user_pref("app.update.enabled", false);\nuser_pref("browser.aboutwelcome.enabled", false);\n'
                'user_pref("network.proxy.type", 0);\nuser_pref("folio.whatsnew.seen", "20261216055140");\n')
    if arm == "bare":  # Folio with its own features off (blocker, dark pages, glass)
        with open(prof + "/user.js", "a") as f:
            f.write('user_pref("folio.blocker.enabled", false);\nuser_pref("folio.pages.enabled", false);\nuser_pref("folio.seethrough", false);\n')
    return run(arm, prof, cold)


def run(arm, prof, cold):
    if cold:
        evict(os.path.dirname(EXE[arm]))
        evict(prof)
    events.clear()
    t0 = time.monotonic()
    p = subprocess.Popen([EXE[arm], "--name", "benchbrowser", "--no-remote", "--profile", prof, f"http://127.0.0.1:{PORT}/start.html"],
                         stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, start_new_session=True)
    while "loaded" not in events and time.monotonic() - t0 < 60:
        time.sleep(0.005)
    r = {k: round((v - t0) * 1000) for k, v in events.items()}
    time.sleep(1.5)
    try:
        os.killpg(p.pid, signal.SIGTERM); p.wait(timeout=15)
    except Exception:
        try: os.killpg(p.pid, signal.SIGKILL)
        except Exception: pass
    time.sleep(2)
    return r


def main():
    out, rounds, arms = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
    os.makedirs(TMP, exist_ok=True)
    srv = socketserver.ThreadingTCPServer(("127.0.0.1", PORT), H); srv.daemon_threads = True
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    subprocess.run(["hyprctl", "keyword", "windowrule", "match:class ^(benchbrowser)$, workspace 4 silent, no_initial_focus on"], capture_output=True)
    for a in arms: launch(a, False)  # one unmeasured launch each: profile settled, caches filled
    res = {a: {"cold": [], "warm": []} for a in arms}
    for i in range(rounds):
        for a in arms:  # interleaved so drift hits every browser the same
            res[a]["cold"].append(launch(a, True))
            res[a]["warm"].append(launch(a, False))
            print(i + 1, a, res[a]["cold"][-1], res[a]["warm"][-1], flush=True)
    json.dump(res, open(out, "w"), indent=1)
    for a in arms:
        for k in ("cold", "warm"):
            for m in ("request", "loaded"):
                v = [x.get(m) for x in res[a][k] if x.get(m)]
                if v: print(f"{a:11s} {k} {m:7s} mean {st.mean(v):6.0f} ms  med {st.median(v):6.0f}  sd {st.pstdev(v):5.0f}  {v}")
    shutil.rmtree(TMP, ignore_errors=True)


main()
