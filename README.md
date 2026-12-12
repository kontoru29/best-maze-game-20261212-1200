# Lantern Atlas

[![make.fun bounty](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/kontoru29/best-maze-game-20261212-1200/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/kontoru29/best-maze-game-20261212-1200/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A lantern keeper crosses five dusk gardens of stone and hedge to relight
the beacon at the heart of each maze. The beacon wakes only for a keeper
holding every star shard, and the shards wait at the far ends of the
longest wrong turns.

## How it plays

Every garden is generated from a seed shown on screen, so the same seed
always grows the same maze. Fog softens everything beyond your lantern
radius, while the parchment atlas beside the garden fills in only where
your light has truly been. Each run is timed and counted: elapsed time,
moves against par, backtracks, and how much of the map you have drawn.

Tools change the route. Brass keys open gates that shortcut the true
path. Chalk marks persist on stone and atlas, and a sentry that catches
you returns you to your last mark at a cost in seconds. A lantern flare
briefly reveals a wide circle and lets the atlas drink it in, and star
shards refill your flare charges. Thorn dead ends sting for five
seconds, and moss thickens on the hedges where corridors are about to
die, so a dead end can be felt coming if you watch the walls. The
golden beacon throws a soft pillar of light, so the way out is always
findable even when it is not yet reachable.

Later gardens grow wider, loop back on themselves more often, darken,
and add gates and patrolling sentries. Finishing a garden scores your
time, your moves against par, your shards and your backtracks, and
earns a keeper rank. Finishing all five ends the long night with
campaign totals.

## Controls

WASD or arrow keys walk, with buffered turns for smooth cornering.
Clicking a tile your atlas has drawn strolls there along explored
corridors. Space spends a flare, C drops chalk, R restarts the garden,
P or Escape pauses, M toggles sound, and number keys jump to gardens
you have unlocked. Enter advances after a beacon is relit.

## Running it

The game is plain static files with no build step and no network
requests. Serve the game folder with any static file server and open it
in a desktop browser:

    cd game
    python3 -m http.server 8080

Then visit localhost on port 8080. Optional address parameters pick a
seed or garden, stage the screenshot scenes, or run the built in auto
test that plays the first garden through the real movement rules and
reports the result in the page title.

To build the make.fun hand in bundle with Node 22:

    mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

That copies the game and screenshots into the output folder and writes
dossier.json beside them.

## Layout

The source is split by job under game/src: configuration and palette,
seeded randomness, garden definitions, maze generation and route
finding, run state and rules, the parchment atlas, rendering, input,
synthesised sound, and the boot module that ties screens together.
Sound is generated with WebAudio; there are no audio files, no images
and no external assets of any kind.
