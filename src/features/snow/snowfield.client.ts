'use client'

const BASE_FRAMES_PER_SECOND = 15
const BURST_FRAMES_PER_SECOND = 30
const BASE_FRAME_MS = 1000 / BASE_FRAMES_PER_SECOND
const MAX_FRAME_STEPS = 3
const FLAKES_PER_10K_SQUARE_PX = 12
const SWEEP_RADIUS = 12
const SWEEP_REACH_ABOVE_PILE = 16
const SWEEP_PUSH_FACTOR = 0.15
const MAX_SWEEP_PUSH = 2
const GRAVITY = 0.35
const MAX_DEBRIS = 400
const DEBRIS_SETTLE_CHANCE = 0.35
const SNOWBALL_FORM_MASS = 48
const MAX_SNOWBALL_MASS = 200
const MAX_SNOWBALLS = 3
const MIN_GRAB_RADIUS = 8
const SHOVEL_CURSOR = `url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 48 48'%3E%3Cpath d='M30 4l6 6-14 14-6-6z' fill='%238B5A2B' stroke='%230B1220' stroke-width='2'/%3E%3Cpath d='M8 30l10-10 10 10-8 14H12z' fill='%23CBD5E1' stroke='%230B1220' stroke-width='2'/%3E%3C/svg%3E") 16 42, grabbing`
const PILE_TOP_COLOR = '#F3F3EF'
const PILE_BODY_COLOR = '#C3C5C1'

type DrawFlake = (
  context: CanvasRenderingContext2D,
  x: number,
  y: number
) => void

const FLAKE_KINDS: { columns: number[]; color: string; draw: DrawFlake }[] = [
  {
    columns: [0],
    color: '#868880',
    draw: (context, x, y) => context.fillRect(x, y, 1, 1),
  },
  {
    columns: [0, 1],
    color: '#A0A299',
    draw: (context, x, y) => context.fillRect(x, y, 2, 2),
  },
  {
    columns: [-1, 0, 1],
    color: '#C3C5C1',
    draw: (context, x, y) => {
      context.fillRect(x, y - 1, 1, 3)
      context.fillRect(x - 1, y, 3, 1)
    },
  },
]
const FLAKE_KIND_WEIGHTS = [0.5, 0.4, 0.1]

interface Flake {
  x: number
  y: number
  speed: number
  drift: number
  kind: number
}

interface Snowball {
  x: number
  y: number
  vy: number
  mass: number
  radius: number
  handle: HTMLDivElement
}

export type SnowfallVariant = 'pile' | 'snowball'

interface Debris {
  x: number
  y: number
  vx: number
  vy: number
}

const randomBetween = (min: number, max: number) =>
  min + Math.random() * (max - min)

const randomDirection = () => (Math.random() < 0.5 ? -1 : 1)

const clamp = (value: number, limit: number) =>
  Math.max(-limit, Math.min(limit, value))

const clampBetween = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value))

const pickFlakeKind = () => {
  let roll = Math.random()
  return FLAKE_KIND_WEIGHTS.findIndex(weight => (roll -= weight) < 0)
}

const heightAt = (pile: Uint8Array, x: number) => pile[x] ?? 0

export function depositSnow(pile: Uint8Array, x: number, maxHeight: number) {
  if (heightAt(pile, x) >= maxHeight) return
  pile[x] = heightAt(pile, x) + 1
  let column = x
  while (true) {
    const height = heightAt(pile, column)
    const canSlideLeft = column > 0 && height - heightAt(pile, column - 1) >= 2
    const canSlideRight =
      column < pile.length - 1 && height - heightAt(pile, column + 1) >= 2
    if (!canSlideLeft && !canSlideRight) return
    const target =
      canSlideLeft && canSlideRight
        ? column + randomDirection()
        : column + (canSlideLeft ? -1 : 1)
    pile[column] = height - 1
    pile[target] = heightAt(pile, target) + 1
    column = target
  }
}

export const snowballRadius = (mass: number) => Math.sqrt(mass / Math.PI)

type ClockTick = (frameSteps: number) => { wantsBurst: boolean }

const subscribers = new Set<ClockTick>()
let sharedTimer: ReturnType<typeof setTimeout> | undefined
let lastTickAt = 0

