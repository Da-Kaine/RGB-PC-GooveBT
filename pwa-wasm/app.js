// WebAssembly Progressive Web App for Govee LED Strips
let wasmInstance = null;
let wasmMemory = null;

// Web Bluetooth state
let bluetoothDevice = null;
let gattServer = null;
let commandCharacteristic = null;
let keepAliveInterval = null;
let isPowerOn = false;
let currentBrightness = 100;

// Screen capture & sync state
let syncStream = null;
let syncCanvas = null;
let syncCtx = null;
let isSyncing = false;
let deferredPrompt = null;

// Govee Bluetooth UUIDs
const SERVICE_UUID = "00010203-0405-0607-0809-0a0b0c0d1910";
const CHARACTERISTIC_UUID = "00010203-0405-0607-0809-0a0b0c0d2b11";

// Preset mappings
const SCENE_MAP = {
  sunrise: { cat: 0x04, id: 0x00 },
  sunset: { cat: 0x04, id: 0x01 },
  movie: { cat: 0x04, id: 0x04 },
  dating: { cat: 0x04, id: 0x05 },
  romantic: { cat: 0x04, id: 0x07 },
  candlelight: { cat: 0x04, id: 0x09 },
  snowflake: { cat: 0x04, id: 0x0f },
  rainbow: { cat: 0x04, id: 0x16 },
};

const MUSIC_MAP = {
  energetic: { cat: 0x13, id: 0x05 },
  spectrum: { cat: 0x13, id: 0x04 },
  rythm: { cat: 0x13, id: 0x03 },
  separation: { cat: 0x13, id: 0x32 },
  rolling: { cat: 0x13, id: 0x06 },
};

// Segment mappings for 15-segment LED strips
const SEGMENTS_MAP = {
  1: { lo: 0x01, hi: 0x00 },
  2: { lo: 0x02, hi: 0x00 },
  3: { lo: 0x04, hi: 0x00 },
  4: { lo: 0x08, hi: 0x00 },
  5: { lo: 0x10, hi: 0x00 },
  6: { lo: 0x20, hi: 0x00 },
  7: { lo: 0x40, hi: 0x00 },
  8: { lo: 0x80, hi: 0x00 },
  9: { lo: 0x00, hi: 0x01 },
  10: { lo: 0x00, hi: 0x02 },
  11: { lo: 0x00, hi: 0x04 },
  12: { lo: 0x00, hi: 0x08 },
  13: { lo: 0x00, hi: 0x10 },
  14: { lo: 0x00, hi: 0x20 },
  15: { lo: 0x00, hi: 0x40 },
};

// Initialize PWA and load WASM
document.addEventListener("DOMContentLoaded", async () => {
  registerServiceWorker();
  setupPWAInstallPrompt();
  await initWasm();
  setupUIEventListeners();
});

// Register Service Worker
function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js')
      .then(reg => console.log('[PWA] Service Worker registered:', reg.scope))
      .catch(err => console.error('[PWA] Service Worker registration failed:', err));
  }
}

// PWA Install Prompt handling
function setupPWAInstallPrompt() {
  const installBtn = document.getElementById('pwaInstallBtn');
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installBtn) installBtn.style.display = 'inline-flex';
  });

  if (installBtn) {
    installBtn.addEventListener('click', async () => {
      if (!deferredPrompt) return;
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log('[PWA] Install prompt outcome:', outcome);
      deferredPrompt = null;
      installBtn.style.display = 'none';
    });
  }
}

// Initialize WASM Module
async function initWasm() {
  try {
    const response = await fetch('./govee.wasm');
    const wasmBytes = await response.arrayBuffer();
    const { instance } = await WebAssembly.instantiate(wasmBytes);
    wasmInstance = instance;
    wasmMemory = new Uint8Array(wasmInstance.exports.memory.buffer);
    console.log('[WASM] govee.wasm loaded and initialized successfully');
  } catch (err) {
    console.error('[WASM] Failed to load WASM module:', err);
  }
}

