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
| [@mediapipe/tasks-vision](https://github.com/google-ai-edge/mediapipe) 0.10.35 | Running the face model | Apache-2.0 |
| MediaPipe Face Landmarker model: BlazeFace (short range), Face Mesh V2, Blendshape V2 | Finding the face | Apache-2.0, per each model card |
| [heic-to](https://github.com/hoppergee/heic-to) 1.6.7, which contains [libheif](https://github.com/strukturag/libheif) | Opening HEIC photos in browsers that can't | LGPL-3.0. Unmodified, loaded as a separate file you can replace: `/vendor/heic-to-1.6.7/heic-to.js` |

The test photo is a NASA portrait in the public domain. It is not part of the app.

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
