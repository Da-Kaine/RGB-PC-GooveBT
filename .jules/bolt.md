## 2026-06-17 - Portable Build Configuration
**Learning:** Adding 'portable' for Windows and 'AppImage' for Linux to `electronBuilder.builderOptions` in `vue.config.js` enables the generation of standalone executables.
**Action:** Always include both targets when requested to make an app 'portable' to cover major desktop platforms.

## 2024-05-24 - Canvas-based Real-time Image Analysis
**Learning:** For high-frequency image processing in Electron/Web applications (e.g., LED screen sync), using the native Canvas API with `willReadFrequently: true` and synchronous pixel averaging is significantly faster than using external libraries like `sharp`. It eliminates expensive serialization (toDataURL), buffer conversions, and IPC/native overhead.
**Action:** Prefer Canvas API for real-time analysis tasks that occur on every frame.