// Write WASM formatted command buffer (20 bytes at offset 0) to BLE
async function sendWasmBuffer() {
  if (!commandCharacteristic || !gattServer || !gattServer.connected) {
    console.warn('[BLE] Device not connected');
    return;
  }
  try {
    // Re-bind Uint8Array view in case memory grew
    wasmMemory = new Uint8Array(wasmInstance.exports.memory.buffer);
    const packetSlice = wasmMemory.slice(0, 20);
    await commandCharacteristic.writeValueWithoutResponse(packetSlice);
  } catch (err) {
    console.error('[BLE] Send error:', err);
  }
}

// UI Event Listeners
function setupUIEventListeners() {
  const scanBtn = document.getElementById('scanBtn');
  const disconnectBtn = document.getElementById('disconnectBtn');
  const powerBtn = document.getElementById('powerBtn');
  const brightnessRange = document.getElementById('brightnessRange');
  const colorPicker = document.getElementById('colorPicker');
  const applyColorBtn = document.getElementById('applyColorBtn');
  const toggleSyncBtn = document.getElementById('toggleSyncBtn');

  scanBtn.addEventListener('click', connectBluetoothDevice);
  disconnectBtn.addEventListener('click', disconnectBluetoothDevice);

  powerBtn.addEventListener('click', togglePower);
  brightnessRange.addEventListener('input', handleBrightnessChange);

  colorPicker.addEventListener('input', (e) => {
    document.getElementById('colorHexText').value = e.target.value.toUpperCase();
  });

  applyColorBtn.addEventListener('click', () => {
    const hex = colorPicker.value;
    applySolidColorHex(hex);
  });

  // Color Swatches
  document.querySelectorAll('.swatch').forEach(swatch => {
    swatch.addEventListener('click', () => {
      const color = swatch.getAttribute('data-color');
      colorPicker.value = color;
      document.getElementById('colorHexText').value = color.toUpperCase();
      applySolidColorHex(color);
    });
  });

  // Scene presets
  document.querySelectorAll('[data-scene]').forEach(btn => {
    btn.addEventListener('click', () => {
      const sceneKey = btn.getAttribute('data-scene');
      if (SCENE_MAP[sceneKey]) {
        const { cat, id } = SCENE_MAP[sceneKey];
        wasmInstance.exports.build_mode_cmd(0, cat, id);
        sendWasmBuffer();
      }
    });
  });

  // Music presets
  document.querySelectorAll('[data-music]').forEach(btn => {
    btn.addEventListener('click', () => {
      const musicKey = btn.getAttribute('data-music');
      if (MUSIC_MAP[musicKey]) {
        const { cat, id } = MUSIC_MAP[musicKey];
        wasmInstance.exports.build_mode_cmd(0, cat, id);
        sendWasmBuffer();
      }
    });
  });

  toggleSyncBtn.addEventListener('click', toggleScreenSync);
}

// Bluetooth Connection
async function connectBluetoothDevice() {
  try {
    updateStatus('connecting', 'Scanning...');
    bluetoothDevice = await navigator.bluetooth.requestDevice({
      optionalServices: [
        SERVICE_UUID,
        "f000ffc0-0451-4000-b000-000000000000",
        "00001800-0000-1000-8000-00805f9b34fb"
      ],
      acceptAllDevices: true
    });

    bluetoothDevice.addEventListener('gattserverdisconnected', onDisconnected);
    gattServer = await bluetoothDevice.gatt.connect();
    const service = await gattServer.getPrimaryService(SERVICE_UUID);
    commandCharacteristic = await service.getCharacteristic(CHARACTERISTIC_UUID);

    updateStatus('connected', bluetoothDevice.name || bluetoothDevice.id);
    enableControls(true);

    // Start WASM keep-alive loop
    startKeepAlive();
  } catch (err) {
    console.error('[BLE] Connection failed:', err);
    updateStatus('disconnected', 'No Device Selected');
    enableControls(false);
  }
}

