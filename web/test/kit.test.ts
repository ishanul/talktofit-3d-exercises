import { expect, it } from 'vitest'
import { trainer } from '../src/player/kit'
import { Mesh } from 'three'

it('builds mirrored trainers with finite geometry for both foot joints', () => {
  const left = trainer(-1)
  const right = trainer(1)
  for (const [i, upper] of left.children.entries()) {
    const a = upper as Mesh
    const b = right.children[i] as Mesh
    expect(a.position.x).toBeCloseTo(-b.position.x)
    const positions = a.geometry.getAttribute('position')
    const other = b.geometry.getAttribute('position')
    expect(positions.array.every(Number.isFinite)).toBe(true)
    expect(a.geometry.getAttribute('normal').array.every(Number.isFinite)).toBe(true)
    if (i === 0) {
      for (let j = 0; j < positions.count; j++) {
        expect(positions.getX(j)).toBe(-other.getX(j))
        expect(positions.getY(j)).toBe(other.getY(j))
        expect(positions.getZ(j)).toBe(other.getZ(j))
      }
    }
  }
})
