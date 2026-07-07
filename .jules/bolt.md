## 2026-06-17 - Portable Build Configuration
**Learning:** Adding 'portable' for Windows and 'AppImage' for Linux to `electronBuilder.builderOptions` in `vue.config.js` enables the generation of standalone executables.
**Action:** Always include both targets when requested to make an app 'portable' to cover major desktop platforms.

## 2024-05-15 - Synchronous Real-time Color Analysis
**Learning:** In Electron renderer processes, the roundtrip of converting canvas to DataURL/Buffer to use native modules like `sharp` for high-frequency (10fps+) analysis creates significant CPU and memory overhead. Direct `getImageData` with `willReadFrequently: true` is an order of magnitude faster for small regions.
**Action:** Prefer the native Canvas API for real-time pixel processing when capture resolution is constrained.