function disconnectBluetoothDevice() {
  if (bluetoothDevice && bluetoothDevice.gatt.connected) {
    bluetoothDevice.gatt.disconnect();
  }
  onDisconnected();
}

function onDisconnected() {
  stopKeepAlive();
  stopScreenSync();
  updateStatus('disconnected', 'No Device Selected');
  enableControls(false);
}

function startKeepAlive() {
  stopKeepAlive();
  keepAliveInterval = setInterval(() => {
    if (gattServer && gattServer.connected && wasmInstance) {
      wasmInstance.exports.build_keepalive_cmd(0);
      sendWasmBuffer();
    }
  }, 2000);
}

function stopKeepAlive() {
  if (keepAliveInterval) {
    clearInterval(keepAliveInterval);
    keepAliveInterval = null;
  }
}

// Control Handlers
function togglePower() {
  isPowerOn = !isPowerOn;
  const powerBtn = document.getElementById('powerBtn');
  powerBtn.textContent = isPowerOn ? 'ON' : 'OFF';
  if (isPowerOn) {
    powerBtn.classList.add('active');
  } else {
    powerBtn.classList.remove('active');
  }

  wasmInstance.exports.build_power_cmd(0, isPowerOn ? 1 : 0);
  sendWasmBuffer();
}

let brightnessTimeout = null;
function handleBrightnessChange(e) {
  const val = parseInt(e.target.value, 10);
  document.getElementById('brightnessVal').textContent = `${val}%`;
  currentBrightness = val;

  if (brightnessTimeout) clearTimeout(brightnessTimeout);
  brightnessTimeout = setTimeout(() => {
    wasmInstance.exports.build_brightness_cmd(0, val);
    sendWasmBuffer();
  }, 50);
}

function applySolidColorHex(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);

  wasmInstance.exports.build_color_cmd(0, r, g, b);
  sendWasmBuffer();
}

// Screen Sync implementation leveraging WASM pixel averaging
async function toggleScreenSync() {
  if (isSyncing) {
    stopScreenSync();
  } else {
    await startScreenSync();
  }
}

async function startScreenSync() {
  try {
    syncStream = await navigator.mediaDevices.getDisplayMedia({
      video: { width: { max: 100 } },
      audio: false
    });

    const video = document.getElementById('hiddenVideo');
    video.srcObject = syncStream;
    await video.play();

    isSyncing = true;
    const toggleSyncBtn = document.getElementById('toggleSyncBtn');
    toggleSyncBtn.textContent = '⏹ Stop Display Sync';
    toggleSyncBtn.classList.replace('btn-accent', 'btn-danger');

    runSyncLoop();
  } catch (err) {
    console.error('[Sync] Display media failed:', err);
    stopScreenSync();
  }
}

function stopScreenSync() {
  isSyncing = false;
  if (syncStream) {
    syncStream.getTracks().forEach(track => track.stop());
    syncStream = null;
  }
  const toggleSyncBtn = document.getElementById('toggleSyncBtn');
  if (toggleSyncBtn) {
    toggleSyncBtn.textContent = '▶ Start Display Sync';
    toggleSyncBtn.classList.replace('btn-danger', 'btn-accent');
  }
}

