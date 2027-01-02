// Message contract between face-detector.ts and face-detector.worker.ts.

/** A detected face, in the pixel space of the frame that was sent. */
export type FaceBox = { x: number; y: number; width: number; height: number; score: number }

export type FaceRequest = { id: number; frame: ImageBitmap }

export type FaceResponse =
  { type: 'faces'; id: number; faces: FaceBox[] } | { type: 'error'; id: number; message: string }

/** The YuNet model (MIT) that `services/alpr` uses for the share blur, served to the browser. */
export const FACE_MODEL_URL = '/models/face-detection-yunet-2026may.onnx'
/** The model takes any size; a fixed square keeps the cost per photo bounded. */
export const FACE_INPUT_SIZE = 640
/** Same thresholds as `services/alpr/anonymize.py`. */
export const FACE_MIN_SCORE = 0.5
export const FACE_NMS_IOU = 0.3
export const FACE_STRIDES = [8, 16, 32] as const
