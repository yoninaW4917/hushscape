# HUSHSCAPE

An interactive ambient world. Five illustrated places where the things you can see are the things you can hear: touch the cloud and it rains, touch the logs and the fire catches, touch the sea and the waves begin.

There is no music and there are no recordings. Every sound is synthesised on your computer, and every picture is painted by code when you arrive.

| World | Things to touch |
| --- | --- |
| Rainy Room | rain, window glass, distant thunder, wind, clock, candles, desk lamp, a sleeping cat |
| Forest | leaves, birds, stream, grass, rain cloud, night insects |
| Ocean | waves, shore, breeze, gulls, rain, lighthouse |
| Winter Cabin | fireplace, snowstorm, pines, falling snow, creaking floor |
| Dreamscape | white, pink and brown noise (the three planets), clouds, stars, moon, drifting motes |

Each world has a day, a sunset and a night. Scroll over something that is sounding to give it more or less. Mix, save and rename soundscapes from the mixer, and set a sleep timer that fades everything out. Everything is remembered on your own device. There is no account and nothing is sent anywhere.

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

Then open <http://localhost:1420>.

For the desktop app you also need [Rust](https://rustup.rs) and, on Windows, the Microsoft C++ Build Tools ([details](https://tauri.app/start/prerequisites/)).

```bash
npm run app:dev
```

## Build it

| Command | Result |
| --- | --- |
| `npm run build` | The web app, in `dist/`. Host the folder anywhere static. |
| `npm run app:build` | An installer for the computer you are on |
| `npm run app:build:mac-intel` | `.app` and `.dmg` for Intel Macs |
| `npm run app:build:mac-silicon` | `.app` and `.dmg` for Apple Silicon Macs |
| `npm run app:build:windows` | `.exe` and `.msi` installers (run on Windows) |

Installers land in `src-tauri/target/<target>/release/bundle/`. Either Mac can build for the other after `rustup target add x86_64-apple-darwin` or `rustup target add aarch64-apple-darwin`. A release build needs several gigabytes of free disk space.

**Without installing Rust:** the [Build workflow](.github/workflows/build.yml) makes all three installers on GitHub. Push a branch such as `release/1.0.0` or a tag such as `v1.0.0`, or run it from the Actions tab once it is on `main`, and download them from the finished run.

The installers are not signed with a paid developer certificate, so the first launch shows a warning. On macOS, allow it under System Settings > Privacy & Security. On Windows, choose More info > Run anyway.

## Supported platforms

- macOS 12.3 or newer, Intel and Apple Silicon
- Windows 10 and 11
- Any current browser with WebGL 2

"Keep the screen on" appears in the settings only where the browser or system webview supports it.

## Keys

`Space` pause, `F` fullscreen, `M` mixer, `W` worlds, `1`-`5` go to a world, `T` time of day, `S` sleep timer, `H` show what can be touched, `Up`/`Down` volume, `,` settings, `Esc` close. Every object can also be reached with `Tab` and switched with `Enter`.

## Technology

Tauri 2, React 19, TypeScript, Vite, Zustand for state, Motion for panel transitions, WebGL 2 for the pictures and the Web Audio API for the sound.

## How it is put together

```
src/
  state/      what exists (catalog), what is remembered (model, persistence), what is happening (store)
  audio/      the sound engine; knows nothing about React
    synthesis/  pure functions that make sound buffers, run in workers
    voices/     how each sound behaves over time
  engine/     the WebGL renderer, frame loop, camera and hit testing
    shaders/    rain, sea, fire, sky, snow...
  paint/      brushes for painting trees, rock, grass and so on
  scenes/     the five worlds, as data
  core/       random numbers, noise, colour, and the shared weather clock
  platform/   the differences between desktop and browser
  ui/         the interface
  app/        ties it together: shortcuts, sleep timer, idle detection
src-tauri/    the desktop shell
```

### Sound

```
recipe (worker) -> buffer -> voice -> fade -> fader -> master -> hush -> limiter -> speakers
```

- **Recipes** in `synthesis/` are pure functions of a seed and a sample rate. Rain is thousands of placed drops, thunder is many overlapping cracks, each duller as it arrives from further away, birds are frequency sweeps with a syrinx's timing. Two workers render them on demand.
- **Voices** combine loops, slow modulation and scheduled one-shots. Loop lengths are unrelated on purpose, so mixes do not audibly repeat.
- **The library** counts references to buffers. Unused ones are dropped after 20 seconds, or at once when more than 90 MB is held.
- **Scheduling** runs from a worker heartbeat and plans further ahead when the window is hidden, so sound carries on in the background.
- **Pausing** fades out and then suspends the audio context, so a paused world uses no audio CPU.
- **The weather clock** (`core/weather.ts`) gives wind and waves as pure functions of time. The renderer and the audio engine both read it, which is why a gust bends the trees as you hear it. One-off sounds such as thunder and bird calls announce themselves so the picture can answer.

### Pictures

Each world is a list of layers on a 1600 x 1000 stage. Still things are painted once to textures. After that the GPU does the work: light, fog, sway, parallax and particles. The picture runs at 60 frames a second while you are active, 30 once you settle, and not at all while hidden. In Balanced quality it lowers its resolution if the computer cannot keep up.

## Adding a sound

1. Add its id to `SoundId` and its name, scale and defaults to `SOUNDS` in `src/state/catalog.ts`. The prefix is the world it belongs to, for example `forest.frogs`.
2. If it needs a new texture, write a function returning `[left, right]` in `src/audio/synthesis/` and register it in `recipes.ts`. The tests check every registered recipe automatically.
3. Map the id to a voice in `src/audio/voices/index.ts`. `WindVoice`, `RainVoice` and the voices in `events.ts` cover most behaviour, or extend `Voice`.
4. Add an entry to `objects` in the scene, with the areas that respond and an anchor for its label.
5. Make it visible: use `f.on('forest.frogs')` or `f.power(...)` in a layer.

TypeScript reports an error until steps 1 and 3 agree.

## Adding a world

1. Add the id to `EnvId`, and an entry to `ENVIRONMENTS`, in `src/state/catalog.ts`.
2. Create `src/scenes/<id>.ts` exporting a `SceneDef`: three palettes with identical keys, `layers` from back to front, and `objects`. `ocean.ts` is a good one to read first.
3. Register it in `src/scenes/index.ts`.
4. Add a picture for the chooser to `src/assets/worlds/` and `src/ui/Arches.tsx`. In development, `hush.world.snapshot()` in the console returns the current frame as an image. The arches are laid out for five; adjust `.arches` in `src/styles/app.css`.

## Tests

```bash
npm test
```

They cover the spectrum of each noise colour, every sound recipe, the weather clock, saved data (including damaged data) and soundscapes.

## Licence

MIT. The typeface is [Averia Serif Libre](http://iotic.com/averia/) by Dan Sayers, under the SIL Open Font License.
