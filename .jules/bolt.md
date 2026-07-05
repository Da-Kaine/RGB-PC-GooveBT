## 2026-06-17 - Portable Build Configuration
**Learning:** Adding 'portable' for Windows and 'AppImage' for Linux to `electronBuilder.builderOptions` in `vue.config.js` enables the generation of standalone executables.
**Action:** Always include both targets when requested to make an app 'portable' to cover major desktop platforms.

## 2026-07-05 - Native Canvas for Real-time Color Analysis
**Learning:** High-frequency video frame analysis in Electron's renderer process is extremely slow when using 'sharp' or other native modules that require PNG/Buffer encoding. Encoding a 100ms interval stream to PNG and back to Buffer consumes significant CPU and introduces latency.
**Action:** Use a persistent HTML5 Canvas with 'willReadFrequently: true' and 'getImageData()' for direct pixel access. This allows synchronous, low-overhead color analysis entirely within the renderer process, bypassing the need for expensive encoding and cross-boundary native module calls.
