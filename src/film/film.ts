/**
 * Draws the skeleton the way an X-ray does: each pixel adds up the thickness of bone along its ray, and thicker bone leaves
 * the film whiter. Front faces subtract their depth and back faces add it, so the sum is the thickness itself.
 */

interface Header {
  sites: string[];
  vertices: number;
  indices: number;
  boneIndices: number;
  wide: boolean;
}

export interface Skeleton {
  header: Header;
  positions: Int16Array;
  weights: Uint8Array;
  indices: Uint16Array | Uint32Array;
}

export async function loadSkeleton(url: string): Promise<Skeleton> {
  const data = await (await fetch(url)).arrayBuffer();
  const length = new DataView(data).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(data, 4, length))) as Header;
  let at = 4 + length;
  const positions = new Int16Array(data, at, header.vertices * 3);
  at += positions.byteLength + (-positions.byteLength & 3);
  const weights = new Uint8Array(data, at, header.vertices * 4);
  at += weights.byteLength;
  const indices = header.wide ? new Uint32Array(data, at, header.indices) : new Uint16Array(data, at, header.indices);
  return { header, positions, weights, indices };
}

/** Where the film looks: a turn around the body in radians, a centre and a half-height, in half-body units. */
export interface View {
  turn: number;
  x: number;
  y: number;
  half: number;
}

export const WHOLE: View = { turn: 0, x: 0, y: 0, half: 1.05 };

const THICKNESS_VERTEX = `#version 300 es
in vec3 position; in vec4 weight;
uniform vec4 view; uniform float aspect; uniform vec4 signal;
out float depth; out float lit;
void main() {
  float c = cos(view.x), s = sin(view.x);
  vec3 p = vec3(position.x * c - position.y * s, position.z, position.x * s + position.y * c);
  depth = p.z; lit = dot(weight, signal);
  gl_Position = vec4((p.x - view.y) / (view.w * aspect), (p.y - view.z) / view.w, 0.0, 1.0);
}`;
const THICKNESS_FRAGMENT = `#version 300 es
precision highp float;
in float depth; in float lit; uniform float skin; out vec4 sum;
void main() {
  float d = gl_FrontFacing ? -depth : depth;
  sum = skin > 0.5 ? vec4(0.0, 0.0, d, 0.0) : vec4(d, d * lit, 0.0, 0.0);
}`;
const FILM_VERTEX = `#version 300 es
out vec2 at;
void main() { at = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2); gl_Position = vec4(at * 2.0 - 1.0, 0.0, 1.0); }`;
const FILM_FRAGMENT = `#version 300 es
precision highp float;
in vec2 at; uniform sampler2D sums; uniform float grain; out vec4 colour;
float noise(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 px = 0.5 / vec2(textureSize(sums, 0));
  vec4 s = 0.25 * (texture(sums, at + px * vec2(1, 1)) + texture(sums, at + px * vec2(-1, 1)) + texture(sums, at + px * vec2(1, -1)) + texture(sums, at - px));
  float bone = abs(s.r), body = abs(s.b);
  float lit = bone > 0.0005 ? clamp(abs(s.g) / bone, 0.0, 1.0) : 0.0;
  float shadow = 1.0 - exp(-bone * 26.0);
  float flesh = 1.0 - exp(-body * 30.0);
  float white = flesh * 0.10 + shadow * mix(0.36, 0.95, lit);
  white += (noise(floor(at * vec2(textureSize(sums, 0)) * 0.5)) - 0.5) * 0.03 * grain;
  vec3 black = vec3(0.020, 0.034, 0.050);
  vec3 cold = mix(vec3(0.42, 0.58, 0.70), vec3(0.95, 0.985, 1.0), smoothstep(0.10, 0.75, white));
  colour = vec4(black + cold * clamp(white, 0.0, 1.0), 1.0);
}`;

function program(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const p = gl.createProgram();
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const s = gl.createShader(type);
    if (!s) throw new Error("No shader");
    gl.shaderSource(s, source);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) ?? "Shader");
    gl.attachShader(p, s);
  }
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) ?? "Program");
  return p;
}