function runSharedClock() {
  const now = performance.now()
  const frameSteps = Math.min(
    (now - lastTickAt) / BASE_FRAME_MS,
    MAX_FRAME_STEPS
  )
  lastTickAt = now
  let wantsBurst = false
  subscribers.forEach(tick => {
    if (tick(frameSteps).wantsBurst) wantsBurst = true
  })
  const fps = wantsBurst ? BURST_FRAMES_PER_SECOND : BASE_FRAMES_PER_SECOND
  sharedTimer = setTimeout(runSharedClock, 1000 / fps)
}

function subscribeToSharedClock(onTick: ClockTick) {
  subscribers.add(onTick)
  if (!sharedTimer) {
    lastTickAt = performance.now()
    sharedTimer = setTimeout(runSharedClock, BASE_FRAME_MS)
  }
  return () => {
    subscribers.delete(onTick)
    if (subscribers.size > 0) return
    clearTimeout(sharedTimer)
    sharedTimer = undefined
  }
}

const pileMemory = new Map<string, Uint8Array>()

const initialHeightAt = (x: number, maxHeight: number) =>
  Math.round(maxHeight * (0.45 + 0.12 * Math.sin(x / 41) + 0.05 * Math.sin(x / 9)))

function rememberedPile(pileKey: string, width: number, maxHeight: number) {
  const remembered = pileMemory.get(pileKey) ?? new Uint8Array(0)
  if (remembered.length >= width) return remembered
  const grown = new Uint8Array(width)
  grown.set(remembered)
  for (let x = remembered.length; x < width; x++) grown[x] = initialHeightAt(x, maxHeight)
  pileMemory.set(pileKey, grown)
  return grown
}

