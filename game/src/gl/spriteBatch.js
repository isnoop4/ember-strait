// Collects the frame's camera-facing sprites (lights, glows, smoke, spray) and ground decals (shadows)
// into two vertex lists: one blended over the scene, one added to it.

const FLOATS = 13; // centre 3, offset 3, uv 2, colour 4, shape 1
const CORNERS = [[-1, -1], [1, -1], [1, 1], [-1, 1]];

export const SHAPE = { LIGHT: 0, PUFF: 1, DISC: 2, PROP: 3 };

export class SpriteBatch {
  constructor(capacity = 6000) {
    this.blended = new Float32Array(capacity * 4 * FLOATS);
    this.added = new Float32Array(capacity * 4 * FLOATS);
    this.blendedCount = 0;
    this.addedCount = 0;
    this.capacity = capacity;
    this.right = [1, 0, 0];
    this.up = [0, 1, 0];
  }

  begin(cameraRight, cameraUp) {
    this.blendedCount = 0;
    this.addedCount = 0;
    this.right = cameraRight;
    this.up = cameraUp;
  }

  // A quad spanned by two world-space half-axes.
  quad(centre, axisX, axisY, colour, alpha, shape, additive) {
    const count = additive ? this.addedCount : this.blendedCount;
    if (count >= this.capacity) return;
    const data = additive ? this.added : this.blended;
    let o = count * 4 * FLOATS;
    for (const [u, v] of CORNERS) {
      data[o++] = centre[0]; data[o++] = centre[1]; data[o++] = centre[2];
      data[o++] = axisX[0] * u + axisY[0] * v;
      data[o++] = axisX[1] * u + axisY[1] * v;
      data[o++] = axisX[2] * u + axisY[2] * v;
      data[o++] = u; data[o++] = v;
      data[o++] = colour[0]; data[o++] = colour[1]; data[o++] = colour[2]; data[o++] = alpha;
      data[o++] = shape;
    }
    if (additive) this.addedCount++;
    else this.blendedCount++;
  }

  // A sprite that always faces the camera.
  billboard(centre, radius, colour, alpha, shape = SHAPE.LIGHT, additive = true) {
    const r = this.right, u = this.up;
    this.quad(centre, [r[0] * radius, r[1] * radius, r[2] * radius], [u[0] * radius, u[1] * radius, u[2] * radius], colour, alpha, shape, additive);
  }

  // A decal lying flat on the ground, such as the aircraft's shadow.
  groundDecal(centre, radiusX, radiusZ, heading, colour, alpha) {
    const c = Math.cos(heading), s = Math.sin(heading);
    this.quad(centre, [c * radiusX, 0, s * radiusX], [s * radiusZ, 0, -c * radiusZ], colour, alpha, SHAPE.PUFF, false);
  }
}

export const SPRITE_FLOATS = FLOATS;