async function runSyncLoop() {
  const video = document.getElementById('hiddenVideo');
  if (!syncCanvas) {
    syncCanvas = document.createElement('canvas');
    syncCtx = syncCanvas.getContext('2d', { willReadFrequently: true });
  }

  const colorViewer = document.getElementById('colorViewer');
  colorViewer.innerHTML = '';
  const segmentBoxes = {};
  for (let i = 1; i <= 15; i++) {
    const box = document.createElement('div');
    box.className = 'color-box';
    box.style.backgroundColor = '#000000';
    colorViewer.appendChild(box);
    segmentBoxes[i] = box;
  }

  while (isSyncing && syncStream && video.videoWidth > 0) {
    const startTime = performance.now();

    if (syncCanvas.width !== video.videoWidth || syncCanvas.height !== video.videoHeight) {
      syncCanvas.width = video.videoWidth;
      syncCanvas.height = video.videoHeight;
    }

    syncCtx.drawImage(video, 0, 0);

    const width = syncCanvas.width;
    const height = syncCanvas.height;

    // Process segments using WASM pixel averaging
    for (let segId = 1; segId <= 15; segId++) {
      if (!isSyncing) break;

      const segInfo = SEGMENTS_MAP[segId];
      if (!segInfo) continue;

      // Sample a region based on segment position
      let x = 0, y = 0, w = Math.floor(width * 0.3), h = Math.floor(height * 0.25);
      if (segId <= 4) { // Top
        x = Math.floor(((segId - 1) / 4) * width);
        y = 0;
        w = Math.floor(width / 4);
      } else if (segId <= 8) { // Left
        x = 0;
        y = Math.floor(((segId - 5) / 4) * height);
        h = Math.floor(height / 4);
      } else if (segId <= 11) { // Bottom
        x = Math.floor(((segId - 9) / 3) * width);
        y = height - h;
        w = Math.floor(width / 3);
      } else { // Right
        x = width - w;
        y = Math.floor(((segId - 12) / 4) * height);
        h = Math.floor(height / 4);
      }

      const imgData = syncCtx.getImageData(x, y, Math.max(1, w), Math.max(1, h));
      const pixelCount = imgData.data.length / 4;

      // Re-bind memory buffer view and copy image pixels to WASM linear memory offset 1024
      wasmMemory = new Uint8Array(wasmInstance.exports.memory.buffer);
      wasmMemory.set(imgData.data, 1024);

      // Call WASM function to compute average RGB at offset 32
      wasmInstance.exports.calculate_average_rgb(1024, pixelCount, 32);

      const avgR = wasmMemory[32];
      const avgG = wasmMemory[33];
      const avgB = wasmMemory[34];

      // Format WASM segment command (offset 0)
      wasmInstance.exports.build_segment_cmd(0, segInfo.lo, segInfo.hi, avgR, avgG, avgB);
      await sendWasmBuffer();

      // Update UI color box
      const hexColor = `#${componentToHex(avgR)}${componentToHex(avgG)}${componentToHex(avgB)}`;
      if (segmentBoxes[segId]) {
        segmentBoxes[segId].style.backgroundColor = hexColor;
      }
    }

    const elapsed = Math.round(performance.now() - startTime);
    document.getElementById('syncLatency').textContent = `Latency: ${elapsed} ms`;

    await sleep(200); // 200ms interval for Govee BLE buffer stability
  }
}

function componentToHex(c) {
  const hex = c.toString(16);
  return hex.length === 1 ? "0" + hex : hex;
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Helper state updaters
function updateStatus(stateClass, deviceText) {
  const badge = document.getElementById('connectionStatus');
  const nameText = document.getElementById('deviceName');

  badge.className = `status-badge status-${stateClass}`;
  badge.textContent = stateClass.charAt(0).toUpperCase() + stateClass.slice(1);
  nameText.textContent = deviceText;
}

function enableControls(enabled) {
  document.getElementById('disconnectBtn').disabled = !enabled;
  document.getElementById('powerBtn').disabled = !enabled;
  document.getElementById('brightnessRange').disabled = !enabled;
  document.getElementById('colorPicker').disabled = !enabled;
  document.getElementById('applyColorBtn').disabled = !enabled;
  document.getElementById('toggleSyncBtn').disabled = !enabled;

  document.querySelectorAll('[data-scene], [data-music]').forEach(btn => {
    btn.disabled = !enabled;
  });
}
