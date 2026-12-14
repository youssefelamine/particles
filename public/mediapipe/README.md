# Vendored MediaPipe assets

Flow Painter serves these files from the same origin so hand tracking does not depend on floating CDN URLs at runtime.

## Hand Landmarker model

- File: `models/hand_landmarker.task`
- Model: MediaPipe Hand Landmarker Full, FP16, bundle version `1`
- Upstream: `https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task`
- Size: 7,819,105 bytes
- SHA-256: `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`
- License: Apache License 2.0
- Model card: `https://huggingface.co/litert-community/MediaPipe-HandLandmarker-Full`

The task bundle contains the palm detector and 21-point hand-landmark model required by MediaPipe Hand Landmarker.

## WebAssembly runtime

The files under `wasm/` are copied without modification from `@mediapipe/tasks-vision@1.2.3`, licensed under Apache License 2.0.

| File                               | SHA-256                                                            |
| ---------------------------------- | ------------------------------------------------------------------ |
| `vision_wasm_internal.js`          | `2aa5fd3fdd3d8208cd7587df0bb19fb6925c4ea16a76dd025aedc1f64d6a6309` |
| `vision_wasm_internal.wasm`        | `225bc06c0f51a9cf31fea0e9e0b0243e9e01fb5ef332cc1a7fa6656dbdfdaabf` |
| `vision_wasm_module_internal.js`   | `d29996249490361715c769c6a49b43ad47e6ac9a28a8e8bce8d02b238e897851` |
| `vision_wasm_module_internal.wasm` | `a269e84b12aefc93c9d6a4d62b01f41e5434a9fa941533bb8e75b1e3d1669e46` |

See [THIRD_PARTY_NOTICES.md](../../THIRD_PARTY_NOTICES.md) for licensing information.
