#!/bin/bash
# Rebuilds the hero from MakeHuman's free body (sources/people, sources/makehuman): clothes, details, unwrapping, baking, head, hair, textures, export.
# Needs Python with bpy (Blender as a module), numpy, scipy and Pillow, and `npm install` for the last step. Work files go to work/ and tex/.
# SHOTS=1 also renders preview pictures into work/.
set -e; cd "$(dirname "$0")"; mkdir -p work tex; q(){ python3 "$@" 2>&1 | grep -v "Draco\|MeshOpt" > "work/log_$(basename "$1" .py)_$2.txt"; }; set -o pipefail
q a0_base.py & a=$!; q g_hands.py & b=$!; wait $a; wait $b                  # body, skeleton, volumes for the clothes; the hands
q a_garments.py pt; q a_garments.py jk                                    # trousers, then jacket and shirt over them, draped as cloth
q b_details.py; q c_uv.py
for pair in "jacket pants" "boots parts"; do w=(); for k in $pair; do q c_bake.py $k & w+=($!); done; for i in "${w[@]}"; do wait $i; done; done
q h_head.py; q c_bake.py head; q d_hair.py; q d_hair2.py
for set in "jacket pants" "boots tiles" "head eye"; do w=(); for k in $set; do q e_tex.py $k & w+=($!); done; for i in "${w[@]}"; do wait $i; done; done
q f_export.py
node quantize.mjs work/hero_raw.glb ../../game/assets/hero.glb
cp tex/*.webp ../../game/assets/hero/
ls -la ../../game/assets/hero.glb ../../game/assets/hair.bin
