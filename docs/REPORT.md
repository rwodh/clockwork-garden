# The Clockwork Garden — Project Report

**The final report is the PDF: [`docs/report/The_Clockwork_Garden_Report.pdf`](report/The_Clockwork_Garden_Report.pdf)**
(source: [`docs/report/report.html`](report/report.html) + `report.css`; rebuild with `node scripts/report-pdf.mjs`).
Screenshots used in it: [`reports/screens/final/`](../reports/screens/final/) (2560×1440, full quality).

This page is a short summary of that PDF. The previous Markdown report, written for the v1.0 presentation build,
is in the Git history at tag `v1.0`; its numbers (149 draw calls, 744.5 kB bundle, 95.6 s Story) are out of date.

Live: <https://clockwork-garden.pages.dev/> · Repository: github.com/rwodh/clockwork-garden · Source tag: `v1.5`

## Abstract

*The Clockwork Garden* is a short, wordless real-time 3D story that runs in any WebGL 2 browser. A small robot, Tiko,
restores a frozen floating garden by repairing a windmill, a fountain and a greenhouse; each repair sends a wave of colour
across the grey island, and the third triggers a finale. One world supports three modes (Story, Explore, Interact), and
Story and Interact call the same `repair(id)` action. Apart from the CC0 robot model, every mesh, texture, shader,
animation and sound is generated in code. The application is plain JavaScript on three.js 0.187 with GLSL injected into
built-in materials.

## Contents of the PDF

1. Introduction · 2. Objectives · 3. Background · 4. System design (architecture diagram, single state, shared
`repair(id)`, modes, hooks) · 5. Implementation (16 techniques, each with formula, file and figure) · 6. Tools and assets ·
7. Testing and verification (smoke harness, acceptance tests with when and where each was last run) · 8. Results
(gallery, measurements) · 9. Development process and use of AI tools · 10. Limitations and future work ·
11. Conclusion · References · Appendix A: how to run, URL parameters, controls.

## Key numbers (v1.5; details and measuring environment in the PDF, Table "Measurements")

| Measurement | Value |
|---|---|
| JS bundle | 818.07 kB (219.08 kB gzip); CSS 7.79 kB (2.52 kB gzip); model 464.0 kB |
| Draw calls / triangles, start camera, 1366×768, full quality | 158 frozen / 159 restored calls, 98,996 triangles (budget 165 / 400 k) |
| Story length | 96.62 s; chapters start 0.05 / 18.45 / 36.42 / 58.95 s |
| Frame rate | headless on an integrated Radeon GPU: 60 fps (vsync cap) at 1366×768, 91–94 uncapped; 1920×1080 overview 59–75, Heart Tree close-up 57–61 uncapped. Presentation laptop **not measured** |

The examiner's map of every graphics concept to its file and formula is [`docs/CG_CONCEPTS.md`](CG_CONCEPTS.md);
verification evidence and every known issue are in [`reports/STATUS.md`](../reports/STATUS.md).
