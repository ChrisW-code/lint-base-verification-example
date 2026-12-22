import assert from 'node:assert/strict'
import { describe, test } from 'node:test'

import { collectedMass, depositSnow, MAX_SNOWBALL_MASS, snowballRadius } from './snow-sim.hot.ts'

describe('depositSnow', () => {
  test('stacks on a flat pile where it lands', () => {
    const pile = new Uint8Array(3)
    depositSnow(pile, 1, 6)
    assert.deepEqual([...pile], [0, 1, 0])
  })

  test('slides down to a neighbour that is two lower', () => {
    const pile = new Uint8Array([0, 1, 1])
    depositSnow(pile, 1, 6)
    assert.deepEqual([...pile], [1, 1, 1])
  })

  test('keeps the slope of a mound at most one per column', () => {
    const pile = new Uint8Array(21)
    for (let i = 0; i < 40; i++) depositSnow(pile, 10, 6)
    for (let x = 1; x < pile.length; x++) assert.ok(Math.abs(pile[x] - pile[x - 1]) <= 1)
  })

  test('adds nothing to a column already at the maximum height', () => {
    const pile = new Uint8Array([6, 6, 6])
    depositSnow(pile, 1, 6)
    assert.deepEqual([...pile], [6, 6, 6])
  })
})

describe('snowball growth', () => {
  test('returns the radius of a disc with the given area', () => {
    assert.equal(snowballRadius(Math.PI * 9), 3)
  })

  test('collects all the snow when the ball has no mass', () => {
    assert.equal(collectedMass(0, 10), 10)
  })

  test('collects a quarter of the snow when the ball is at maximum mass', () => {
    assert.equal(collectedMass(MAX_SNOWBALL_MASS, 10), 2.5)
  })
})
