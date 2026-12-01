#!/usr/bin/env python3
"""Memory and CPU of browsers on Linux, the way the Folio benchmarks were taken.  Reads /proc only: it changes nothing.

  python3 measure-linux.py                       # Folio and Helium, 4 samples 10 s apart
  python3 measure-linux.py zen=zen brave=brave   # any browsers: NAME=text that appears in the program's path
  python3 measure-linux.py --samples 6 --gap 5

How to compare fairly: restart every browser, open the SAME single page in each (for example one YouTube video at the same
quality), keep every window visible (hidden windows get throttled), wait about a minute, then run this.

Memory is PSS (proportional set size): memory shared between a browser's processes is split fairly instead of being counted
twice, so the total is what the browser really uses. CPU is the CPU time all its processes used during the sampling window."""
import os, sys, time, statistics

HZ = os.sysconf("SC_CLK_TCK")


def processes(matches):
    found = {name: {} for name in matches}
    for pid in filter(str.isdigit, os.listdir("/proc")):
        try:
            exe = os.readlink(f"/proc/{pid}/exe").lower()
            cmd = open(f"/proc/{pid}/cmdline", "rb").read().replace(b"\0", b" ").decode(errors="ignore").lower()
        except OSError:
            continue
        for name, needle in matches.items():
            if needle in exe or needle in cmd[:200]:
                try:
                    pss = sum(int(l.split()[1]) for l in open(f"/proc/{pid}/smaps_rollup") if l.startswith("Pss:")) / 1024
                    stat = open(f"/proc/{pid}/stat").read().rsplit(")", 1)[1].split()
                    cpu = (int(stat[11]) + int(stat[12])) / HZ
                except OSError:
                    continue
                found[name][pid] = (pss, cpu, cmd)
    return found


def main():
    args = sys.argv[1:]
    samples, gap = 4, 10
    if "--samples" in args:
        i = args.index("--samples"); samples = int(args[i + 1]); del args[i:i + 2]
    if "--gap" in args:
        i = args.index("--gap"); gap = int(args[i + 1]); del args[i:i + 2]
    matches = dict(a.split("=", 1) for a in args) if args else {"Folio": "folio", "Helium": "helium"}
    snaps = []
    for i in range(samples):
        snaps.append(processes(matches))
        if i < samples - 1:
            time.sleep(gap)
    window = gap * (samples - 1) or 1
    for name in matches:
        totals = [round(sum(v[0] for v in s[name].values())) for s in snaps]
        if not any(totals):
            print(f"{name}: not running")
            continue
        first, last = snaps[0][name], snaps[-1][name]
        cpu = sum(max(0.0, last[p][1] - first[p][1]) for p in last if p in first)
        print(f"{name}: median {round(statistics.median(totals))} MB  (samples {totals})  {len(snaps[-1][name])} processes")
        print(f"   CPU {cpu:.1f} s over {window} s  = {cpu / window * 100:.0f}% of one core")
        for pid, (pss, _, cmd) in sorted(snaps[-1][name].items(), key=lambda x: -x[1][0])[:5]:
            kind = next((a for a in cmd.split() if a.startswith("--type=")), "-contentproc" if "-contentproc" in cmd else "main")
            print(f"   {pss:6.0f} MB  {kind[:28]}")


if __name__ == "__main__":
    main()
