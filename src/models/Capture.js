const { desktopCapturer } = require('electron')
// const sharp = require('sharp') // Removed sharp as we move to Canvas API for performance
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
class Capture {
    constructor(screenId) {
        this.screenshot = null
        this.screenPng = null
        this.stream = null
        this.screenId = screenId
        this.videoElement = null
        this.videoFrame = null
        this.segData = {}
        this.startVideoStream()
        this.segmentDuration = 0
        this.durations = []
        this.topCount = 0
        this.segments = {
            left: [5, 6, 7, 8],
            right: [12, 13, 14, 15].reverse(),
            top: [1, 2, 3, 4].reverse(),
            bottom: [9, 10, 11],
        }

        // Persistent canvas for performance optimization
        this.canvas = document.createElement("canvas");
        // willReadFrequently: true optimizes the 2D context for frequent getImageData calls
        this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
    }
    async refresh() {
        // return
        while (this.stream) {
            let start = Date.now()
            await this.getSegmentColors()
            this.segmentDuration = Date.now() - start
            await sleep(100)
        }
    }
    stopStream() {
        console.log(`stopped stream`)
        if (this.stream) {
            this.stream.getTracks().forEach(function (track) {
                track.stop();
            });
            this.stream = null
        }
    }
    async startVideoStream() {
        if (this.stream != null) return
        this.stream = await navigator.mediaDevices.getUserMedia({
            audio: false,
            video: {
                mandatory: {
                    chromeMediaSource: 'desktop',
                    chromeMediaSourceId: this.screenId,
                    // minWidth: 1280,
                    maxWidth: 100,
                    // minHeight: 720,
                    // maxHeight: 1280
                }
            }
        })
        this.videoElement = document.querySelector('video')
        this.videoElement.srcObject = this.stream
        this.videoElement.onloadedmetadata = (e) => {
            this.videoElement.play()
            this.refresh()
        }

    }
    updateVideoFrame() {
        if (!this.videoElement) return;

        // Only update canvas dimensions if they changed
        if (this.canvas.width !== this.videoElement.videoWidth || this.canvas.height !== this.videoElement.videoHeight) {
            this.canvas.width = this.videoElement.videoWidth;
            this.canvas.height = this.videoElement.videoHeight;
        }

        this.ctx.drawImage(this.videoElement, 0, 0);
    }
    async getSegmentColors() {
        this.updateVideoFrame()
        let width = this.canvas.width
        let height = this.canvas.height

        let promises = [
            this.getSegmentLeft(this.segments.left, width, height),
            this.getSegmentRight(this.segments.right, width, height),
            this.getSegmentTop(this.segments.top, width, height),
            this.getSegmentBottom(this.segments.bottom, width, height)
        ]

        await Promise.all(promises)
        this.updateColorBox()

        return this.segData
    }
    async getSegmentLeft(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        for (let i = 0; i < segments.length; i++) {
            const segment = segments[i];
            this.segData[segment] = this.getAverageColor(0, i * cropHeight, cropWidth, cropHeight)
        }
    }
    async getSegmentRight(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        for (let i = 0; i < segments.length; i++) {
            const segment = segments[i];
            this.segData[segment] = this.getAverageColor(width - cropWidth, i * cropHeight, cropWidth, cropHeight)
        }
    }
    async getSegmentTop(segments, width, height) {
        let start = Date.now()
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        for (let i = 0; i < segments.length; i++) {
            const segment = segments[i];
            this.segData[segment] = this.getAverageColor(i * cropWidth, 0, cropWidth, cropHeight)
        }
        this.singleSegmentDuration = Date.now() - start
    }
    async getSegmentBottom(segments, width, height) {
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        for (let i = 0; i < segments.length; i++) {
            const segment = segments[i];
            this.segData[segment] = this.getAverageColor(i * cropWidth, height - cropHeight, cropWidth, cropHeight)
        }
    }

    getAverageColor(left, top, width, height) {
        // Use synchronous getImageData from the persistent canvas
        const imageData = this.ctx.getImageData(left, top, width, height).data;
        let r = 0, g = 0, b = 0;
        const count = imageData.length / 4;

        for (let i = 0; i < imageData.length; i += 4) {
            r += imageData[i];
            g += imageData[i + 1];
            b += imageData[i + 2];
        }

        return this.rgbToHex(
            Math.round(r / count),
            Math.round(g / count),
            Math.round(b / count)
        );
    }

    async crop(left, top, width, height) {
        // Re-implementing crop using Canvas API
        this.updateVideoFrame();
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        const tempCtx = tempCanvas.getContext('2d');
        tempCtx.drawImage(this.canvas, left, top, width, height, 0, 0, width, height);

        const dataUrl = tempCanvas.toDataURL('image/png');
        document.getElementById('cropped-image').src = dataUrl;
        return dataUrl;
    }

    updateColorBox() {
        let colorViewer = document.getElementById('color-viewer')
        if (!colorViewer) return;

        let boxes = colorViewer.getElementsByClassName('color-box');
        let segmentKeys = Object.keys(this.segData);

        // Reuse or create boxes
        for (let i = 0; i < segmentKeys.length; i++) {
            let color = this.segData[segmentKeys[i]];
            let box;
            if (i < boxes.length) {
                box = boxes[i];
            } else {
                box = document.createElement("div");
                box.classList.add('color-box');
                colorViewer.appendChild(box);
            }
            box.style.backgroundColor = color;
        }

        // Remove extra boxes if any
        while (boxes.length > segmentKeys.length) {
            colorViewer.removeChild(boxes[boxes.length - 1]);
        }
    }

    capture() {
        desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1080 } })
            .then(sources => {
                window.sources = sources
                if (sources.length > 0) {
                    const source = sources[0];
                    this.screenshot = source.thumbnail.toDataURL();
                    const screenshotImg = document.getElementById('screenshot-image');
                    if (screenshotImg) screenshotImg.src = this.screenshot;
                }
            })
    }

    componentToHex(c) {
        var hex = c.toString(16);
        return hex.length == 1 ? "0" + hex : hex;
    }

    rgbToHex(r, g, b) {
        return "#" + this.componentToHex(r) + this.componentToHex(g) + this.componentToHex(b);
    }
}

export default Capture
