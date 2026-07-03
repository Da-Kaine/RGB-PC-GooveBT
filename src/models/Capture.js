const { desktopCapturer } = require('electron')
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

class Capture {
    constructor(screenId) {
        this.screenshot = null
        this.screenPng = null
        this.stream = null
        this.screenId = screenId
        this.videoElement = null
        this.canvas = document.createElement('canvas')
        // Optimization: use willReadFrequently for frequent getImageData calls
        this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })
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
    }

    async refresh() {
        while (this.stream) {
            let start = Date.now()
            this.updateVideoFrame()
            this.getSegmentColors()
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
                    maxWidth: 100, // Keep capture resolution low for performance
                }
            }
        })
        this.videoElement = document.querySelector('video')
        this.videoElement.srcObject = this.stream
        this.videoElement.onloadedmetadata = () => {
            this.videoElement.play()
            this.refresh()
        }
    }

    updateVideoFrame() {
        if (this.canvas.width !== this.videoElement.videoWidth || this.canvas.height !== this.videoElement.videoHeight) {
            this.canvas.width = this.videoElement.videoWidth;
            this.canvas.height = this.videoElement.videoHeight;
        }
        this.ctx.drawImage(this.videoElement, 0, 0);
    }

    getSegmentColors() {
        let width = this.canvas.width
        let height = this.canvas.height

        this.getSegmentLeft(this.segments.left, width, height)
        this.getSegmentRight(this.segments.right, width, height)
        this.getSegmentTop(this.segments.top, width, height)
        this.getSegmentBottom(this.segments.bottom, width, height)

        this.updateColorBox()

        return this.segData
    }

    getSegmentLeft(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        segments.forEach((segment, index) => {
            this.segData[segment] = this.getAverageColor(0, index * cropHeight, cropWidth, cropHeight)
        })
    }

    getSegmentRight(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        segments.forEach((segment, index) => {
            this.segData[segment] = this.getAverageColor(width - cropWidth, index * cropHeight, cropWidth, cropHeight)
        })
    }

    getSegmentTop(segments, width, height) {
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        segments.forEach((segment, index) => {
            this.segData[segment] = this.getAverageColor(index * cropWidth, 0, cropWidth, cropHeight)
        })
    }

    getSegmentBottom(segments, width, height) {
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        segments.forEach((segment, index) => {
            this.segData[segment] = this.getAverageColor(index * cropWidth, height - cropHeight, cropWidth, cropHeight)
        })
    }

    getAverageColor(left, top, width, height) {
        // Optimization: Use synchronous getImageData on the local canvas
        const imageData = this.ctx.getImageData(left, top, width, height);
        const data = imageData.data;
        let r = 0, g = 0, b = 0;

        for (let i = 0; i < data.length; i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
        }

        const count = data.length / 4;
        return this.rgbToHex(
            Math.round(r / count),
            Math.round(g / count),
            Math.round(b / count)
        );
    }

    async crop(left, top, width, height) {
        // Re-implemented crop using Canvas API to avoid 'sharp' dependency in this path
        this.updateVideoFrame()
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

        // Optimization: Reuse existing DOM elements instead of innerHTML = ""
        let boxes = colorViewer.getElementsByClassName('color-box');
        let index = 0;
        for (let segment in this.segData) {
            let color = this.segData[segment];
            let box;
            if (index < boxes.length) {
                box = boxes[index];
            } else {
                box = document.createElement("div");
                box.classList.add('color-box');
                colorViewer.appendChild(box);
            }
            box.style.backgroundColor = color;
            index++;
        }
        // Remove extra boxes if segments decreased
        while (boxes.length > index) {
            colorViewer.removeChild(boxes[index]);
        }
    }

    capture() {
        // This method was originally using desktopCapturer.getSources for a full screenshot
        // Kept for compatibility but might be redundant with the video stream
        desktopCapturer.getSources({ types: ['screen'], thumbnailSize: { width: 1920, height: 1080 } })
            .then(sources => {
                for (const source of sources) {
                    this.screenshot = source.thumbnail.toDataURL()
                    this.screenPng = source.thumbnail.toPNG()
                    const img = document.getElementById('screenshot-image')
                    if (img) img.src = this.screenshot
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