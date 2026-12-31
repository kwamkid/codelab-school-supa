// The floor of the builder: squares without an edge. One big plane that fades out with the distance, so there is no
// sheet to run off and no far-away moiré.

import * as T from 'three'

const REACH = 40_000

export class FloorGrid extends T.Mesh<T.PlaneGeometry, T.ShaderMaterial> {
  constructor(cell: number, line: T.Color) {
    super(
      new T.PlaneGeometry(REACH, REACH).rotateX(-Math.PI / 2),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
        uniforms: { cell: { value: cell }, line: { value: line } },
        vertexShader: `
          varying vec3 at;
          void main() {
            vec4 world = modelMatrix * vec4(position, 1.0);
            at = world.xyz;
            gl_Position = projectionMatrix * viewMatrix * world;
          }`,
        // one-pixel lines; small squares give way to ones ten times as big before they turn into a grey haze
        fragmentShader: `
          uniform float cell;
          uniform vec3 line;
          varying vec3 at;
          float lines(float size) {
            vec2 p = at.xz / size;
            vec2 w = fwidth(p);
            vec2 d = abs(fract(p - 0.5) - 0.5) / w;
            return (1.0 - min(min(d.x, d.y), 1.0)) * (1.0 - smoothstep(0.12, 0.4, max(w.x, w.y)));
          }
          void main() {
            float far = distance(cameraPosition, at) / max(abs(cameraPosition.y), 400.0);
            float a = max(lines(cell), lines(cell * 10.0)) * (1.0 - smoothstep(4.0, 14.0, far));
            if (a < 0.01) discard;
            gl_FragColor = vec4(line, a);
            #include <colorspace_fragment>
          }`,
      }),
    )
    this.renderOrder = -1
    this.frustumCulled = false
  }

  dispose() {
    this.geometry.dispose()
    this.material.dispose()
  }
}
