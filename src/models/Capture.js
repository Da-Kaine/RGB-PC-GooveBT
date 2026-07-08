const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
class Capture {
    constructor(screenId) {
        this.screenshot = null
        this.screenPng = null
        this.stream = null
        this.screenId = screenId
        this.videoElement = null
        this.canvas = document.createElement('canvas')
        this.context = this.canvas.getContext('2d', { willReadFrequently: true })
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
        //time delay to calculate segment colors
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
            this.updateVideoFrame()
        }

    }
    updateVideoFrame() {
        // Bolt: Reuse persistent canvas to avoid re-allocations
        if (this.canvas.width !== this.videoElement.videoWidth || this.canvas.height !== this.videoElement.videoHeight) {
            this.canvas.width = this.videoElement.videoWidth;
            this.canvas.height = this.videoElement.videoHeight;
        }
        this.context.drawImage(this.videoElement, 0, 0);
    }
    async getSegmentColors() {
        // Bolt: Eliminated toDataURL and Buffer.from for real-time sync
        this.updateVideoFrame()
        let width = this.videoElement.videoWidth
        let height = this.videoElement.videoHeight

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

        await Promise.all(segments.map(async (segment, index) => {
            this.segData[segment] = await this.getCropColors(0, index * cropHeight, cropWidth, cropHeight)
        }))
    }
    async getSegmentRight(segments, width, height) {
        let cropHeight = Math.floor(height / segments.length)
        let cropWidth = Math.floor(0.3 * width)

        await Promise.all(segments.map(async (segment, index) => {
            this.segData[segment] = await this.getCropColors(width - cropWidth, index * cropHeight, cropWidth, cropHeight)
        }))
    }
    async getSegmentTop(segments, width, height) {
        let start = Date.now()
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        await Promise.all(segments.map(async (segment, index) => {
            this.segData[segment] = await this.getCropColors(index * cropWidth, 0, cropWidth, cropHeight)
        }))
        this.singleSegmentDuration = Date.now() - start
    }
    async getSegmentBottom(segments, width, height) {
        let cropHeight = Math.floor(height * .3)
        let cropWidth = Math.floor(width / segments.length)

        await Promise.all(segments.map(async (segment, index) => {
            this.segData[segment] = await this.getCropColors(index * cropWidth, height - cropHeight, cropWidth, cropHeight)
        }))
    }
    getAverageColor(left, top, width, height) {
        const data = this.context.getImageData(left, top, width, height).data;
        let r = 0, g = 0, b = 0;
        const count = data.length / 4;

        for (let i = 0; i < data.length; i += 4) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
        }

        return this.rgbToHex(
            Math.round(r / count),
            Math.round(g / count),
            Math.round(b / count)
        );
    }
    async getCropColors(left, top, width, height) {
        // Bolt: Optimized using synchronous Canvas API instead of sharp
        return this.getAverageColor(left, top, width, height);
    }
    async crop(left, top, width, height) {
        // Bolt: Refactored to use Canvas API instead of sharp for better performance in the renderer
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = width;
        tempCanvas.height = height;
        const tempCtx = tempCanvas.getContext('2d');

        // Use the current frame from the persistent canvas
        tempCtx.drawImage(this.canvas, left, top, width, height, 0, 0, width, height);

        const dataUrl = tempCanvas.toDataURL('image/png');
        document.getElementById('cropped-image').src = dataUrl;
        return dataUrl;
    }
    updateColorBox() {
        // Bolt: Reuse DOM elements instead of clearing innerHTML
        let colorViewer = document.getElementById('color-viewer')
        if (!colorViewer) return

        let boxes = colorViewer.querySelectorAll('.color-box')
        let segmentIds = Object.keys(this.segData)

        segmentIds.forEach((segment, index) => {
            let color = this.segData[segment]
            let box = boxes[index]

            if (!box) {
                box = document.createElement("div");
                box.classList.add('color-box');
                colorViewer.appendChild(box);
            }
            box.style.backgroundColor = color
        })

        // Remove extra boxes if segment count decreased
        for (let i = segmentIds.length; i < boxes.length; i++) {
            colorViewer.removeChild(boxes[i])
        }
    }
    capture() {
        // Bolt: Capture the current video frame using the persistent canvas
        this.updateVideoFrame();
        this.screenshot = this.canvas.toDataURL('image/png');
        const img = document.getElementById('screenshot-image');
        if (img) img.src = this.screenshot;
        return this.screenshot;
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