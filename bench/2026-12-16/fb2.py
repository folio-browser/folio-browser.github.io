"""Folio bench (guarded). usage: fb.py OUT ROUNDS URLFILE ARM...   ARM = folio|pagesoff|droff|helium
Aborts (exit 3, no summary) if package, profile, preferences, proxy or page loads are not what the arm claims."""
import os,sys,json,time,shutil,socket,subprocess,statistics,urllib.request,urllib.parse,hashlib,zipfile,collections
H=os.path.dirname(os.path.abspath(__file__)); PKG=os.environ.get("PKG","/mnt/ssd/firefox-build/bench/linpkg4/firefox"); RUN=H+"/run"
M="/mnt/ssd/firefox-build/bench/mitm"; PROXY=8900; MP=2931; CDP=9333; HZ=os.sysconf("SC_CLK_TCK")
SPKI=open(M+"/spki.txt").read().strip().split("=",1)[1]
out,rounds,uf,arms=sys.argv[1],int(sys.argv[2]),sys.argv[3],sys.argv[4:]
urls=open(uf).read().split(); hosts=[urllib.parse.urlparse(u).hostname for u in urls]
BASE=open(H+"/base.js").read(); DRHOSTS=["www.bbc.com","www.theverge.com","www.cnn.com","weather.com","www.walmart.com","www.yahoo.com","news.ycombinator.com"]
def abort(m): print("ABORT:",m,flush=True); [stop(n) for n in set(N.values())]; sys.exit(3)
B="/mnt/ssd/firefox-build/bench/"; A="/mnt/ssd/browser-bench/apps/"
CHR={"helium":"/opt/helium-browser-bin/helium","chrome":"/opt/google/chrome/chrome","vivaldi":"/opt/vivaldi/vivaldi-bin","brave":A+"brave/brave","operagx":A+"operagx/usr/lib/x86_64-linux-gnu/opera-gx-stable/opera"}
GECKO={"new":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio/firefox","firefox":A+"firefox160/firefox/firefox","zen":A+"zen/zen","librewolf":A+"librewolf/librewolf",
       "beta3":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio/firefox","firefox161":"/usr/lib/firefox/firefox","zen126":A+"zen126/zen",
       "dec4":B+"linpkg9/firefox/firefox","nocook":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio/firefox","noisl":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio/firefox","hyb":"/mnt/ssd/firefox-build/bench/linpkg-hyb/folio/firefox","st":"/mnt/ssd/firefox-build/bench/linpkg-st/folio/firefox","ui":"/mnt/ssd/firefox-build/bench/linpkg-ui/folio/firefox","stfix":"/mnt/ssd/firefox-build/bench/linpkg-stfix/folio/firefox","oldxul":"/mnt/ssd/firefox-build/bench/linpkg-oldxul/folio/firefox","lean":"/mnt/ssd/firefox-build/bench/linpkg-lean/folio/firefox","lean2":"/mnt/ssd/firefox-build/bench/linpkg-lean2/folio/firefox","oldset":"/mnt/ssd/firefox-build/bench/linpkg-oldset/folio/firefox","cs2":"/mnt/ssd/firefox-build/bench/linpkg-lean2/folio/firefox","noint":"/mnt/ssd/firefox-build/bench/linpkg-lean2/folio/firefox","glue":"/mnt/ssd/firefox-build/bench/linpkg-glue/folio/firefox","lean3":"/mnt/ssd/firefox-build/bench/linpkg-lean3/folio/firefox","lean4":"/mnt/ssd/firefox-build/bench/linpkg-lean4/folio/firefox","b3c":"/mnt/ssd/firefox-build/bench/linpkg-b3c/firefox/firefox","bare":"/mnt/ssd/firefox-build/bench/linpkg-b3c/firefox/firefox","nobase":"/mnt/ssd/firefox-build/bench/linpkg-nobase/folio/firefox","noblur":"/mnt/ssd/firefox-build/bench/linpkg-noblur/folio/firefox","floorp":A+"floorp/floorp/floorp","waterfox":A+"waterfox/waterfox"}  # 2026-12-15 re-run for the "lightest Firefox fork" claim