export function startSnowfield(
  canvas: HTMLCanvasElement,
  {
    pileKey,
    maxPileHeight,
    variant,
  }: { pileKey: string; maxPileHeight: number; variant: SnowfallVariant }
) {
  const context = canvas.getContext('2d')
  if (!context) return
  const stage = canvas.parentElement

  let width = 0
  let height = 0
  let pile: Uint8Array = new Uint8Array(0)
  let flakes: Flake[] = []
  let debris: Debris[] = []
  let pointer: { x: number; y: number } | null = null
  let previousSweepX: number | null = null
  const snowballs: Snowball[] = []
  let heldSnowball: Snowball | undefined
  let isSnowballFalling = false
  let sweptMass = 0
  let isShoveling = false

  const spawnFlake = (y: number): Flake => ({
    x: Math.random() * width,
    y,
    speed: randomBetween(0.5, 1),
    drift: randomBetween(-0.15, 0.15),
    kind: pickFlakeKind(),
  })

  const resize = () => {
    const rect = canvas.getBoundingClientRect()
    const pixelRatio = window.devicePixelRatio
    width = Math.round(rect.width)
    height = Math.round(rect.height)
    canvas.width = width * pixelRatio
    canvas.height = height * pixelRatio
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    pile = rememberedPile(pileKey, width, maxPileHeight).subarray(0, width)
    const flakeCount = Math.ceil(
      ((width * height) / 10_000) * FLAKES_PER_10K_SQUARE_PX
    )
    flakes = Array.from({ length: flakeCount }, () =>
      spawnFlake(Math.random() * height)
    )
    for (const ball of snowballs) moveSnowball(ball, ball.x, ball.y)
  }

  const placeHandle = (ball: Snowball) => {
    const grabRadius = Math.max(ball.radius, MIN_GRAB_RADIUS)
    ball.handle.style.width = ball.handle.style.height = `${grabRadius * 2}px`
    ball.handle.style.transform = `translate(${ball.x - grabRadius}px, ${ball.y - grabRadius}px)`
  }

  const moveSnowball = (ball: Snowball, x: number, y: number) => {
    ball.x = clampBetween(x, ball.radius, width - ball.radius)
    ball.y = clampBetween(y, ball.radius, height - ball.radius)
    placeHandle(ball)
  }

  const growSnowball = (ball: Snowball, mass: number) => {
    ball.mass = Math.min(ball.mass + mass, MAX_SNOWBALL_MASS)
    ball.radius = snowballRadius(ball.mass)
    placeHandle(ball)
  }

  const snowballAt = (x: number, y: number) => {
    for (const ball of snowballs) {
      const dx = x - ball.x
      const dy = y - ball.y
      if (dx * dx + dy * dy <= ball.radius * ball.radius) return ball
    }
    return undefined
  }

  const dragSnowball = (ball: Snowball, event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect()
    ball.vy = 0
    moveSnowball(ball, event.clientX - rect.left, event.clientY - rect.top)
    draw()
  }

  const addSnowball = (column: number, mass: number) => {
    if (!stage) return
    const handle = document.createElement('div')
    handle.className = 'snowball-handle'
    const ball: Snowball = {
      x: column,
      y: 0,
      vy: 0,
      mass: 0,
      radius: 0,
      handle,
    }
    growSnowball(ball, mass)
    moveSnowball(ball, column, height)
    handle.addEventListener('pointerdown', event => {
      event.preventDefault()
      handle.setPointerCapture(event.pointerId)
      heldSnowball = ball
      dragSnowball(ball, event)
    })
    handle.addEventListener('pointermove', event => {
      if (heldSnowball === ball) dragSnowball(ball, event)
    })
    handle.addEventListener('lostpointercapture', () => {
      if (heldSnowball === ball) heldSnowball = undefined
    })
    stage.append(handle)
    snowballs.push(ball)
  }

  const flingSnow = (column: number, cursorX: number, pushX: number) => {
    const columnHeight = heightAt(pile, column)
    const awayFromCursor = Math.sign(column - cursorX) || randomDirection()
    for (let level = 0; level < columnHeight; level++) {
      if (debris.length >= MAX_DEBRIS) break
      debris.push({
        x: column,
        y: height - 1 - level,
        vx: awayFromCursor * randomBetween(0.4, 1.8) + pushX,
        vy: -randomBetween(1.2, 3.4),
      })
    }
    pile[column] = 0
  }

  const scoopSnow = (column: number) => {
    sweptMass += heightAt(pile, column)
    pile[column] = 0
  }

  const isNearPile = (y: number, rect: DOMRect) =>
    y <= rect.bottom &&
    y >= rect.bottom - maxPileHeight - SWEEP_REACH_ABOVE_PILE

  const startShoveling = (event: PointerEvent) => {
    if (variant !== 'snowball' || heldSnowball) return
    if (event.pointerType !== 'mouse' || event.button !== 0) return
    const rect = canvas.getBoundingClientRect()
    const isOverPile =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      isNearPile(event.clientY, rect)
    if (!isOverPile) return
    event.preventDefault()
    isShoveling = true
  }

  const stopShoveling = () => {
    isShoveling = false
    if (!stage) return
    stage.style.pointerEvents = ''
    stage.style.cursor = ''
  }

  const sweep = (frameSteps: number) => {
    if (heldSnowball) {
      pointer = null
      previousSweepX = null
      return
    }
    if (!pointer) return
    const rect = canvas.getBoundingClientRect()
    const x = Math.round(pointer.x - rect.left)
    const isPointerNearPile = isNearPile(pointer.y, rect)
    pointer = null
    if (!isPointerNearPile) {
      previousSweepX = null
      return
    }
    const startX = previousSweepX ?? x
    previousSweepX = x
    const pushX = clamp(
      ((x - startX) / frameSteps) * SWEEP_PUSH_FACTOR,
      MAX_SWEEP_PUSH
    )
    const from = Math.max(0, Math.min(startX, x) - SWEEP_RADIUS)
    const to = Math.min(width, Math.max(startX, x) + SWEEP_RADIUS)
    for (let column = from; column < to; column++) {
      if (isShoveling) scoopSnow(column)
      else flingSnow(column, x, pushX)
    }
    if (snowballs.length >= MAX_SNOWBALLS) sweptMass = 0
    if (sweptMass < SNOWBALL_FORM_MASS) return
    addSnowball(clampBetween(x, 0, width - 1), sweptMass)
    sweptMass = 0
  }

  const stepFlakes = (frameSteps: number) => {
    for (const flake of flakes) {
      flake.y += flake.speed * frameSteps
      flake.x = (flake.x + flake.drift * frameSteps + width) % width
      const column = Math.round(flake.x) % width
      const hitSnowball = snowballAt(flake.x, flake.y)
      if (hitSnowball) {
        growSnowball(hitSnowball, 1)
        Object.assign(flake, spawnFlake(-2))
        continue
      }
      if (flake.y < height - heightAt(pile, column)) continue
      FLAKE_KINDS[flake.kind]?.columns.forEach(offset => {
        const target = column + offset
        if (target >= 0 && target < width)
          depositSnow(pile, target, maxPileHeight)
      })
      Object.assign(flake, spawnFlake(-2))
    }
  }

  const stepSnowballs = (frameSteps: number) => {
    isSnowballFalling = false
    for (const ball of snowballs) {
      if (ball === heldSnowball) continue
      const restY = height - heightAt(pile, Math.round(ball.x)) - ball.radius
      if (ball.y === restY) continue
      ball.vy += GRAVITY * frameSteps
      ball.y = Math.min(ball.y + ball.vy * frameSteps, restY)
      if (ball.y === restY) ball.vy = 0
      else isSnowballFalling = true
      placeHandle(ball)
    }
  }

  const fillDisc = (centerX: number, centerY: number, radius: number) => {
    const reach = Math.floor(radius)
    for (let dy = -reach; dy <= reach; dy++) {
      const halfWidth = Math.round(Math.sqrt(radius * radius - dy * dy))
      context.fillRect(centerX - halfWidth, centerY + dy, halfWidth * 2 + 1, 1)
    }
  }

  const stepDebris = (frameSteps: number) => {
    debris = debris.filter(piece => {
      piece.vy += GRAVITY * frameSteps
      piece.x += piece.vx * frameSteps
      piece.y += piece.vy * frameSteps
      const column = Math.round(piece.x)
      if (column < 0 || column >= width) return false
      const hasLanded =
        piece.vy > 0 && piece.y >= height - heightAt(pile, column)
      if (!hasLanded) return true
      if (Math.random() < DEBRIS_SETTLE_CHANCE)
        depositSnow(pile, column, maxPileHeight)
      return false
    })
  }

  const draw = () => {
    context.clearRect(0, 0, width, height)
    FLAKE_KINDS.forEach((kind, kindIndex) => {
      context.fillStyle = kind.color
      for (const flake of flakes) {
        if (flake.kind === kindIndex)
          kind.draw(context, Math.round(flake.x), Math.round(flake.y))
      }
    })
    context.fillStyle = PILE_BODY_COLOR
    pile.forEach((columnHeight, x) => {
      if (columnHeight > 1)
        context.fillRect(x, height - columnHeight + 1, 1, columnHeight - 1)
    })
    context.fillStyle = PILE_TOP_COLOR
    pile.forEach((columnHeight, x) => {
      if (columnHeight > 0) context.fillRect(x, height - columnHeight, 1, 1)
    })
    for (const piece of debris)
      context.fillRect(Math.round(piece.x), Math.round(piece.y), 1, 1)
    for (const ball of snowballs) {
      const x = Math.round(ball.x)
      const y = Math.round(ball.y)
      context.fillStyle = PILE_BODY_COLOR
      fillDisc(x, y, ball.radius)
      context.fillStyle = PILE_TOP_COLOR
      fillDisc(x - 1, y - 1, ball.radius - 1)
    }
  }

  const trackPointer = (event: PointerEvent) => {
    pointer = { x: event.clientX, y: event.clientY }
    if (!isShoveling || !stage) return
    stage.style.pointerEvents = 'auto'
    stage.style.cursor = SHOVEL_CURSOR
  }

  resize()
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  document.addEventListener('pointermove', trackPointer, { passive: true })
  document.addEventListener('pointerdown', startShoveling)
  document.addEventListener('pointerup', stopShoveling)
  document.addEventListener('pointercancel', stopShoveling)
  const unsubscribe = subscribeToSharedClock(frameSteps => {
    sweep(frameSteps)
    stepFlakes(frameSteps)
    stepDebris(frameSteps)
    stepSnowballs(frameSteps)
    draw()
    return { wantsBurst: debris.length > 0 || isSnowballFalling }
  })

  return () => {
    unsubscribe()
    resizeObserver.disconnect()
    document.removeEventListener('pointermove', trackPointer)
    document.removeEventListener('pointerdown', startShoveling)
    document.removeEventListener('pointerup', stopShoveling)
    document.removeEventListener('pointercancel', stopShoveling)
    stopShoveling()
    for (const ball of snowballs) ball.handle.remove()
  }
}
