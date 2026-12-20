// Layered AR scene for the Avengers #57 artwork, built from the four supplied PNG layers.
// Units: artwork is 1 wide and ASPECT tall, centred on the tracked print, page surface at z = 0.
// Only the smoke on "background" and "front people" moves; Vision and the title stay still.

const ASPECT = 2800 / 1821;

// Depth of each layer, in artwork widths (0.05 = 1 cm on a 20 cm wide print).
// The background sits a little BEHIND the paper (seen through the print like a window),
// the rest stand in front of it, nearest last.
export const LAYERS = [
  { name: 'background', z: -0.10, smoke: 'background_smoke', scale: 1.07 },
  { name: 'vision',     z:  0.05 },
  { name: 'people',     z:  0.10, smoke: 'people_smoke' },
  { name: 'title',      z:  0.15 },
];

const vert = `
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// Billowing smoke: the colour is sampled through a slowly moving displacement field, weighted by
// the smoke mask. If a displaced sample would land on a non-smoke pixel (a figure), the original
// pixel is kept, so figures never smear.
const frag = `
uniform sampler2D map; uniform sampler2D smoke; uniform float time; uniform float amp; uniform float opaque;
varying vec2 vUv;
vec2 flow(vec2 p, float t) {
  return vec2(
    sin(p.y * 17.0 + t * 0.55 + sin(p.x * 9.0 - t * 0.35) * 1.7) + 0.5 * sin(p.x * 29.0 - t * 0.8 + p.y * 11.0),
    cos(p.x * 13.0 - t * 0.45 + cos(p.y * 7.0 + t * 0.3) * 1.5) + 0.5 * cos(p.y * 25.0 + t * 0.7 - p.x * 5.0));
}
void main() {
  vec4 orig = texture2D(map, vUv);
  float m = texture2D(smoke, vUv).r;
  vec2 d = amp * m * flow(vUv, time);
  d.y += amp * 0.6 * m * sin(time * 0.25 + vUv.x * 4.0);   // slow upward-ish drift
  vec2 uv2 = clamp(vUv + d, 0.0, 1.0);
  vec4 moved = texture2D(map, uv2);
  float m2 = texture2D(smoke, uv2).r;
  vec4 c = mix(orig, moved, m2);
  if (opaque > 0.5) c.a = 1.0;
  gl_FragColor = c;
  #include <colorspace_fragment>
}`;

export async function createScene(THREE, base = './') {
  const loader = new THREE.TextureLoader();
  const load = (file, color = true) => new Promise((res, rej) => loader.load(base + 'layers/' + file, tx => {
    if (color) tx.colorSpace = THREE.SRGBColorSpace;
    tx.minFilter = THREE.LinearFilter; tx.generateMipmaps = false;
    res(tx);
  }, undefined, rej));

  const root = new THREE.Group();
  const shaders = [];

  // Occluder: a big invisible sheet at the paper surface with an artwork-sized hole, so the sunken
  // background is only ever seen through the print, never spilling past its edges.
  const shape = new THREE.Shape();
  shape.moveTo(-4, -4); shape.lineTo(4, -4); shape.lineTo(4, 4); shape.lineTo(-4, 4); shape.lineTo(-4, -4);
  const hole = new THREE.Path();
  hole.moveTo(-0.5, -ASPECT / 2); hole.lineTo(-0.5, ASPECT / 2); hole.lineTo(0.5, ASPECT / 2); hole.lineTo(0.5, -ASPECT / 2); hole.lineTo(-0.5, -ASPECT / 2);
  shape.holes.push(hole);
  const occ = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ colorWrite: false }));
  occ.renderOrder = -1; root.add(occ);

  for (let i = 0; i < LAYERS.length; i++) {
    const L = LAYERS[i];
    const map = await load(L.name + '.webp');
    let mat;
    if (L.smoke) {
      const smoke = await load(L.smoke + '.png', false);
      mat = new THREE.ShaderMaterial({
        uniforms: { map: { value: map }, smoke: { value: smoke }, time: { value: 0 }, amp: { value: 0.006 }, opaque: { value: L.name === 'background' ? 1 : 0 } },
        vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
      });
      shaders.push(mat);
    } else {
      mat = new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false });
    }
    const s = L.scale || 1;
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s, ASPECT * s), mat);
    mesh.position.z = L.z;
    mesh.renderOrder = i;   // back to front
    root.add(mesh);
  }

  function update(seconds) { for (const m of shaders) m.uniforms.time.value = seconds; }
  return { root, update, aspect: ASPECT };
}