FOLIO=("folio","fix","new","dec4","nocook","noisl","hyb","st","ui","stfix","oldxul","noblur","nobase","lean","lean2","oldset","cs2","noint","glue","lean3","lean4","b3c","bare")
PK={a:({"fix":B+"linpkg7/firefox","dec4":B+"linpkg9/firefox","new":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio","nocook":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio","noisl":"/mnt/ssd/firefox-build/bench/linpkg-b3/folio","hyb":"/mnt/ssd/firefox-build/bench/linpkg-hyb/folio","st":"/mnt/ssd/firefox-build/bench/linpkg-st/folio","ui":"/mnt/ssd/firefox-build/bench/linpkg-ui/folio","stfix":"/mnt/ssd/firefox-build/bench/linpkg-stfix/folio","oldxul":"/mnt/ssd/firefox-build/bench/linpkg-oldxul/folio","noblur":"/mnt/ssd/firefox-build/bench/linpkg-noblur/folio","nobase":"/mnt/ssd/firefox-build/bench/linpkg-nobase/folio","lean":"/mnt/ssd/firefox-build/bench/linpkg-lean/folio","lean2":"/mnt/ssd/firefox-build/bench/linpkg-lean2/folio","oldset":"/mnt/ssd/firefox-build/bench/linpkg-oldset/folio","cs2":"/mnt/ssd/firefox-build/bench/linpkg-lean2/folio","noint":"/mnt/ssd/firefox-build/bench/linpkg-lean2/folio","glue":"/mnt/ssd/firefox-build/bench/linpkg-glue/folio","lean3":"/mnt/ssd/firefox-build/bench/linpkg-lean3/folio","lean4":"/mnt/ssd/firefox-build/bench/linpkg-lean4/folio","b3c":"/mnt/ssd/firefox-build/bench/linpkg-b3c/firefox","bare":"/mnt/ssd/firefox-build/bench/linpkg-b3c/firefox"}.get(a,B+"linpkg4r/firefox")) for a in arms if a in FOLIO}
EXE={a:(CHR[a] if a in CHR else GECKO.get(a,PK.get(a,"")+"/firefox")) for a in arms}
N={a:(os.path.dirname(EXE[a])+"/") for a in arms}
def exe_pids(n):
    o=[]
    for p in filter(str.isdigit,os.listdir("/proc")):
        try:
            if n in os.readlink(f"/proc/{p}/exe"): o.append(int(p))
        except OSError: pass
    return o
def pids(n):  # only processes descending from a bench profile (never a browser the user opened)
    al=exe_pids(n); par={}
    for p in al:
        try: par[p]=int(open(f"/proc/{p}/stat").read().rsplit(")",1)[1].split()[1])
        except OSError: pass
    def mine(p):
        seen=0
        while p in par and seen<20:
            try:
                if RUN+"/" in open(f"/proc/{p}/cmdline").read(): return True
            except OSError: return False
            p=par[p]; seen+=1
        return False
    return [p for p in al if mine(p)]
def stop(n):
    for k in range(40):
        ps=pids(n)
        if not ps: return
        for p in ps:
            try: os.kill(p,15 if k<10 else 9)
            except OSError: pass
        time.sleep(.5)
def meas(n):
    d=collections.Counter(); c=0
    for p in pids(n):
        try:
            for l in open(f"/proc/{p}/smaps_rollup"):
                f=l.split()
                if f[0][:-1] in("Rss","Pss","Private_Dirty","Private_Clean","Shared_Clean","Shared_Dirty","LazyFree","SwapPss"): d[f[0][:-1]]+=int(f[1])/1024
            s=open(f"/proc/{p}/stat").read().rsplit(")",1)[1].split(); c+=(int(s[11])+int(s[12]))/HZ
        except OSError: pass
    if d["SwapPss"]>5: abort(f"browser is swapped out ({d['SwapPss']:.0f} MB): memory numbers invalid")
    return {k:round(v) for k,v in d.items()},c
def thr(n):
    d={}
    for p in pids(n):
        try:
            pc=open(f"/proc/{p}/comm").read().strip()
            for t in os.listdir(f"/proc/{p}/task"):
                s=open(f"/proc/{p}/task/{t}/stat").read().rsplit(")",1)[1].split(); k=(pc,open(f"/proc/{p}/task/{t}/comm").read().strip())
                d[k]=d.get(k,0)+(int(s[11])+int(s[12]))/HZ
        except OSError: pass
    return d
