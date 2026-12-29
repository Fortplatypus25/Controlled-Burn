#!/bin/bash
# Rebuilds every sound and the score into game/assets/snd. Needs ffmpeg and Python with numpy and scipy.
# The first run also downloads the orchestra (about 430 MB) into sources/orchestra.
set -e; cd "$(dirname "$0")"; mkdir -p work/snd
python3 fetch_orchestra.py
node solids.cjs work/solids.json                  # the buildings, taken from the running game
python3 rooms.py work/solids.json work            # the echo between them
python3 build.py work/snd                         # every effect
python3 music.py work/snd                         # the score
python3 pack.py work/snd work ../../game/assets/snd > /dev/null
ls -la ../../game/assets/snd
