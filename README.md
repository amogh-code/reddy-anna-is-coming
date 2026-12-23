# Reddy Anna Is Coming

Drive an auto through the real Bengaluru. Reddy Anna is five minutes away. He has been five minutes away since Tuesday.

**Play: https://amogh-code.github.io/reddy-anna-is-coming/**

Built by Amogh Sai Krishnan. [All my cool projects](https://amogh-code.github.io/)

![Title](shots/cover.jpg)

## Controls

| | |
|---|---|
| Drive | W A S D or arrows, Space to brake |
| Horn | H |
| Haggle | 1 2 3 4 |
| Camera | C, drag to look around |
| Phone with live city charts | P |
| Radio | R |
| Big map | M |
| Next story | Enter |
| Put me back on the road | T |

## How it is made

- `pipeline/` turns open map data into 6,741 city tiles of 512 m: 1.46 million buildings with measured heights, 3.1 million trees placed from a canopy height map, roads, flyovers and terrain.
- `src/` is the game and its own WebGL2 renderer: deferred shading, moving clouds, wet roads with reflections, potholes, live traffic that squeezes through gaps, and the story.
- Every voice is synthetic and every line is original. No recording of a real person is used. Reddy Anna here is an invented character.

Build: `node build.mjs --min` (needs esbuild).

## Data and credits

- Buildings, roads, land use: Overture Maps Foundation, OpenStreetMap contributors (ODbL), Google Open Buildings (CC BY 4.0 / ODbL)
- Building heights: Google Open Buildings 2.5D Temporal (CC BY 4.0)
- Tree canopy height: Meta and World Resources Institute (CC BY 4.0)
- Terrain: Mapzen terrain tiles on AWS Open Data
- People: Microsoft Rocketbox avatars (MIT), re-dressed and re-rigged for this game
- Surface textures: Poly Haven (CC0)
- Fonts: Baloo Tamma 2, Anton (SIL Open Font License)
- Voices: svara-tts-v1 (Apache-2.0)
- Live weather and air: Open-Meteo (CC BY 4.0). Rupee rate: Frankfurter. Bitcoin: CoinGecko
- Congestion by hour is a typical day, shaped on TomTom Traffic Index 2025. It is not live.

## The start page

`index.html` is the start page: what this is, how to use it, then Start. The project itself is `play.html` beside it. The start page is written by [`start/make.mjs`](https://github.com/amogh-code/amogh-code.github.io/tree/main/start) in the home page repo, so change it there. Links with a `?` or `#` skip straight to `play.html`.
