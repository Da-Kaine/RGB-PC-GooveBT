const { desktopCapturer } = require('electron')

// Optimized Capture model using Canvas API for real-time color analysis
class Capture {
    constructor(screenId) {
        this.screenshot = null
        this.screenPng = null
        this.stream = null
        this.screenId = screenId
        this.videoElement = null
        this.canvas = document.createElement('canvas')
        // willReadFrequently: true optimizes the canvas for getImageData calls
        this.ctx = this.canvas.getContext('2d', { willReadFrequently: true })
        this.segData = {}
        this.segmentDuration = 0
        this.segments = {
            left: [5, 6, 7, 8],
            right: [12, 13, 14, 15].reverse(),
            top: [1, 2, 3, 4].reverse(),
            bottom: [9, 10, 11],
        }
        this.startVideoStream()
    }

    async refresh() {
        while (this.stream) {
            let start = Date.now()
            this.updateVideoFrame()
            this.getSegmentColors()
            this.updateColorBox()
            this.segmentDuration = Date.now() - start
            // Throttling to ~10fps to balance responsiveness and CPU
            await new Promise(resolve => setTimeout(resolve, 100))
        }
    }

    stopStream() {
        console.log(`stopped stream`)
        if (this.stream) {
            this.stream.getTracks().forEach((track) => {
                track.stop();
            });
            this.stream = null
        }
    }

    async startVideoStream() {
        if (this.stream != null) return
        try {
            this.stream = await navigator.mediaDevices.getUserMedia({
                audio: false,
                video: {
                    mandatory: {
                        chromeMediaSource: 'desktop',
                        chromeMediaSourceId: this.screenId,
                        maxWidth: 100, // Small resolution is enough for color analysis
                    }
                }
            })
            this.videoElement = document.querySelector('video')
            if (this.videoElement) {
                this.videoElement.srcObject = this.stream
                this.videoElement.onloadedmetadata = () => {
                    this.videoElement.play()
                    this.refresh()
                }
            }
        } catch (e) {
            console.error("Failed to start video stream", e)
        }
    }

    updateVideoFrame() {
        if (!this.videoElement || this.videoElement.paused || this.videoElement.ended) return

        // Only update canvas dimensions if they changed to avoid context resets
        if (this.canvas.width !== this.videoElement.videoWidth || this.canvas.height !== this.videoElement.videoHeight) {
            this.canvas.width = this.videoElement.videoWidth
            this.canvas.height = this.videoElement.videoHeight
        }

        this.ctx.drawImage(this.videoElement, 0, 0)
    }

    getSegmentColors() {
        const width = this.canvas.width
        const height = this.canvas.height
        if (width === 0 || height === 0) return

        // Side-based processing avoids redundant calculations
        this.processSegments(this.segments.left, 0, 0, Math.floor(0.3 * width), height, 'vertical')
        this.processSegments(this.segments.right, width - Math.floor(0.3 * width), 0, Math.floor(0.3 * width), height, 'vertical')
        this.processSegments(this.segments.top, 0, 0, width, Math.floor(height * 0.3), 'horizontal')
        this.processSegments(this.segments.bottom, 0, height - Math.floor(height * 0.3), width, Math.floor(height * 0.3), 'horizontal')
    }

    processSegments(segments, x, y, width, height, orientation) {
        const count = segments.length
        for (let i = 0; i < count; i++) {
            const segX = orientation === 'horizontal' ? x + Math.floor(i * width / count) : x
            const segY = orientation === 'vertical' ? y + Math.floor(i * height / count) : y
            const segW = orientation === 'horizontal' ? Math.floor(width / count) : width
            const segH = orientation === 'vertical' ? Math.floor(height / count) : height

            this.segData[segments[i]] = this.getAverageColor(segX, segY, segW, segH)
        }
    }

    getAverageColor(x, y, w, h) {
        // Direct pixel access is significantly faster than using sharp or toDataURL
        const imageData = this.ctx.getImageData(x, y, w, h).data
        let r = 0, g = 0, b = 0
        const totalPixels = w * h

        // Average colors synchronously
        for (let i = 0; i < imageData.length; i += 4) {
            r += imageData[i]
            g += imageData[i + 1]
            b += imageData[i + 2]
        }

        return this.rgbToHex(
            Math.floor(r / totalPixels),
            Math.floor(g / totalPixels),
            Math.floor(b / totalPixels)
        )
    }

    updateColorBox() {
        const colorViewer = document.getElementById('color-viewer')
        if (!colorViewer) return

        // Reuse existing boxes if possible to avoid DOM churn
        let boxes = colorViewer.getElementsByClassName('color-box')
        const segmentIds = Object.keys(this.segData)

        if (boxes.length !== segmentIds.length) {
            colorViewer.innerHTML = ""
            segmentIds.forEach(() => {
                const box = document.createElement("div")
                box.classList.add('color-box')
                colorViewer.appendChild(box)
            })
            boxes = colorViewer.getElementsByClassName('color-box')
        }

        segmentIds.forEach((id, index) => {
            if (boxes[index]) {
                boxes[index].style.backgroundColor = this.segData[id]
            }
        })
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

    componentToHex(c) {
        const hex = c.toString(16);
        return hex.length == 1 ? "0" + hex : hex;
    }

    rgbToHex(r, g, b) {
        return "#" + this.componentToHex(r) + this.componentToHex(g) + this.componentToHex(b);
    }
}

export default Capture
