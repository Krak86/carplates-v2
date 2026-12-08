import { FRAGMENT_SHADER, VERTEX_SHADER } from './depth-shaders'
import { coverUv, depthAnchor } from './helpers'
import type { DepthMap, PoseState } from './types'

// 241 x 145 vertices still fit a 16-bit index; a finer grid follows the softened silhouettes without visible facets.
const GRID_COLS = 240
const GRID_ROWS = 144
/** How far the nearest point slides at pose 1 (clip units: 2 = the whole box width) and the over-scan that hides the slid edges. */
const AMPLITUDE = 0.055
const ZOOM = 1.045

export type DepthRenderer = {
  /** Uploads the photo as the box shows it (cropped like the <img>, colour filter included). */
  setSource: (source: TexImageSource) => void
  setDepth: (map: DepthMap) => void
  /** The box the photo is shown in (css px): the depth map is cropped to it like the <img>'s `object-fit: cover`. Call after `setDepth` and on every resize. */
  setBox: (boxW: number, boxH: number) => void
  /** `tint`: 0-1 rgb of the glare. `extrude`: 0-1 fade-in of the relief. */
  draw: (pose: PoseState, extrude: number, tint: readonly [number, number, number], aspect: number) => void
  dispose: () => void
}

function compile(gl: WebGL2RenderingContext, type: number, source: string): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error('createShader failed')
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader) ?? 'shader error')
  return shader
}

function gridIndices(): Uint16Array {
  const indices = new Uint16Array(GRID_COLS * GRID_ROWS * 6)
  let i = 0
  for (let row = 0; row < GRID_ROWS; row += 1) {
    for (let col = 0; col < GRID_COLS; col += 1) {
      const a = row * (GRID_COLS + 1) + col
      const b = a + 1
      const c = a + GRID_COLS + 1
      const d = c + 1
      indices.set([a, c, b, b, c, d], i)
      i += 6
    }
  }
  return indices
}

function gridPositions(): Float32Array {
  const positions = new Float32Array((GRID_COLS + 1) * (GRID_ROWS + 1) * 2)
  let i = 0
  for (let row = 0; row <= GRID_ROWS; row += 1) {
    for (let col = 0; col <= GRID_COLS; col += 1) {
      positions[i] = col / GRID_COLS
      positions[i + 1] = row / GRID_ROWS
      i += 2
    }
  }
  return positions
}

/** WebGL2 renderer for one hero photo. Throws when WebGL2 or the shaders are unavailable (the caller falls back to level 0). */
export function createDepthRenderer(canvas: HTMLCanvasElement): DepthRenderer {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false })
  if (!gl) throw new Error('WebGL2 unavailable')

  const program = gl.createProgram()
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER))
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER))
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program) ?? 'link error')
  gl.useProgram(program)

  const vao = gl.createVertexArray()
  gl.bindVertexArray(vao)
  const positions = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, positions)
  gl.bufferData(gl.ARRAY_BUFFER, gridPositions(), gl.STATIC_DRAW)
  const aPos = gl.getAttribLocation(program, 'aPos')
  gl.enableVertexAttribArray(aPos)
  gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, 0, 0)
  const indices = gl.createBuffer()
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices)
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, gridIndices(), gl.STATIC_DRAW)
  const indexCount = GRID_COLS * GRID_ROWS * 6

  const loc = (name: string): WebGLUniformLocation | null => gl.getUniformLocation(program, name)
  const u = {
    tex: loc('uTex'),
    depth: loc('uDepth'),
    uvScale: loc('uUvScale'),
    uvOffset: loc('uUvOffset'),
    pose: loc('uPose'),
    amp: loc('uAmp'),
    anchor: loc('uAnchor'),
    zoom: loc('uZoom'),
    texel: loc('uTexel'),
    aspect: loc('uAspect'),
    tint: loc('uTint'),
    light: loc('uLight'),
    lightPos: loc('uLightPos'),
    glare: loc('uGlare')
  }

  const makeTexture = (unit: number): WebGLTexture => {
    const texture = gl.createTexture()
    gl.activeTexture(gl.TEXTURE0 + unit)
    gl.bindTexture(gl.TEXTURE_2D, texture)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    return texture
  }
  const photoTexture = makeTexture(0)
  const depthTexture = makeTexture(1)
  gl.uniform1i(u.tex, 0)
  gl.uniform1i(u.depth, 1)

  let anchor = 0.5
  let depthSize: [number, number] = [1, 1]
  let hasSource = false
  let hasDepth = false

  return {
    setSource(source) {
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, photoTexture)
      gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
      hasSource = true
    },
    setDepth(map) {
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, depthTexture)
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1)
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, map.w, map.h, 0, gl.RED, gl.UNSIGNED_BYTE, map.data)
      anchor = depthAnchor(map.data)
      depthSize = [map.w, map.h]
      gl.uniform2f(u.texel, 1 / map.w, 1 / map.h)
      hasDepth = true
    },
    setBox(boxW, boxH) {
      const cover = coverUv(depthSize[0], depthSize[1], boxW, boxH)
      gl.uniform2f(u.uvScale, cover.scale[0], cover.scale[1])
      gl.uniform2f(u.uvOffset, cover.offset[0], cover.offset[1])
    },
    draw(pose, extrude, tint, aspect) {
      if (!hasSource || !hasDepth) return
      gl.viewport(0, 0, canvas.width, canvas.height)
      gl.uniform2f(u.pose, pose.x * extrude, pose.y * extrude)
      gl.uniform1f(u.amp, AMPLITUDE)
      gl.uniform1f(u.anchor, anchor)
      gl.uniform1f(u.zoom, 1 + (ZOOM - 1) * extrude)
      gl.uniform1f(u.aspect, aspect)
      gl.uniform3f(u.tint, tint[0], tint[1], tint[2])
      gl.uniform1f(u.light, pose.light)
      gl.uniform2f(u.lightPos, pose.lightX, pose.lightY)
      gl.uniform1f(u.glare, Math.min(1, Math.hypot(pose.x, pose.y) * 1.6) * extrude)
      gl.drawElements(gl.TRIANGLES, indexCount, gl.UNSIGNED_SHORT, 0)
    },
    dispose() {
      gl.deleteTexture(photoTexture)
      gl.deleteTexture(depthTexture)
      gl.deleteBuffer(positions)
      gl.deleteBuffer(indices)
      gl.deleteVertexArray(vao)
      gl.deleteProgram(program)
      // No loseContext(): a canvas cannot get a new context after that, and StrictMode re-runs the effect on the same canvas.
    }
  }
}
