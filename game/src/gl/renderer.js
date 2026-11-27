// The WebGL2 renderer: compiles the shaders, owns the vertex buffers and draws one frame in passes
// (sky, terrain, solid meshes, sea, glowing meshes, sprites).

import { WORLD } from '../config.js';
import { VERTEX_FLOATS } from './meshBuilder.js';
import { SPRITE_FLOATS } from './spriteBatch.js';
import * as SRC from './shaders.js';

const ENVIRONMENT_UNIFORMS = ['uSunDir', 'uSunColour', 'uZenith', 'uHorizon', 'uHaze', 'uAmbientSky', 'uAmbientGround'];

function compileProgram(gl, vertexSource, fragmentSource) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error('Shader: ' + gl.getShaderInfoLog(shader));
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error('Program: ' + gl.getProgramInfoLog(program));
  const uniforms = {};
  const total = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < total; i++) {
    const name = gl.getActiveUniform(program, i).name;
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

export class Renderer {
  constructor(canvas) {
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('This game needs WebGL2.');
    this.gl = gl;
    this.canvas = canvas;
    this.sky = compileProgram(gl, SRC.SKY_VERTEX, SRC.SKY_FRAGMENT);
    this.terrain = compileProgram(gl, SRC.TERRAIN_VERTEX, SRC.TERRAIN_FRAGMENT);
    this.mesh = compileProgram(gl, SRC.MESH_VERTEX, SRC.MESH_FRAGMENT);
    this.water = compileProgram(gl, SRC.WATER_VERTEX, SRC.WATER_FRAGMENT);
    this.sprite = compileProgram(gl, SRC.SPRITE_VERTEX, SRC.SPRITE_FRAGMENT);
    this.cornerVao = this.createCornerQuad();
    this.spriteVao = this.createSpriteBuffers();
    this.terrainMesh = null;
    this.depthMap = null;
  }

  createCornerQuad() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    for (const p of [this.sky, this.water]) gl.bindAttribLocation(p.program, 0, 'aCorner');
    gl.linkProgram(this.sky.program);
    gl.linkProgram(this.water.program);
    this.refreshUniforms(this.sky);
    this.refreshUniforms(this.water);
    return vao;
  }

  refreshUniforms(p) {
    const gl = this.gl;
    for (const name of Object.keys(p.uniforms)) p.uniforms[name] = gl.getUniformLocation(p.program, name);
  }

  createSpriteBuffers() {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    this.spriteBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
    const stride = SPRITE_FLOATS * 4;
    const layout = [['aCentre', 3], ['aOffset', 3], ['aUv', 2], ['aColour', 4], ['aShape', 1]];
    let offset = 0;
    for (const [name, size] of layout) {
      const loc = gl.getAttribLocation(this.sprite.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
      offset += size;
    }
    this.spriteIndexBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.spriteIndexBuffer);
    const quads = 6000;
    const indices = new Uint16Array(quads * 6);
    for (let q = 0; q < quads; q++) indices.set([q * 4, q * 4 + 1, q * 4 + 2, q * 4, q * 4 + 2, q * 4 + 3], q * 6);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return vao;
  }

  // Uploads a MeshBuilder result; returns a handle for drawMesh.
  createMesh({ vertices, indices }) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, vertices, gl.STATIC_DRAW);
    const stride = VERTEX_FLOATS * 4;
    const layout = [['aPosition', 3], ['aNormal', 3], ['aColour', 4]];
    let offset = 0;
    for (const [name, size] of layout) {
      const loc = gl.getAttribLocation(this.mesh.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, size, gl.FLOAT, false, stride, offset * 4);
      offset += size;
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    return { vao, count: indices.length };
  }

  setTerrain({ positions, colours, indices }) {
    const gl = this.gl;
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (const [name, data] of [['aPosition', positions], ['aColour', colours]]) {
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(this.terrain.program, name);
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    this.terrainMesh = { vao, count: indices.length };
  }

  setDepthMap({ bytes, size }) {
    const gl = this.gl;
    this.depthMap = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.depthMap);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, size, size, 0, gl.RED, gl.UNSIGNED_BYTE, bytes);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }

  resize() {
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.floor(this.canvas.clientWidth * ratio);
    const h = Math.floor(this.canvas.clientHeight * ratio);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  useProgram(p, frame) {
    const gl = this.gl;
    const u = p.uniforms;
    const env = frame.environment;
    gl.useProgram(p.program);
    if (u.uSunDir) gl.uniform3fv(u.uSunDir, env.sunDir);
    if (u.uSunColour) gl.uniform3fv(u.uSunColour, env.sunColour);
    if (u.uZenith) gl.uniform3fv(u.uZenith, env.zenith);
    if (u.uHorizon) gl.uniform3fv(u.uHorizon, env.horizon);
    if (u.uHaze) gl.uniform3fv(u.uHaze, env.haze);
    if (u.uAmbientSky) gl.uniform3fv(u.uAmbientSky, env.ambientSky);
    if (u.uAmbientGround) gl.uniform3fv(u.uAmbientGround, env.ambientGround);
    if (u.uEye) gl.uniform3fv(u.uEye, frame.camera.eye);
    if (u.uFogDensity) gl.uniform1f(u.uFogDensity, env.fogDensity);
    if (u.uTime) gl.uniform1f(u.uTime, frame.time);
    if (u.uViewProj) gl.uniformMatrix4fv(u.uViewProj, false, frame.camera.viewProj);
    return u;
  }

  // frame: { camera, environment, time, solids: [{mesh, model, gloss, tint}], glows: [{mesh, model, tint, alpha}], sprites }
  render(frame) {
    const gl = this.gl;
    this.resize();
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.disable(gl.CULL_FACE);
    gl.disable(gl.BLEND);

    // Sky.
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    let u = this.useProgram(this.sky, frame);
    const cam = frame.camera;
    gl.uniform3fv(u.uCamForward, cam.forward);
    gl.uniform3fv(u.uCamRight, cam.right);
    gl.uniform3fv(u.uCamUp, cam.up);
    const tan = Math.tan(cam.fovY / 2);
    gl.uniform2f(u.uTanFov, tan * cam.aspect, tan);
    gl.uniform3fv(u.uCloudLit, frame.environment.cloudLit);
    gl.uniform3fv(u.uCloudShade, frame.environment.cloudShade);
    gl.uniform1f(u.uCloudCover, frame.environment.cloudCover);
    gl.bindVertexArray(this.cornerVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Terrain, pushed back a little so runway paint and decals never fight it.
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.enable(gl.POLYGON_OFFSET_FILL);
    gl.polygonOffset(1.5, 2);
    this.useProgram(this.terrain, frame);
    gl.bindVertexArray(this.terrainMesh.vao);
    gl.drawElements(gl.TRIANGLES, this.terrainMesh.count, gl.UNSIGNED_INT, 0);
    gl.disable(gl.POLYGON_OFFSET_FILL);

    // Solid meshes: scenery, the aircraft, the rings.
    u = this.useProgram(this.mesh, frame);
    gl.uniform1f(u.uAlpha, 1);
    for (const item of frame.solids) this.drawMesh(u, item, frame.environment.glowBoost);

    // The sea.
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    u = this.useProgram(this.water, frame);
    gl.uniform1f(u.uExtent, 60000);
    gl.uniform1f(u.uWorldSize, WORLD.size);
    gl.uniform3fv(u.uShallow, frame.environment.shallow);
    gl.uniform3fv(u.uDeep, frame.environment.deep);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.depthMap);
    gl.uniform1i(u.uDepthMap, 0);
    gl.bindVertexArray(this.cornerVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Glowing meshes are added on top.
    gl.blendFunc(gl.ONE, gl.ONE);
    u = this.useProgram(this.mesh, frame);
    for (const item of frame.glows) {
      gl.uniform1f(u.uAlpha, item.alpha);
      this.drawMesh(u, item, 0);
    }

    // Sprites: blended ones first (smoke, shadows), then lights.
    const sprites = frame.sprites;
    this.useProgram(this.sprite, frame);
    gl.bindVertexArray(this.spriteVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.spriteBuffer);
    if (sprites.blendedCount) {
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.bufferData(gl.ARRAY_BUFFER, sprites.blended.subarray(0, sprites.blendedCount * 4 * SPRITE_FLOATS), gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, sprites.blendedCount * 6, gl.UNSIGNED_SHORT, 0);
    }
    if (sprites.addedCount) {
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.bufferData(gl.ARRAY_BUFFER, sprites.added.subarray(0, sprites.addedCount * 4 * SPRITE_FLOATS), gl.DYNAMIC_DRAW);
      gl.drawElements(gl.TRIANGLES, sprites.addedCount * 6, gl.UNSIGNED_SHORT, 0);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
  }

  drawMesh(u, item, glowBoost) {
    const gl = this.gl;
    gl.uniformMatrix4fv(u.uModel, false, item.model);
    gl.uniform3fv(u.uTint, item.tint || [1, 1, 1]);
    gl.uniform1f(u.uGloss, item.gloss || 0);
    gl.uniform1f(u.uGlowBoost, glowBoost);
    gl.bindVertexArray(item.mesh.vao);
    gl.drawElements(gl.TRIANGLES, item.mesh.count, gl.UNSIGNED_INT, 0);
  }
}