export class Film {
  private readonly gl: WebGL2RenderingContext;
  private readonly thickness: WebGLProgram;
  private readonly develop: WebGLProgram;
  private readonly body: WebGLVertexArrayObject;
  private readonly nothing: WebGLVertexArrayObject;
  private readonly sums: WebGLTexture;
  private readonly target: WebGLFramebuffer;
  private readonly format: number;
  private size = [0, 0];

  constructor(
    readonly canvas: HTMLCanvasElement | OffscreenCanvas,
    private readonly skeleton: Skeleton,
  ) {
    const gl = canvas.getContext("webgl2", {
      antialias: false,
      preserveDrawingBuffer: true,
    }) as WebGL2RenderingContext | null;
    if (!gl?.getExtension("EXT_color_buffer_float")) throw new Error("This browser can't draw the film");
    this.gl = gl;
    this.format = gl.getExtension("EXT_float_blend") ? gl.RGBA32F : gl.RGBA16F;
    this.thickness = program(gl, THICKNESS_VERTEX, THICKNESS_FRAGMENT);
    this.develop = program(gl, FILM_VERTEX, FILM_FRAGMENT);
    this.nothing = gl.createVertexArray();
    this.body = gl.createVertexArray();
    gl.bindVertexArray(this.body);
    const attribute = (name: string, data: Int16Array | Uint8Array, size: number, type: number) => {
      const at = gl.getAttribLocation(this.thickness, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, size, type, true, 0, 0);
    };
    attribute("position", skeleton.positions, 3, gl.SHORT);
    attribute("weight", skeleton.weights, 4, gl.UNSIGNED_BYTE);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, skeleton.indices, gl.STATIC_DRAW);
    this.sums = gl.createTexture();
    this.target = gl.createFramebuffer();
  }

  /** `signal` is how strongly each site shows, from 0 to 1, in the order of the file's sites. */
  draw(signal: readonly number[], view: View, width: number, height: number): void {
    const { gl } = this;
    const { header } = this.skeleton;
    this.canvas.width = width;
    this.canvas.height = height;
    const [w, h] = [width * 2, height * 2];
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.target);
    gl.bindTexture(gl.TEXTURE_2D, this.sums);
    if (this.size[0] !== w || this.size[1] !== h) {
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        this.format,
        w,
        h,
        0,
        gl.RGBA,
        this.format === gl.RGBA32F ? gl.FLOAT : gl.HALF_FLOAT,
        null,
      );
      for (const [k, v] of [
        [gl.TEXTURE_MIN_FILTER, gl.NEAREST],
        [gl.TEXTURE_MAG_FILTER, gl.NEAREST],
        [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
        [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      ] as const)
        gl.texParameteri(gl.TEXTURE_2D, k, v);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.sums, 0);
      this.size = [w, h];
    }
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.thickness);
    gl.bindVertexArray(this.body);
    const u = (name: string) => gl.getUniformLocation(this.thickness, name);
    gl.uniform4f(u("view"), view.turn, view.x, view.y, view.half);
    gl.uniform1f(u("aspect"), width / height);
    gl.uniform4f(u("signal"), signal[0] ?? 0, signal[1] ?? 0, signal[2] ?? 0, signal[3] ?? 0);
    const [type, bytes] = header.wide ? [gl.UNSIGNED_INT, 4] : [gl.UNSIGNED_SHORT, 2];
    gl.uniform1f(u("skin"), 0);
    gl.drawElements(gl.TRIANGLES, header.boneIndices, type, 0);
    gl.uniform1f(u("skin"), 1);
    gl.drawElements(gl.TRIANGLES, header.indices - header.boneIndices, type, header.boneIndices * bytes);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    gl.disable(gl.BLEND);
    gl.useProgram(this.develop);
    gl.bindVertexArray(this.nothing);
    gl.uniform1f(gl.getUniformLocation(this.develop, "grain"), height > 300 ? 1 : 0);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
}
