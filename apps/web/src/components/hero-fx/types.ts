/** A pointer / tilt position in -1…1 (x right, y down), 0 = centred. */
export type Pose = { x: number; y: number }

/** The live state the depth renderer reads every frame (written by `useHeroPose`, never rendered from). */
export type PoseState = {
  /** Eased parallax pose. */
  x: number
  y: number
  /** Cursor light position over the photo, 0…1 (top-left origin). */
  lightX: number
  lightY: number
  /** Cursor light strength, eased 0…1. */
  light: number
}

/** A depth map: `data[i]` 0 (far) … 255 (near), row-major, `w`×`h`. */
export type DepthMap = { w: number; h: number; data: Uint8ClampedArray }
