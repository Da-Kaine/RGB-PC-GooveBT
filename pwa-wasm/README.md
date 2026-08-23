# RGB-PC WebAssembly Progressive Web App (PWA)

This folder contains a standalone Progressive Web App (PWA) implementation of RGB-PC written using low-level WebAssembly Text Format (`.wat`).

## Features

- **Low-Level WebAssembly Core (`govee.wat`)**:
  - Direct WASM binary command formatting for Govee BLE protocol (Power, Brightness, Solid Color, Segments, Scenes, Music modes).
  - Fast XOR checksum calculation in WASM memory.
  - High-performance RGB pixel buffer averaging for real-time display sync inside WASM linear memory.
- **Progressive Web App (PWA)**:
  - Full offline capability using Service Worker (`sw.js`) and Cache Storage API.
  - Installable on mobile and desktop browsers via `manifest.json`.
- **Pure Web APIs**:
  - Web Bluetooth (`navigator.bluetooth`) for direct GATT communication with Govee LED strips.
  - Screen Capture (`navigator.mediaDevices.getDisplayMedia`) for real-time ambient screen sync.

## Architecture & Memory Layout

The WebAssembly module uses a single linear memory page (64KB):

- `0..19`: Command output buffer (20-byte BLE packet sent directly to characteristic).
- `32..35`: Resulting RGB average output bytes `[R, G, B]`.
- `1024..`: Pixel data buffer (RGBA bytes copied directly from Canvas `getImageData`).

### Key WASM Exported Functions:
- `calculate_checksum(ptr, len)` -> returns XOR checksum byte.
- `build_power_cmd(out_ptr, state)` -> formats 20-byte power command.
- `build_brightness_cmd(out_ptr, level)` -> formats 20-byte brightness command.
- `build_color_cmd(out_ptr, r, g, b)` -> formats 20-byte solid color command.
- `build_segment_cmd(out_ptr, seg_lo, seg_hi, r, g, b)` -> formats 20-byte segment command.
- `build_mode_cmd(out_ptr, category, mode_id)` -> formats 20-byte scene/music command.
- `calculate_average_rgb(pixel_ptr, num_pixels, out_rgb_ptr)` -> averages RGBA pixels in WASM memory.

## Building the WebAssembly Module

To compile `govee.wat` into binary `govee.wasm`:

```bash
node pwa-wasm/build.js
```

This uses `wat2wasm` (via `wabt`) to build `govee.wasm` and verifies packet output.

## Running / Serving the PWA

Because Web Bluetooth and Service Workers require HTTPS or `localhost`:

```bash
# Serve the pwa-wasm directory using any static web server
npx serve pwa-wasm
```

Open `http://localhost:3000` (or the served URL) in Google Chrome, Microsoft Edge, or Opera.