def window(n,secs):
    m,c0=meas(n); a=thr(n); time.sleep(secs); m1,c1=meas(n); b=thr(n)
    top=sorted(((round((v-a.get(k,0))/secs*100,2),"/".join(k)) for k,v in b.items()),reverse=True)[:8]
    return {"mem":m1,"cpu":round((c1-c0)/secs*100,1),"threads":top}
def l9(n,cmd,secs): subprocess.run(["python3","-I","/mnt/ssd/firefox-build/bench/2026-12-03/l9.py",str(secs),n]+cmd,capture_output=True)
class Mar:
    def __init__(s):
        for k in range(30):
            try: s.k=socket.create_connection(("127.0.0.1",MP),timeout=120); break
            except OSError: time.sleep(1)
        else: abort("marionette port never opened")
        s.i=1; s.rd()
        s.call("WebDriver:NewSession",{"capabilities":{}}); s.call("WebDriver:SetTimeouts",{"script":300000}); s.call("Marionette:SetContext",{"value":"chrome"})
    def rd(s):
        n=b""
        while not n.endswith(b":"):
            c=s.k.recv(1)
            if not c: raise EOFError
            n+=c
        L=int(n[:-1]); b=b""
        while len(b)<L: b+=s.k.recv(L-len(b))
        return json.loads(b)
    def call(s,nm,p={}):
        m=json.dumps([0,s.i,nm,p]).encode(); s.i+=1; s.k.sendall(str(len(m)).encode()+b":"+m)
        while True:
            r=s.rd()
            if r[0]==1: return r
    def js(s,code):
        r=s.call("WebDriver:ExecuteAsyncScript",{"script":"const done=arguments[arguments.length-1];(async()=>{"+code+"})().then(v=>done({v}),e=>done({e:String(e)}))","args":[],"scriptTimeout":200000})
        if r[2]: raise RuntimeError(r[2])
        x=r[3]["value"]
        if "e" in x: raise RuntimeError(x["e"])
        return x["v"]
def preflight():
    for p in set(PK.values()): pre1(p)
    pre2()
def pre1(PKG):
    if PKG.startswith(os.path.expanduser("~/.local/opt")): abort("refusing to benchmark the installed Folio")
    for f in ("browser/defaults/preferences","defaults/preferences","browser/modules"):
        if os.path.exists(f"{PKG}/{f}"): abort(f"loose {f} in package overrides omni.ja")
    import re
    for root,_,fs in os.walk(PKG+"/defaults/pref"):
        for f in fs:
            if "folio." in open(root+"/"+f,errors="ignore").read(): abort("stray folio prefs in "+f)
def pre2():
    if False and not any(m["name"]=="BENCH" for m in json.loads(subprocess.run(["hyprctl","monitors","-j"],capture_output=True,text=True).stdout)): abort("no BENCH monitor")
    for n in set(N.values()):
        if exe_pids(n): print("ABORT: already running, not touching it:",n); sys.exit(3)
    if proxy_ok() is not True: abort("replay proxy not answering")
def quiet(limit=900):
    end=time.time()+limit
    def sample():
        a=open("/proc/stat").readline().split()[1:8]; return sum(map(int,a)),int(a[3])+int(a[4])
    while time.time()<end:
        t0,i0=sample(); time.sleep(5); t1,i1=sample()
        busy=100*(1-(i1-i0)/(t1-t0))
        if busy<8: return
        time.sleep(10)
    abort(f"machine is busy ({busy:.0f}% CPU used by other programs)")
def proxy_ok():
    r=subprocess.run(["curl","-s","-o","/dev/null","-w","%{http_code} %{size_download}","--max-time","15","--cacert",M+"/mitmproxy-ca-cert.pem","-x",f"127.0.0.1:{PROXY}",urls[0]],capture_output=True,text=True).stdout.split()
    return True if r and r[0] in("200","301","302") else r
