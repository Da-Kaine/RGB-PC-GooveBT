## 2026-06-17 - Portable Build Configuration
**Learning:** Adding 'portable' for Windows and 'AppImage' for Linux to `electronBuilder.builderOptions` in `vue.config.js` enables the generation of standalone executables.
**Action:** Always include both targets when requested to make an app 'portable' to cover major desktop platforms.

## 2024-05-23 - Real-time Image Processing in Renderer
**Learning:** For high-frequency screen analysis in Electron, bypassing the desktopCapturer and using a persistent Canvas with getImageData is significantly faster than sharp.
**Action:** Prefer native Canvas API for real-time video stream analysis to avoid Base64/Buffer conversion overhead.
