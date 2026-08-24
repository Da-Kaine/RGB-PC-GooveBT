const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
class Capture {
    constructor(screenId) {
        this.screenshot = null
        this.screenPng = null
        this.stream = null
        this.screenId = screenId
        this.videoElement = null
        this.canvas = null
        this.ctx = null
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
        //time delay to calculate segment colors
    }
    async refresh() {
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
        try {
            if (this.screenId && this.screenId !== "web") {
                // Electron desktopCapturer stream
                this.stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: {
                        mandatory: {
                            chromeMediaSource: 'desktop',
                            chromeMediaSourceId: this.screenId,
                            maxWidth: 100,
                        }
                    }
                })
            } else if (navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia) {
                // Standard Web API for screen / window capture
                this.stream = await navigator.mediaDevices.getDisplayMedia({
                    video: { width: { max: 100 } },
                    audio: false
                })
            } else if (navigator.mediaDevices && navigator.mediaDevices.getUserMedia) {
                this.stream = await navigator.mediaDevices.getUserMedia({
                    audio: false,
                    video: true
                })
            }
        } catch (e) {
            console.error("Failed to start video stream", e)
            return
        }

        if (!this.stream) return

        this.videoElement = document.querySelector('video')
        if (this.videoElement) {
            this.videoElement.srcObject = this.stream
            this.videoElement.onloadedmetadata = () => {
                this.videoElement.play()
                this.refresh()
            }
        }
    }

    updateCanvas() {
        if (!this.videoElement || !this.videoElement.videoWidth) return false;
        if (!this.canvas) {
            this.canvas = document.createElement("canvas");
            this.ctx = this.canvas.getContext("2d", { willReadFrequently: true });
        }
        if (this.canvas.width !== this.videoElement.videoWidth || this.canvas.height !== this.videoElement.videoHeight) {
            this.canvas.width = this.videoElement.videoWidth;
            this.canvas.height = this.videoElement.videoHeight;
        }
        this.ctx.drawImage(this.videoElement, 0, 0);
        return true;
    }

    // Performance optimization: Synchronous color calculation avoiding async/promise overhead on 10Hz tick.
    getSegmentColors() {
        if (!this.updateCanvas()) return this.segData;

        let width = this.videoElement.videoWidth
        let height = this.videoElement.videoHeight

        this.getSegmentLeft(this.segments.left, width, height)
        this.getSegmentRight(this.segments.right, width, height)
        this.getSegmentTop(this.segments.top, width, height)
        this.getSegmentBottom(this.segments.bottom, width, height)

        this.createColorBox()

        return this.segData
    }

    getSegmentLeft(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        for (let index = 0; index < segments.length; index++) {
            let segment = segments[index]
            this.segData[segment] = this.getCropColors(0, index * cropHeight, cropWidth, cropHeight)
        }
    }
    getSegmentRight(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        for (let index = 0; index < segments.length; index++) {
            let segment = segments[index]
            this.segData[segment] = this.getCropColors(width - cropWidth, index * cropHeight, cropWidth, cropHeight)
        }
    }
    getSegmentTop(segments, width, height) {
        let start = Date.now()
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        for (let index = 0; index < segments.length; index++) {
            let segment = segments[index]
            this.segData[segment] = this.getCropColors(index * cropWidth, 0, cropWidth, cropHeight)
        }
        this.singleSegmentDuration = Date.now() - start
    }
    getSegmentBottom(segments, width, height) {
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        for (let index = 0; index < segments.length; index++) {
            let segment = segments[index]
            this.segData[segment] = this.getCropColors(index * cropWidth, height - cropHeight, cropWidth, cropHeight)
        }
    }
    getCropColors(left, top, width, height) {
        if (!this.ctx || width <= 0 || height <= 0) return "#000000";
        const imgData = this.ctx.getImageData(left, top, width, height);
        const data = imgData.data;
        let rSum = 0, gSum = 0, bSum = 0;
        const count = data.length / 4;
        if (count === 0) return "#000000";
        for (let i = 0; i < data.length; i += 4) {
            rSum += data[i];
            gSum += data[i + 1];
            bSum += data[i + 2];
        }
        const r = Math.round(rSum / count);
        const g = Math.round(gSum / count);
        const b = Math.round(bSum / count);
        return this.rgbToHex(r, g, b);
    }
    // Performance optimization: Update existing DOM nodes in-place to avoid layout thrashing and allocation overhead.
    createColorBox() {
        let colorViewer = document.getElementById('color-viewer')
        if (!colorViewer) return;

        let existingBoxes = colorViewer.children;
        let keys = Object.keys(this.segData);

        if (existingBoxes.length !== keys.length) {
            colorViewer.innerHTML = ""
            for (let i = 0; i < keys.length; i++) {
                const box = document.createElement("div");
                box.classList.add('color-box');
                box.style.backgroundColor = this.segData[keys[i]];
                colorViewer.appendChild(box);
            }
        } else {
            for (let i = 0; i < keys.length; i++) {
                existingBoxes[i].style.backgroundColor = this.segData[keys[i]];
            }
        }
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