SEED=RUN+"/seed"
def profile(arm,d,seed=False):
    shutil.rmtree(d,ignore_errors=True)
    if not seed and arm in FOLIO: shutil.copytree(SEED,d,ignore=shutil.ignore_patterns("*lock",".parentlock","MarionetteActivePort","sessionstore*","startupCache"))
    else: os.makedirs(d)
    if arm in CHR: return
    js=BASE+"".join(f'user_pref("{k}", {v});\n' for k,v in [("network.proxy.type",1),("network.proxy.http",'"127.0.0.1"'),("network.proxy.http_port",PROXY),("network.proxy.ssl",'"127.0.0.1"'),("network.proxy.ssl_port",PROXY),("network.proxy.no_proxies_on",'""'),("network.trr.mode",5),("security.OCSP.enabled",0),("marionette.port",MP),("remote.prefs.recommended","false")])
    if arm=="bare": js+='user_pref("folio.whatsnew.seen", "20261216055140");\nuser_pref("folio.blocker.enabled", false);\nuser_pref("folio.pages.enabled", false);\nuser_pref("folio.seethrough", false);\nuser_pref("folio.seethrough.active", false);\n'  # like-for-like: Folio with its own features off
    if arm=="b3c": js+='user_pref("folio.whatsnew.seen", "20261216055140");\n'  # no "updated" popup + changelog tab in a bench
    if arm=="noint": js+='user_pref("browser.places.interactions.enabled", false);\nuser_pref("browser.pagedata.enabled", false);\n'
    if arm=="cs2": js+='user_pref("layout.css.prefers-color-scheme.content-override", 2);\n'
    if arm=="noisl": js+='user_pref("folio.tabs.islands", false);\n'
    if arm=="nocook": js+='user_pref("folio.blocker.cookieNotices", false);\nuser_pref("folio.blocker.adult", false);\n'
    if arm=="pagesoff": js+='user_pref("folio.pages.enabled", false);\n'
    if arm=="droff": js+='user_pref("folio.pages.disabledHosts", %s);\n'%json.dumps(json.dumps(DRHOSTS))
    open(d+"/user.js","w").write(js)
    if seed:
        subprocess.run(["certutil","-N","-d","sql:"+d,"--empty-password"],capture_output=True)
        subprocess.run(["certutil","-A","-n","bench-mitm","-t","C,,","-i",M+"/mitmproxy-ca-cert.pem","-d","sql:"+d],capture_output=True)
def cmd(arm,d):
    if arm in CHR: return [CHR[arm],"--user-data-dir="+d,"--no-first-run","--no-default-browser-check","--mute-audio",f"--proxy-server=127.0.0.1:{PROXY}",f"--ignore-certificate-errors-spki-list={SPKI}",f"--remote-debugging-port={CDP}"]
    return ["env","MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1",EXE[arm]]+(["--headless"] if os.environ.get("BENCH_HEADLESS") else [])+["--name","benchbrowser","--marionette","--no-remote","--profile",d]
CFG="""const {FolioPages:F}=ChromeUtils.importESModule('resource:///modules/FolioPages.sys.mjs'); await F._ready; const P=Services.prefs; const g=(k)=>P.getBoolPref(k,null);
const modes={}; for(const u of %s) modes[new URL(u).hostname]=(await F.initFor(u)).mode;
const uv=P.getChildList('folio.').filter(k=>P.prefHasUserValue(k));
return {see:g('folio.seethrough'),active:g('folio.seethrough.active'),pages:P.getBoolPref('folio.pages.enabled',true),blocker:g('folio.blocker.enabled'),as:g('folio.activitystream.enabled'),roles:!!F._roles,modes,uv,fission:Services.appinfo.fissionAutostart,bid:Services.appinfo.appBuildID};"""
def checkcfg(arm,m):
    c=m.js(CFG%json.dumps(urls)); e=[]
    if arm=="bare":
        if c["see"] or c["active"] or c["blocker"] or c["pages"] or not c["fission"]: e.append("bare: Folio features still on")
    else:
        if not(c["see"] and c["active"] and c["blocker"] and c["fission"]): e.append("see-through/blocker/fission")
        if c["pages"]!=(arm!="pagesoff"): e.append("pages")
    if arm not in ("pagesoff","bare") and not c["roles"]: e.append("palette not ready")
    dr=sorted(h for h,x in c["modes"].items() if x=="dr")
    if arm in("folio","fix","new","nocook","noisl","hyb","st","ui","stfix","oldxul","noblur","nobase","lean","lean2","oldset","cs2","noint","glue","lean3","lean4","b3c") and len(dr)<5: e.append("Dark Reader not active: "+str(c["modes"]))
    if arm in("droff","pagesoff") and dr: e.append("Dark Reader still active "+str(dr))
    ok={"folio.seethrough.active","folio.seethrough.lightLook","folio.seethrough.tzLook2","folio.pages.enabled","folio.pages.disabledHosts","folio.welcome.completed","folio.updates.check","folio.blocker.rev","folio.blocker.lastUpdate"}
    bad=[k for k in c["uv"] if k.startswith(("folio.seethrough","folio.pages","folio.blocker","folio.limit","folio.trim")) and k not in ok and not (arm=="bare") and not (arm=="nocook" and k in("folio.blocker.adult","folio.blocker.cookieNotices"))]
    if bad: e.append("unexpected prefs "+str(bad))
    if e: abort(f"{arm} config wrong: {e} {c}")
    return c
