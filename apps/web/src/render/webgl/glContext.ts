import { FULLSCREEN_VERT_SRC, PASSTHROUGH_BLIT_FRAG_SRC } from './glShaders.js';

export const WEBGL2_CONTEXT_ATTRIBUTES: Readonly<WebGLContextAttributes> = Object.freeze({
  alpha: false,
  antialias: false,
  depth: false,
  stencil: false,
  preserveDrawingBuffer: false,
  powerPreference: 'high-performance',
  premultipliedAlpha: false,
});

export interface GlRenderTarget {
  readonly fbo: WebGLFramebuffer;
  readonly texture: WebGLTexture;
  width: number;
  height: number;
}

function isUsableWebGL2Context(ctx: unknown): ctx is WebGL2RenderingContext {
  if (!ctx || typeof ctx !== 'object') return false;
  const gl = ctx as Partial<WebGL2RenderingContext>;
  return (
    typeof gl.createProgram === 'function' &&
    typeof gl.createShader === 'function' &&
    typeof gl.createFramebuffer === 'function' &&
    typeof gl.checkFramebufferStatus === 'function' &&
    typeof gl.createTexture === 'function' &&
    typeof gl.createVertexArray === 'function' &&
    typeof gl.createBuffer === 'function' &&
    typeof gl.drawArraysInstanced === 'function' &&
    typeof gl.texSubImage2D === 'function'
  );
}

/** Acquires a WebGL2 context configured for 2D hybrid compositing (`alpha: false`). */
export function acquireWebGL2Context(canvas: HTMLCanvasElement): WebGL2RenderingContext | null {
  if (typeof canvas.getContext !== 'function') return null;
  try {
    const gl = canvas.getContext('webgl2', WEBGL2_CONTEXT_ATTRIBUTES);
    if (!isUsableWebGL2Context(gl)) return null;
    if (typeof gl.isContextLost === 'function' && gl.isContextLost()) return null;
    return gl;
  } catch {
    return null;
  }
}

/**
 * Probes WebGL2 support on a disposable scratch canvas (releasing it via `WEBGL_lose_context`)
 * so the target `<canvas>` is never locked out of `'2d'` when WebGL2 is unavailable.
 */
export function probeWebGL2Support(createScratchCanvas?: () => HTMLCanvasElement): boolean {
  let scratch: HTMLCanvasElement | null = null;
  try {
    if (createScratchCanvas) {
      scratch = createScratchCanvas();
    } else if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      scratch = document.createElement('canvas');
    }
  } catch {
    return false;
  }
  const gl = scratch ? acquireWebGL2Context(scratch) : null;
  if (!gl) return false;

  let ok = false;
  let prog: WebGLProgram | null = null;
  let vao: WebGLVertexArrayObject | null = null;
  let buf: WebGLBuffer | null = null;
  let rt: GlRenderTarget | null = null;
  try {
    prog = createProgram(gl, FULLSCREEN_VERT_SRC, PASSTHROUGH_BLIT_FRAG_SRC);
    vao = gl.createVertexArray();
    buf = gl.createBuffer();
    if (vao && buf) {
      rt = createRenderTarget(gl, 4, 4);
      ok = true;
    }
  } catch {
    ok = false;
  } finally {
    try {
      if (rt) destroyRenderTarget(gl, rt);
      if (buf) gl.deleteBuffer(buf);
      if (vao) gl.deleteVertexArray(vao);
      if (prog) gl.deleteProgram(prog);
      const ext = gl.getExtension?.('WEBGL_lose_context') as { loseContext?(): void } | null;
      ext?.loseContext?.();
    } catch {
      // Ignore cleanup errors on restricted or mocked contexts
    }
  }
  return ok;
}

