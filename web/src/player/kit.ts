import * as THREE from 'three'
import type { Skin } from './skin'

function wordmark() {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = 192
  const ctx = canvas.getContext('2d')!
  ctx.font = '900 142px Arial, sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillStyle = '#aff75f'
  ctx.fillText('bemytrainer.', 512, 94, 1000)
  const logo = new THREE.CanvasTexture(canvas)
  logo.colorSpace = THREE.SRGBColorSpace
  return logo
}

// Use the same topology as the skin, so bends cannot expose gaps between
// the fabric and the body. Cut lines and the print stay fixed in bind space.
export function trainingKit(body: THREE.BufferGeometry, skin: Skin, material: THREE.MeshStandardMaterial) {
  const fit = new Float32Array(4 * skin.weld.length)
  skin.weld.forEach((id, i) => {
    for (let c = 0; c < 3; c++) fit[4 * i + c] = skin.rest[3 * id + c]
    fit[4 * i + 3] = skin.armWeight[id]
  })
  body.setAttribute('fit', new THREE.BufferAttribute(fit, 4))
  const logo = wordmark()
  material.addEventListener('dispose', () => logo.dispose())
  const base = material.onBeforeCompile
  material.customProgramCacheKey = () => 'bemytrainer-kit-v1'
  material.onBeforeCompile = (shader, renderer) => {
    base.call(material, shader, renderer)
    shader.uniforms.brand = { value: logo }
    shader.vertexShader = shader.vertexShader.replace('#include <common>', `
      #include <common>
      attribute vec4 fit;
      varying vec4 panel;
    `).replace('#include <begin_vertex>', `
      #include <begin_vertex>
      panel = fit;
      // Taper the fabric thickness at the openings.
      float leg = smoothstep(0.668, 0.705, fit.y);
      float arms = 1.0 - smoothstep(0.28, 0.55, fit.w);
      float neck = 1.0 - smoothstep(1.43, 1.535, fit.y);
      float ease = mix(0.011, 0.005, smoothstep(1.02, 1.08, fit.y));
      transformed += normal * arms * ease * leg * neck;
    `)
    shader.fragmentShader = shader.fragmentShader.replace('void main() {', `
      uniform sampler2D brand;
      varying vec4 panel;
      void outfit(inout vec4 diffuseColor, float mark, vec3 activeTint) {
        float x = abs(panel.x), y = panel.y, z = panel.z;
        if (panel.w > 0.5) return;
        vec3 lime = vec3(0.39, 0.89, 0.10);
        vec3 fabric;
        float hem = 0.689 + 0.012 * smoothstep(0.17, 0.21, x);
        if (y < 0.115) {
          fabric = y > 0.102 ? lime : vec3(0.025);
        } else if (y < hem) return;
        else if (y < 1.035) {
          fabric = vec3(0.038, 0.048, 0.058);
          if (y > 0.99 || y < hem + 0.015) fabric *= 0.45;
          if (x > 0.14 && abs(z + 0.022) < 0.017) fabric *= 0.32;
          if (x > 0.14 && abs(z + 0.012) < 0.003) fabric = lime;
        } else {
          float neck = length(vec2(x, (y - 1.536) * (z > 0.0 ? 0.76 : 1.4))) - 0.092;
          float sleeve = 0.166 + 0.042 * (1.0 - smoothstep(1.23, 1.48, y)) - x;
          if (neck < 0.0 || sleeve < 0.0 || y > 1.54) return;
          fabric = vec3(0.012, 0.016, 0.021);
          if (neck < 0.009 || sleeve < 0.009 || y < 1.05) fabric *= 3.0;
          if (x > 0.12 && abs(z + 0.026) < 0.003) fabric = lime;
        }
        diffuseColor.rgb = mix(fabric, activeTint, mark * paint_most * (paint_most > 0.92 ? 0.70 : 0.095));
        vec2 uvPrint = vec2(panel.x / 0.29, (y - 1.351) / 0.055) + 0.5;
        if (z > 0.04 && all(lessThan(abs(uvPrint - 0.5), vec2(0.5)))) {
          vec4 ink = texture2D(brand, uvPrint);
          diffuseColor.rgb = mix(diffuseColor.rgb, ink.rgb, ink.a);
        }
      }
      void main() {
    `).replace('#include <color_fragment>', `
      #include <color_fragment>
      outfit(diffuseColor, mark, activeTint);
    `)
  }
}

/** Cross-sections in millimetres along the foot joint's bind-space Z axis.
 * Each row gives depth, lateral centre, half-width and upper height. */
const profile = [
  [-149, 145, 4, 45], [-141, 145, 36, 83], [-120, 146, 54, 109],
  [-73, 148, 59, 111], [-35, 152, 59, 127], [0, 158, 63, 112],
  [43, 164, 69, 86], [87, 164, 71, 68], [126, 161, 63, 54],
  [161, 153, 46, 46], [184, 146, 26, 36], [191, 145, 2, 26],
]

export function trainer(side: number) {
  const positions: number[] = []
  const indices: number[] = []
  const colors: number[] = []
  const dark = new THREE.Color(0x242b30)
  const white = new THREE.Color(0xf5f7f5)
  const lime = new THREE.Color(0xa8ee55)
  const steps = 32
  profile.forEach(([z, center, width, height], row) => {
    for (let i = 0; i < steps; i++) {
      const angle = i * 2 * Math.PI / steps
      const u = Math.sin(angle)
      const t = Math.cos(angle)
      const x = Math.sign(u) * Math.pow(Math.abs(u), 0.65)
      const base = z > 126 ? (z - 126) * 0.18 : 0
      const y = base + 17 + (t > 0 ? (height - 17) * Math.pow(t, 0.8) : -21 * Math.pow(-t, 0.38))
      positions.push(side * (center + width * x) / 1000, y / 1000, z / 1000)
      const stripe = row === 4 && Math.abs(x) > 0.68
      const color = t < -0.85 ? dark : stripe ? lime : white
      colors.push(color.r, color.g, color.b)
      if (row === 0) continue
      const a = row * steps + i
      const b = row * steps + (i + 1) % steps
      indices.push(a - steps, a, b, a - steps, b, b - steps)
    }
  })
  const last = positions.length / 3 - steps
  for (let i = 1; i < steps - 1; i++) indices.push(0, i, i + 1, last, last + i + 1, last + i)
  if (side < 0) indices.reverse()
  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3))
  geometry.setIndex(indices)
  geometry.computeVertexNormals()
  const shoe = new THREE.Group()
  shoe.add(new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true })))
  for (let i = 0; i < 4; i++) {
    const lace = new THREE.Mesh(new THREE.CapsuleGeometry(0.004, 0.064, 4, 8), new THREE.MeshStandardMaterial({ color: dark }))
    lace.position.set(side * 0.161, 0.114 - i * 0.009, 0.002 + i * 0.015)
    lace.rotation.z = Math.PI / 2
    shoe.add(lace)
  }
  return shoe
}
