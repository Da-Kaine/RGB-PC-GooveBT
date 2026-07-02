## 2026-06-17 - Portable Build Configuration
**Learning:** Adding 'portable' for Windows and 'AppImage' for Linux to `electronBuilder.builderOptions` in `vue.config.js` enables the generation of standalone executables.
**Action:** Always include both targets when requested to make an app 'portable' to cover major desktop platforms.

## 2026-10-24 - Canvas-based Real-time Video Sync
**Learning:** Reusing a single persistent canvas with `willReadFrequently: true` and using synchronous `getImageData` for average color calculation is significantly faster than using `sharp` or `toDataURL` in high-frequency loops.
**Action:** Favor native Canvas API and direct pixel manipulation over expensive image encoding/decoding and library overhead in performance-critical paths.
