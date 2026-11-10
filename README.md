# The Clockwork Garden

A small, frozen Three.js garden built for a Computer Graphics course. The current checkpoint is m1: the world, static machines, Tiko, and Explore camera are in place. Repairs, restoration waves, Story and Interact behavior are still in progress.

## Run locally

Requires Node.js `^20.19.0 || >=22.12.0`.

```sh
npm install
npm run dev
```

Build and preview the production files with:

```sh
npm run build
npm run preview
```

The optional headless check expects Chrome at `C:/Program Files/Google/Chrome/Application/chrome.exe` or a `CHROME_PATH` override. Start the preview server first, then run `npm run smoke`. It uses SwiftShader/WebGL 2, waits for the scene, checks browser errors and URL parameters, and saves screenshots in `reports/screens/`.

## Controls

- Drag to orbit; wheel to zoom.
- Use the Story / Explore / Interact buttons to change the selected mode. At m1 only Explore camera behavior is implemented.
- URL options include `mode=story|explore|interact`, `repaired=101`, `autostart=1`, `ui=0`, and `cam=x,y,z`.

See [SPEC.md](./SPEC.md) for the complete requirements and [reports/STATUS.md](./reports/STATUS.md) for verified progress.
