const { desktopCapturer } = require('electron')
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
        // PERFORMANCE: Use a persistent canvas with willReadFrequently for faster pixel access
        this.canvas = document.createElement('canvas')
        this.context = this.canvas.getContext('2d', { willReadFrequently: true })
    }

    async refresh() {
        while (this.stream) {
            let start = Date.now()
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
        this.videoElement.onloadedmetadata = (e) => {
            this.videoElement.play()
            this.refresh()
        }
    }

    // PERFORMANCE: Avoid redundant canvas creation and expensive toDataURL
    updateVideoFrame() {
        if (!this.videoElement || this.videoElement.readyState < 2) return false

        const { videoWidth, videoHeight } = this.videoElement
        if (videoWidth === 0 || videoHeight === 0) return false

        // Only resize canvas if dimensions changed
        if (this.canvas.width !== videoWidth || this.canvas.height !== videoHeight) {
            this.canvas.width = videoWidth
            this.canvas.height = videoHeight
        }

        this.context.drawImage(this.videoElement, 0, 0)
        return true
    }

    getSegmentColors() {
        if (!this.updateVideoFrame()) return this.segData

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

    // PERFORMANCE: Synchronous pixel averaging is much faster than sharp stats() for small regions
    getAverageColor(left, top, width, height) {
        if (width <= 0 || height <= 0) return "#000000"

        const imageData = this.context.getImageData(left, top, width, height).data
        let r = 0, g = 0, b = 0
        const count = imageData.length / 4

        for (let i = 0; i < imageData.length; i += 4) {
            r += imageData[i]
            g += imageData[i + 1]
            b += imageData[i + 2]
        }

        return this.rgbToHex(
            Math.round(r / count),
            Math.round(g / count),
            Math.round(b / count)
        )
    }

    // PERFORMANCE: Reuse DOM elements instead of clearing innerHTML
    updateColorBox() {
        let colorViewer = document.getElementById('color-viewer')
        if (!colorViewer) return

        let boxes = colorViewer.getElementsByClassName('color-box')
        let segmentIndex = 0

        for (let segment in this.segData) {
            let color = this.segData[segment]
            let box = boxes[segmentIndex]

            if (!box) {
                box = document.createElement("div")
                box.classList.add('color-box')
                colorViewer.appendChild(box)
            }

            box.style.backgroundColor = color
            segmentIndex++
        }

        // Remove extra boxes if segments decreased
        while (boxes.length > segmentIndex) {
            colorViewer.removeChild(boxes[boxes.length - 1])
        }
    }

    capture() {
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

    crop(left, top, width, height) {
        if (!this.updateVideoFrame()) return null

        // Use temporary canvas for crop
        const tempCanvas = document.createElement('canvas')
        tempCanvas.width = width
        tempCanvas.height = height
        const tempCtx = tempCanvas.getContext('2d')
        tempCtx.drawImage(this.canvas, left, top, width, height, 0, 0, width, height)

        const dataUrl = tempCanvas.toDataURL('image/png')
        const img = document.getElementById('cropped-image')
        if (img) img.src = dataUrl

        return dataUrl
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