export function compileShader(
  gl: WebGL2RenderingContext,
  type: GLenum,
  source: string,
): WebGLShader {
  const shader = gl.createShader(type);
  if (!shader) throw new Error('Failed to allocate WebGL2 shader');
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const info = gl.getShaderInfoLog(shader) ?? 'unknown shader error';
    gl.deleteShader(shader);
    throw new Error(`WebGL2 shader compile failed: ${info}`);
  }
  return shader;
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertSrc: string,
  fragSrc: string,
): WebGLProgram {
  const vert = compileShader(gl, gl.VERTEX_SHADER, vertSrc);
  let frag: WebGLShader | null = null;
  let program: WebGLProgram | null = null;
  try {
    frag = compileShader(gl, gl.FRAGMENT_SHADER, fragSrc);
    program = gl.createProgram();
    if (!program) throw new Error('Failed to allocate WebGL2 program');
    gl.attachShader(program, vert);
    gl.attachShader(program, frag);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      const info = gl.getProgramInfoLog(program) ?? 'unknown link error';
      throw new Error(`WebGL2 program link failed: ${info}`);
    }
    return program;
  } catch (err) {
    if (program) gl.deleteProgram(program);
    throw err;
  } finally {
    gl.deleteShader(vert);
    if (frag) gl.deleteShader(frag);
  }
}

export function createLinearTexture(gl: WebGL2RenderingContext): WebGLTexture {
  const texture = gl.createTexture();
  if (!texture) throw new Error('Failed to allocate WebGL2 texture');
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return texture;
}

export function createRenderTarget(
  gl: WebGL2RenderingContext,
  width: number,
  height: number,
): GlRenderTarget {
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  const texture = createLinearTexture(gl);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, safeW, safeH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);

  const fbo = gl.createFramebuffer();
  if (!fbo) {
    gl.deleteTexture(texture);
    throw new Error('Failed to allocate WebGL2 framebuffer');
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  if (status !== gl.FRAMEBUFFER_COMPLETE) {
    gl.deleteFramebuffer(fbo);
    gl.deleteTexture(texture);
    throw new Error(`WebGL2 framebuffer incomplete: 0x${status.toString(16)}`);
  }
  return { fbo, texture, width: safeW, height: safeH };
}

export function resizeRenderTarget(
  gl: WebGL2RenderingContext,
  target: GlRenderTarget,
  width: number,
  height: number,
): void {
  const safeW = Math.max(1, Math.floor(width));
  const safeH = Math.max(1, Math.floor(height));
  if (target.width === safeW && target.height === safeH) return;
  gl.bindTexture(gl.TEXTURE_2D, target.texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, safeW, safeH, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  target.width = safeW;
  target.height = safeH;
}

export function destroyRenderTarget(
  gl: WebGL2RenderingContext,
  target: GlRenderTarget | null,
): void {
  if (!target) return;
  gl.deleteFramebuffer(target.fbo);
  gl.deleteTexture(target.texture);
}

/** Uploads the 2D offscreen canvas via `texSubImage2D` (steady state) or `texImage2D` (resize). */
export class SceneTextureUploader {
  texture: WebGLTexture;
  width = 0;
  height = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.texture = createLinearTexture(gl);
  }

  upload(gl: WebGL2RenderingContext, sourceCanvas: HTMLCanvasElement): void {
    const w = Math.max(1, sourceCanvas.width);
    const h = Math.max(1, sourceCanvas.height);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
    if (this.width === w && this.height === h) {
      gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    } else {
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
      this.width = w;
      this.height = h;
    }
  }

  rebuild(gl: WebGL2RenderingContext): void {
    this.texture = createLinearTexture(gl);
    this.width = 0;
    this.height = 0;
  }

  dispose(gl: WebGL2RenderingContext): void {
    gl.deleteTexture(this.texture);
    this.width = 0;
    this.height = 0;
  }
}

export function bindWebGLContextEvents(
  canvas: HTMLCanvasElement,
  onLost: (event: Event) => void,
  onRestored: () => void,
): () => void {
  if (
    typeof canvas.addEventListener !== 'function' ||
    typeof canvas.removeEventListener !== 'function'
  ) {
    return () => {};
  }
  const handleLost = (event: Event) => {
    event.preventDefault();
    onLost(event);
  };
  canvas.addEventListener('webglcontextlost', handleLost);
  canvas.addEventListener('webglcontextrestored', onRestored);
  return () => {
    canvas.removeEventListener('webglcontextlost', handleLost);
    canvas.removeEventListener('webglcontextrestored', onRestored);
  };
}