PROBE="return [document.readyState, document.title, (document.body&&document.body.innerText||'').length, document.images.length, location.href];"
def probe(arm,m):
    o=[]
    if arm in CHR:
        for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/list")):
            if t["type"]=="page": o.append(ws_eval(t["webSocketDebuggerUrl"],"(()=>{"+PROBE+"})()"))
        return o
    m.call("Marionette:SetContext",{"value":"content"})
    hs=m.call("WebDriver:GetWindowHandles")[3]
    for h in hs:
        m.call("WebDriver:SwitchToWindow",{"handle":h,"focus":False})
        r=m.call("WebDriver:ExecuteScript",{"script":PROBE,"args":[],"sandbox":"default"})
        if r[2] is None: o.append(r[3]["value"])
    m.call("Marionette:SetContext",{"value":"chrome"}); return o
def ws_eval(url,js):
    u=urllib.parse.urlparse(url); k=socket.create_connection((u.hostname,u.port),timeout=20)
    k.sendall(f"GET {u.path} HTTP/1.1\r\nHost: {u.hostname}:{u.port}\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Key: AAAAAAAAAAAAAAAAAAAAAA==\r\nSec-WebSocket-Version: 13\r\n\r\n".encode())
    b=b""
    while b"\r\n\r\n" not in b: b+=k.recv(1)
    if b" 101 " not in b.split(b"\r\n")[0]: abort("CDP refused: "+b[:80].decode())
    p=json.dumps({"id":1,"method":"Runtime.evaluate","params":{"expression":js,"returnByValue":True}}).encode()
    L=len(p); h=bytes([0x81])+(bytes([0x80|L]) if L<126 else bytes([0x80|126])+L.to_bytes(2,"big"))+b"\0\0\0\0"; k.sendall(h+p)
    def rd(n):
        o=b""
        while len(o)<n: o+=k.recv(n-len(o))
        return o
    while True:
        h=rd(2); n=h[1]&127
        if n==126: n=int.from_bytes(rd(2),"big")
        elif n==127: n=int.from_bytes(rd(8),"big")
        d=json.loads(rd(n))
        if d.get("id")==1: k.close(); return d["result"]["result"].get("value")
def checkhelium(n):
    for p in pids(n):
        c=open(f"/proc/{p}/cmdline").read()
        if "--type=" in c: continue
        for f in ("--disable-gpu-compositing","--render-node-override","--disable-gpu\0"):
            if f in c: abort("Helium is handicapped by "+f)
    if not any("--type=gpu-process" in open(f"/proc/{p}/cmdline").read() for p in pids(n)): abort(n+" has no GPU process")
def checkpages(arm,m):
    if arm in CHR: checkhelium(N[arm])
    T=[t for t in probe(arm,m) if t]
    for h in hosts:
        x=[t for t in T if h.split(".")[-2] in (urllib.parse.urlparse(t[4]).hostname or "")]
        if not x or x[0][0] not in("interactive","complete") or x[0][2]<MINTEXT: abort(f"{arm}: page not loaded: {h} {x} ALL {[(t[4][:30],t[0],t[2],t[3]) for t in T]}")
    return [(t[4][:40],t[0],t[2],t[3]) for t in T]
