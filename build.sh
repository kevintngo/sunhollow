#!/bin/sh
set -eu
cd "$(dirname "$0")"

islands="commons courts tulip lido hillside dyeworks savanna caldera carnival grove altiplano makers oasis geyser vineyard farm gorge sakura"
blood=$(command -v blood || echo "$HOME/.blood/bin/blood")
[ -d "$HOME/Documents/tools/blood" ] && export BLOOD_PKG_OFFICIAL_REPO="${BLOOD_PKG_OFFICIAL_REPO:-$HOME/Documents/tools/blood}"
[ -x .tools/lld/bin/clang ] && export BLOOD_CC="${BLOOD_CC:-$PWD/.tools/lld/bin/clang}"
[ -x .tools/lld/bin/wasm-ld ] && export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$PWD/.tools/lld/bin/wasm-ld}"
mkdir -p .tools pictures
bake=.tools/bake
"$blood" pkg fetch >/dev/null 2>&1 || true
what=${1:-all}
[ $# -gt 0 ] && shift

in_pairs() {
    job=$1
    shift
    while [ $# -gt 0 ]; do
        "$job" "$1" & one=$!
        if [ $# -gt 1 ]; then "$job" "$2" & wait $!; shift; fi
        wait $one
        shift
    done
}
pack() { "$bake" page page "$1" && "$bake" cast page "$1"; }
picture() {
    case $1 in
        commons) name=01-jacaranda-commons moment=60 ;;
        courts) name=02-home-turf moment=50 ;;
        tulip) name=03-tulip-polder moment=40 ;;
        lido) name=04-high-dive-lido moment=20 ;;
        hillside) name=05-marigold-hill moment=40 ;;
        dyeworks) name=06-indigo-vats moment=20 ;;
        savanna) name=07-baobab-reach moment=40 ;;
        caldera) name=08-cobalt-steps moment=40 ;;
        carnival) name=09-solstice-fair moment=40 ;;
        grove) name=10-mango-hollow moment=40 ;;
        altiplano) name=11-crimson-heights moment=20 ;;
        makers) name=12-mustard-works moment=40 ;;
        oasis) name=13-sunwell-oasis moment=40 ;;
        geyser) name=14-cinder-springs moment=10 ;;
        vineyard) name=15-vintage-terraces moment=40 ;;
        farm) name=16-kite-meadow-farm moment=40 ;;
        gorge) name=17-emberfall-gorge moment=40 ;;
        sakura) name=18-blossom-vale moment=40 ;;
        *) echo "No island called $1" >&2; return 1 ;;
    esac
    "$bake" "$1" "pictures/$name.png,pictures/for-x/$name.jpg" 90 1.0 $moment 4096
}

if [ "$what" = film ]; then
    "$blood" build city.score.main -o .tools/score
    swiftc -O film/encode.swift -o .tools/encode
    .tools/score film/music.wav
    frames=$(mktemp -d)
    node film/record.mjs "$frames" --part 1/3 & a=$!
    node film/record.mjs "$frames" --part 2/3 & b=$!
    node film/record.mjs "$frames" --part 3/3
    wait $a
    wait $b
    .tools/encode "$frames" film/music.wav film/sunhollow.mp4 1440 16
    rm -r "$frames"
    chmod -R a+rX film
    exit 0
fi

echo "Building"
BLOOD_CPU=native "$blood" build city.bake.main -o "$bake"

if [ "$what" = all ] || [ "$what" = page ]; then
    "$blood" build city.web --target wasm32-unknown-unknown --emit cdylib -o .tools/ink.wasm
    "$bake" ink page .tools/ink.wasm
    "$bake" icon page/icon.png 64 0.5
    "$bake" loading page 110 0.8
    "$bake" page page none
    in_pairs pack ${*:-$islands}
fi

if [ "$what" = all ] || [ "$what" = pictures ]; then
    mkdir -p pictures/for-x
    in_pairs picture ${*:-$islands}
    [ $# -gt 0 ] || "$bake" sheet pictures/whole-sheet.png,pictures/for-x/whole-sheet.jpg 50 0.6 40
fi

chmod -R a+rX page pictures
