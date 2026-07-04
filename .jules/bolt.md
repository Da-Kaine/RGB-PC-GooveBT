## 2026-06-17 - Portable Build Configuration
**Learning:** Adding 'portable' for Windows and 'AppImage' for Linux to `electronBuilder.builderOptions` in `vue.config.js` enables the generation of standalone executables.
**Action:** Always include both targets when requested to make an app 'portable' to cover major desktop platforms.

## 2026-07-04 - Native Canvas for Real-time Video Analysis
**Learning:** In Electron renderer processes, the native Canvas API is significantly faster than Node.js-based image processing libraries like 'sharp' for high-frequency video frame analysis. Using 'getImageData' with 'willReadFrequently: true' avoids expensive base64/buffer encoding/decoding and native bridge crossings.
**Action:** Prefer synchronous Canvas API pixel manipulation over asynchronous external libraries for real-time synchronization tasks.