MINTEXT=int(os.environ.get("MINTEXT","500"))
def select(arm,m,host):
    if arm in CHR:
        for t in json.load(urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/list")):
            if t["type"]=="page" and host in t["url"]: urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/activate/{t['id']}").read(); return
    # Zen keeps tabs in workspaces and can open a second window: look through every window and every tab (2026-12-16).
    elif m.js(f"for(const w of Services.wm.getEnumerator('navigator:browser')){{const all=w.gBrowser.tabs.length?[...w.gBrowser.tabs]:[];for(const t of (w.gZenWorkspaces?.allStoredTabs||all)){{if(t.linkedBrowser?.currentURI?.spec.includes('{host}')){{if(w.gZenWorkspaces&&t.getAttribute('zen-workspace-id'))try{{w.gZenWorkspaces.changeWorkspace?.({{uuid:t.getAttribute('zen-workspace-id')}})}}catch(e){{}};w.gBrowser.selectedTab=t;w.focus();return true;}}}}}}return false;"): return
    abort("no tab "+host)
quiet(); preflight(); os.makedirs(RUN,exist_ok=True)
f=[a for a in arms if a in FOLIO and a!="bare"] or [a for a in arms if a in FOLIO]  # the seed is warmed with Folio features on
if f:  # one seed profile, warmed once, copied for every Folio run
    profile(f[0],SEED,True); l9(N[f[0]],cmd(f[0],SEED),30); m=Mar(); checkcfg("folio",m); m.k.close(); time.sleep(5); stop(N[f[0]]); time.sleep(2)
res=[]
for r in range(rounds):
    for arm in (arms if r%2==0 else arms[::-1]):
        n=N[arm]; d=f"{RUN}/p-{arm}"; profile(arm,d,seed=(arm in GECKO and arm not in FOLIO))
        if arm in CHR or (arm in GECKO and arm not in FOLIO): l9(n,cmd(arm,d),20); time.sleep(3); stop(n); time.sleep(2)
        quiet()
        if proxy_ok() is not True: abort("proxy down")
        t0=time.time(); l9(n,cmd(arm,d)+urls,2); time.sleep(max(0,60-(time.time()-t0)))
        if arm in CHR:
            for _ in range(20):
                try: urllib.request.urlopen(f"http://127.0.0.1:{CDP}/json/list").read(); break
                except OSError: time.sleep(1)
            else: abort("helium devtools port never opened")
        m=None if arm in CHR else Mar(); cfg=checkcfg(arm,m) if arm in FOLIO else None
        for h in hosts: select(arm,m,h.split(".")[-2]); time.sleep(4)
        tabs=checkpages(arm,m); _,load=meas(n)
        select(arm,m,"wikipedia"); time.sleep(20); wiki=window(n,20)
        select(arm,m,"theverge"); time.sleep(15); verge=window(n,20)
        x={"round":r+1,"arm":arm,"cpu_seconds_to_here":round(load,1),"wiki":wiki,"verge":verge,"nproc":len(pids(n)),"tabs":tabs,"cfg":cfg}
        res.append(x); print(json.dumps(x),flush=True)
        if m: m.k.close()
        stop(n); time.sleep(3)
json.dump(res,open(out,"w"),indent=1)
def st(v): return f"median {statistics.median(v):.1f} mean {statistics.mean(v):.1f} sd {statistics.pstdev(v):.1f}"
print("SUMMARY")
for a in arms:
    R=[x for x in res if x["arm"]==a]
    for k in("wiki","verge"): print(f"{a:9}{k:6} PSS {st([x[k]['mem']['Pss'] for x in R])} | PSS-LazyFree {st([x[k]['mem']['Pss']-x[k]['mem'].get('LazyFree',0) for x in R])} | PrivDirty {st([x[k]['mem']['Private_Dirty'] for x in R])} | CPU% {st([x[k]['cpu'] for x in R])}")
    print(f"{a:9}CPU-seconds load+visit {st([x['cpu_seconds_to_here'] for x in R])}")
