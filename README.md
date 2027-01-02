# Sunhollow

Seventeen solarpunk islands in colored pencil, ink and watercolor, full of people and things in motion. Every line, wash and figure is drawn by code written in the [Blood](https://github.com/anomalyco/blood) language, and the film's music is composed and synthesized by it too. No picture, photo, recording or image generator was used.

![Some of the islands of Sunhollow](page/share.jpg)

**To look at it:** open [kevintngo.github.io/sunhollow](https://kevintngo.github.io/sunhollow/), or double-click `index.html`. Drag to move around, scroll or pinch to zoom, or use the arrow keys with `+` and `-`. Click an island, or a dab of paint in the guide, to fly to it. `N` and `P` step through the islands and `0` shows them all.

| Island | Code name | What is in it |
| --- | --- | --- |
| Jacaranda Commons | `commons` | A spring morning of market stalls, music on the square and a tram gliding over the orchard. |
| Home Turf | `courts` | Sprinters circle a five-a-side match below a rooftop basketball court and a towering climbing wall. |
| Tulip Polder | `tulip` | Windmills turn over ribbons of tulips while a flower barge slips under the drawbridge. |
| High Dive Lido | `lido` | Divers leap from a sculpted tower and riders shoot down the flume at a busy open-air pool. |
| Marigold Hill | `hillside` | Painted houses climb beside a mosaic stair and a wooden funicular while neighbors dance salsa below. |
| Indigo Vats | `dyeworks` | Great lengths of dyed cloth rise on a timber tower above terraces of indigo and saffron vats. |
| Cobalt Steps | `caldera` | Whitewashed houses below a striped lighthouse tumble down a cliff to a busy promenade and a sea pool. |
| Solstice Fair | `carnival` | A midsummer fair where a giant sun wheel turns above a carousel, a brass band and dancing crowds. |
| Mango Hollow | `grove` | Bananas ride a cableway to a bamboo packing hall while mangoes tumble down the chute. |
| Crimson Heights | `altiplano` | Cable cars climb over crimson quinoa terraces while dancers whirl in an Andean market square. |
| Mustard Works | `makers` | A cutaway makers' hall of carpentry, printing and seed drawers beside a wind-driven granary tower. |
| Sunwell Oasis | `oasis` | A camel caravan crosses the sand below a jade spring, adobe terraces and a solar tower. |
| Cinder Springs | `geyser` | A geyser erupts over turquoise terraces where bathers play ball and a ropeway hauls eggs up to cook. |
| Vintage Terraces | `vineyard` | Harvest day on steep wine terraces, where treaders stomp in step and the great press turns. |
| Kite Meadow Farm | `farm` | Lunch under the oak while great wind kites sweep over the pasture and the harvest cart rolls by. |
| Emberfall Gorge | `gorge` | A waterfall turns the cider mill on harvest day, among blazing maples, apple sorters and sack races. |
| Blossom Vale | `sakura` | Drums and dancers fill a cherry valley where rice is planted below a timber lookout tower. |

## What is where

- `src/engine/`: the renderer. It models each island in 3D, lights it, and turns that into washes, hatching and pencil strokes.
- `src/schemes.blood`: the eight pigments every island is painted with, and the few that each island uses.
- `src/world/`: shared building blocks for ground, plants, buildings, energy and motion.
- `src/folk/`: the people and animals, their clothes and what they do.
- `src/rooms/`: the islands. Each has a main file and several more that begin with the same name.
- `src/music/`: the film's score and the instruments that play it.
- `page/`: the finished drawings, packed for the browser. `city.js`, `moving.js` and `guide.js` load them, place them and handle input. The inking runs as Blood compiled to WebAssembly.
- `pictures/`: every island as a large square picture, and the whole sheet. `pictures/for-x/` has the same as JPEGs under 5 MB, ready to post.
- `film/`: the 60-second square film, its music, and the scripts that record it.

The PNG pictures, the film and its music are too large for the repository, so they are not in it. The commands below make them again.

## Draw it again

You need Blood 0.0.25 in `~/.blood` or on your path.

    ./build.sh                      the page and the pictures
    ./build.sh page commons         only one island, for the page
    ./build.sh pictures             only the large pictures
    ./build.sh film                 the film and its music
    blood test                      checks on the shared helpers

Drawing everything takes a while. `.tools/` holds the built drawing program. If Blood cannot find a linker for WebAssembly, set `BLOOD_WASM_LD` to the path of `wasm-ld`.

## Change an island or add one

After a change, run `./build.sh page NAME` and reload the page. One meter is one unit, and each island stands on a square of ground 24 meters across.

A new island needs a line in `places`, `make`, `move_part` and `move_carried` in `src/sheet.blood`, lines in `src/casts.blood`, a scheme in `src/schemes.blood`, an entry in `page/guide.js`, and its name in `build.sh`.

## The film and its music

    ./build.sh film

`film/shots.mjs` lists the shots: which island, where to look, how long, and when. A bar of the music lasts two and a half seconds, and there are 24 bars. Recording needs Google Chrome, Node and Apple's Swift compiler.

## License

[MIT](LICENSE)
