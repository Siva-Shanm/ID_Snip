# Third-party notices

Everything below is served from our own site. Exact files, versions and SHA-256 hashes for the larger downloads are in [models/manifest.json](models/manifest.json).

| Item | Used for | Licence |
|---|---|---|
| [React](https://github.com/facebook/react), React DOM | Interface | MIT |
| [Zustand](https://github.com/pmndrs/zustand) | App state | MIT |
| [Comlink](https://github.com/GoogleChromeLabs/comlink) | Talking to the worker | Apache-2.0 |
| [idb](https://github.com/jakearchibald/idb) | Saving settings | ISC |
| [Workbox](https://github.com/GoogleChrome/workbox) | Offline support | MIT |
| [@jsquash/jpeg, @jsquash/png](https://github.com/jamsinclair/jSquash) | Writing JPG and PNG | Apache-2.0. Contains MozJPEG, which is based in part on the work of the Independent JPEG Group |
| [@jsquash/webp](https://github.com/jamsinclair/jSquash) 1.5.0 | Writing WebP | Apache-2.0. Contains libwebp, BSD-3-Clause, notice below |
| [@jsquash/oxipng](https://github.com/jamsinclair/jSquash) 2.3.0 | Making PNGs smaller | Apache-2.0. Contains [OxiPNG](https://github.com/shssoichiro/oxipng), MIT |
| [@mediapipe/tasks-vision](https://github.com/google-ai-edge/mediapipe) 0.10.35 | Running the face and coat models | Apache-2.0 |
| MediaPipe Face Landmarker model: BlazeFace (short range), Face Mesh V2, Blendshape V2 | Finding the face | Apache-2.0, per each model card |
| MediaPipe Selfie Multiclass segmenter model (256 × 256) | Telling hair, skin and clothes apart | Apache-2.0, per its model card |
| Coat pictures | Coats | Made from two public-domain NASA photos. Details in [coats/SOURCES.md](coats/SOURCES.md) |
| [onnxruntime-web](https://github.com/microsoft/onnxruntime) 1.31.1 | Running the background model | MIT, notice below. Its own dependencies are listed in its [ThirdPartyNotices.txt](https://github.com/microsoft/onnxruntime/blob/main/ThirdPartyNotices.txt) |
| [MODNet](https://github.com/ZHKKKe/MODNet), converted to ONNX by [Xenova](https://huggingface.co/Xenova/modnet) | Cutting out the person | Apache-2.0 |
| [heic-to](https://github.com/hoppergee/heic-to) 1.6.7, which contains [libheif](https://github.com/strukturag/libheif) | Opening HEIC photos in browsers that can't | LGPL-3.0. Unmodified, loaded as a separate file you can replace: `/vendor/heic-to-1.6.7/heic-to.js` |

The test photo is a NASA portrait in the public domain. It is not part of the app.

## onnxruntime-web

```
MIT License

Copyright (c) Microsoft Corporation

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```

## libwebp

```
Copyright (c) 2010, Google Inc. All rights reserved.

Redistribution and use in source and binary forms, with or without
modification, are permitted provided that the following conditions are
met:

  * Redistributions of source code must retain the above copyright
    notice, this list of conditions and the following disclaimer.

  * Redistributions in binary form must reproduce the above copyright
    notice, this list of conditions and the following disclaimer in
    the documentation and/or other materials provided with the
    distribution.

  * Neither the name of Google nor the names of its contributors may
    be used to endorse or promote products derived from this software
    without specific prior written permission.

THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
"AS IS" AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
A PARTICULAR PURPOSE ARE DISCLAIMED. IN NO EVENT SHALL THE COPYRIGHT
HOLDER OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
(INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
```
