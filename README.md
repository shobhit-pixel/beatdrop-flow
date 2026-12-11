# Beatdrop Flow

Beatdrop Flow turns an audio file into a continuous, beat-synced 3D marble film. Audio is decoded and analyzed locally. The web app uses typed React components, Three.js PBR rendering, a Web Worker for spectral analysis, IndexedDB for the current draft, and WebCodecs to encode video and sound.

## Open the studio

[Open the studio](https://shobhit-pixel.github.io/beatdrop-flow/) in Chrome or Edge. To develop locally, extract [the full source project](./Beatdrop-Flow-Source.zip), open its `beatdrop-flow` folder, and run the following with Node.js 22.12 or newer.

```sh
npm ci
npm run dev
```

Click **Load demo** or **Choose audio**. Use the waveform to seek. **In** and **Out** control the part of the song that will be exported. **Camera pace** changes camera movement at the original song speed. **Polish** changes shadows, reflections and reactive details. **Shuffle course** creates a new seeded layout using the same beat times.

Choose an output size and 24, 30, or 60 fps, then select **Export video**. Auto uses H.264/AAC MP4 when available and VP9 or VP8/Opus WebM otherwise. Export renders independently of playback speed. Full 3D export needs WebGL 2 and WebCodecs. The app uses a 2D compatibility preview when WebGL 2 is disabled.

The current audio and settings are saved to IndexedDB when the browser permits local storage. Loading a new track replaces the current draft. Browser settings can limit persistence for a file opened directly.

## Source layout

- `src/audio` decodes audio, finds beats in a worker, and drives playback using the audio clock.
- `src/scene` creates the course, evaluates parabolic bounce arcs, positions the continuous camera, and renders the scene.
- `src/export` renders at the chosen frame times and encodes synchronized video and audio.
- `src/project.ts` defines presets, project settings, and local persistence.

```sh
npm test
npm run build
npm run preview
npm run review
```

The production build in `dist/` uses relative paths for GitHub Pages. The standalone review build is emitted to `review/Beatdrop-Flow.html`.

For frame capture, open `?render&size=vertical` or `?render` and wait for `window.beatdrop`. Then call `window.beatdrop.renderAt(seconds)` to draw a deterministic frame. Use `await window.beatdrop.loadAudio(arrayBuffer)` to replace the built-in demo, or `renderFrame(frame, fps)` to step through it. `info()` returns the dimensions, duration, and beat times.
