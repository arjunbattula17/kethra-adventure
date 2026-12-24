import * as THREE from 'three';

/** The air round a world: a shell a little bigger than it, thin at its edge and gone a little way out, blazing toward the star. */
const AIR = 1.09;
const AIR_VERTEX = /* glsl */ `
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vNormalW = normalize(mat3(modelMatrix) * normal);
    vec4 world = modelMatrix * vec4(position, 1.0);
    vPosW = world.xyz;
    gl_Position = projectionMatrix * viewMatrix * world;
  }
`;
const AIR_FRAGMENT = /* glsl */ `
  precision highp float;
  uniform vec3 uSunDir;
  uniform vec3 uColor;
  uniform float uFade;
  uniform float uEdge;
  varying vec3 vNormalW;
  varying vec3 vPosW;
  void main() {
    vec3 n = normalize(vNormalW);
    vec3 v = normalize(cameraPosition - vPosW);
    float c = clamp(dot(n, v), 0.0, 1.0);
    // How near the line of sight passes to the world's middle, in its own radii.
    float b = ${AIR.toFixed(2)} * sqrt(max(1.0 - c * c, 0.0));
    float out1 = max(b - 1.0, 0.0) / ${(AIR - 1).toFixed(2)};
    float in1 = max(1.0 - b, 0.0);
    float haze = b > 1.0 ? exp(-out1 * 3.2) * (1.0 - smoothstep(0.7, 1.0, out1)) : exp(-in1 * 16.0);
    float lit = smoothstep(-0.45, 0.55, dot(n, uSunDir));
    float past = max(dot(-v, uSunDir), 0.0);
    float blaze = pow(past, 24.0) * 5.0 + pow(past, 5.0) * 0.7;
    gl_FragColor = vec4(uColor * haze * (lit * uEdge + lit * blaze) * uFade, 1.0);
  }
`;

export interface PlanetAir {
  /** For a world a unit across: scale it by the world's radius, or put it in a group that is. */
  mesh: THREE.Mesh;
  uniforms: { uSunDir: { value: THREE.Vector3 }; uColor: { value: THREE.Color }; uFade: { value: number }; /** How bright it is all along the lit side, away from the star. */ uEdge: { value: number } };
}

/** It also softens the world's edge, which is otherwise a hard line of pixels. */
export function buildAir(color: THREE.ColorRepresentation): PlanetAir {
  const uniforms = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uColor: { value: new THREE.Color(color) }, uFade: { value: 1 }, uEdge: { value: 0.6 } };
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(AIR, 64, 40),
    new THREE.ShaderMaterial({ vertexShader: AIR_VERTEX, fragmentShader: AIR_FRAGMENT, uniforms, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  mesh.name = 'planet-air';
  return { mesh, uniforms };
}
