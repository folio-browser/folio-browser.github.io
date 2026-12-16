#!/bin/bash
# run.sh NAME ROUNDS ARM... : creates the BENCH screen for this run only, always removes it, keeps workspaces 1-8 on the laptop screen
cd /mnt/ssd/firefox-build/bench/suite; rm -f log-$1.txt; N=$1; R=$2; shift 2; M=/mnt/ssd/firefox-build/bench/mitm; URLS=${URLS:-$PWD/replay8.txt}
fin(){ [ -n "$MP" ] && kill $MP 2>/dev/null; echo DONE >> log-$N.txt; }
trap fin EXIT; trap 'exit 1' INT TERM
hyprctl keyword windowrule "match:class ^(benchbrowser)$, workspace 4 silent, no_initial_focus on" >/dev/null  # 2026-12-15: workspace 4, no virtual screen (BENCH stole his focus)
/mnt/ssd/firefox-build/bench/venv/bin/mitmdump -q -p 8900 --set confdir=$M -S $M/replay.flows --set server_replay_extra=kill --set server_replay_reuse=true --set connection_strategy=lazy >/dev/null 2>&1 & MP=$!; sleep 5
echo START > log-$N.txt
python3 -I fb2.py $PWD/raw-$N.json $R $URLS "$@" >> log-$N.txt 2>&1
