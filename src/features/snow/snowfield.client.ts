'use client'

import {
  addSnowball,
  BASE_FRAME_MS,
  collideSnowballs,
  drawSnow,
  hasFreeSnowball,
  initialPileHeight,
  MAX_DEBRIS,
  MAX_SNOWBALLS,
  MAX_SNOWMEN,
  MIN_GRAB_RADIUS,
  moveSnowball,
  pokeSnowman,
  respawnFlake,
  rollOver,
  scoopPile,
  SNOWMAN_BODY_RADIUS,
  SNOWMAN_HEIGHT,
  snowmanBaseY,
  type SnowState,
  stepDebris,
  stepFlakes,
  stepSnowballs,
  stepSnowmen,
} from './snow-sim.hot'

const MAX_FRAME_STEPS = 3
const FLAKES_PER_10K_SQUARE_PX = 12
const SWEEP_REACH_ABOVE_PILE = 24
const SNOWBALL_FORM_MASS = 48
const MAX_THROW_SPEED = 14
const THROW_HOLD_STILL_MS = 100
const SHOVEL_CURSOR = 'url(/snow-shovel.png) 9 37, grabbing'
const NOT_SHOVELABLE = '.snow-stage, .snow-toolbar, section, a, button, input, label'

export interface SnowfieldController {
  setFallSpeed: (fallSpeed: number) => void
  reset: () => void
  stop: () => void
  takeFrameCost: () => { averageMs: number; maxMs: number }
}

const clamp = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

function createSnowState(maxPileHeight: number): SnowState {
  return {
    width: 0,
    height: 0,
    maxPileHeight,
    fallSpeed: 1,
    pile: new Uint8Array(0),
    flakeCount: 0,
    flakeX: new Float32Array(0),
    flakeY: new Float32Array(0),
    flakeSpeed: new Float32Array(0),
    flakeDrift: new Float32Array(0),
    flakeKind: new Uint8Array(0),
    debrisCount: 0,
    debrisX: new Float32Array(MAX_DEBRIS),
    debrisY: new Float32Array(MAX_DEBRIS),
    debrisVx: new Float32Array(MAX_DEBRIS),
    debrisVy: new Float32Array(MAX_DEBRIS),
    ballAlive: new Uint8Array(MAX_SNOWBALLS),
    ballX: new Float64Array(MAX_SNOWBALLS),
    ballY: new Float64Array(MAX_SNOWBALLS),
    ballVx: new Float64Array(MAX_SNOWBALLS),
    ballVy: new Float64Array(MAX_SNOWBALLS),
    ballMass: new Float64Array(MAX_SNOWBALLS),
    ballRadius: new Float64Array(MAX_SNOWBALLS),
    heldBall: -1,
    heldVx: 0,
    heldVy: 0,
    snowmanAlive: new Uint8Array(MAX_SNOWMEN),
    snowmanX: new Float64Array(MAX_SNOWMEN),
    snowmanShake: new Float32Array(MAX_SNOWMEN),
    snowmanClicks: new Uint8Array(MAX_SNOWMEN),
  }
}

function createHandle(stage: HTMLElement, className: string) {
  const handle = document.createElement('div')
  handle.className = className
  handle.hidden = true
  stage.append(handle)
  return handle
}

export function startSnowfield(
  canvas: HTMLCanvasElement,
  { maxPileHeight }: { maxPileHeight: number },
): SnowfieldController | undefined {
  const context = canvas.getContext('2d')
  const stage = canvas.parentElement
  if (!context || !stage) return undefined

  const state = createSnowState(maxPileHeight)
  const ballHandles = Array.from({ length: MAX_SNOWBALLS }, () => createHandle(stage, 'snowball-handle'))
  const snowmanHandles = Array.from({ length: MAX_SNOWMEN }, () => createHandle(stage, 'snowman-handle'))
  const placedBallX = new Float64Array(MAX_SNOWBALLS).fill(Number.NaN)
  const placedBallY = new Float64Array(MAX_SNOWBALLS).fill(Number.NaN)
  const placedBallSize = new Float64Array(MAX_SNOWBALLS).fill(Number.NaN)
  const placedSnowmanX = new Float64Array(MAX_SNOWMEN).fill(Number.NaN)
  const placedSnowmanY = new Float64Array(MAX_SNOWMEN).fill(Number.NaN)

  let stageLeft = 0
  let stageTop = 0
  let stageBottom = 0
  let pointerX = 0
  let pointerY = 0
  let hasPointerMoved = false
  let previousSweepX = -1
  let sweptMass = 0
  let isShoveling = false
  let throwVx = 0
  let throwVy = 0
  let lastDragX = 0
  let lastDragY = 0
  let lastDragAt = 0
  let lastFrameAt = performance.now()
  let animationFrame = 0
  let frameCostTotal = 0
  let frameCostMax = 0
  let frameCostCount = 0

  const seedPile = (from: number) => {
    for (let x = from; x < state.pile.length; x++) state.pile[x] = initialPileHeight(x, maxPileHeight)
  }

  const scatterFlakes = () => {
    for (let index = 0; index < state.flakeCount; index++) respawnFlake(state, index, Math.random() * state.height)
  }

  const resize = () => {
    const rect = canvas.getBoundingClientRect()
    const pixelRatio = window.devicePixelRatio
    stageLeft = rect.left
    stageTop = rect.top
    stageBottom = rect.bottom
    state.width = Math.round(rect.width)
    state.height = Math.round(rect.height)
    canvas.width = state.width * pixelRatio
    canvas.height = state.height * pixelRatio
    context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0)
    if (state.pile.length < state.width) {
      const seededWidth = state.pile.length
      const grown = new Uint8Array(state.width)
      grown.set(state.pile)
      state.pile = grown
      seedPile(seededWidth)
    }
    const flakeCount = Math.ceil(((state.width * state.height) / 10_000) * FLAKES_PER_10K_SQUARE_PX)
    if (flakeCount > state.flakeX.length) {
      state.flakeX = new Float32Array(flakeCount)
      state.flakeY = new Float32Array(flakeCount)
      state.flakeSpeed = new Float32Array(flakeCount)
      state.flakeDrift = new Float32Array(flakeCount)
      state.flakeKind = new Uint8Array(flakeCount)
    }
    state.flakeCount = flakeCount
    scatterFlakes()
    for (let ball = 0; ball < MAX_SNOWBALLS; ball++) moveSnowball(state, ball, state.ballX[ball], state.ballY[ball])
  }

  const setStageCursor = (cursor: string) => {
    stage.style.pointerEvents = cursor ? 'auto' : ''
    stage.style.cursor = cursor
    stage.classList.toggle('is-dragging', cursor !== '')
  }

  const dragSnowball = (ball: number, clientX: number, clientY: number) => {
    const now = performance.now()
    const elapsedSteps = (now - lastDragAt) / BASE_FRAME_MS
    if (elapsedSteps > 0) {
      throwVx = (throwVx + (clientX - lastDragX) / elapsedSteps) / 2
      throwVy = (throwVy + (clientY - lastDragY) / elapsedSteps) / 2
      lastDragX = clientX
      lastDragY = clientY
      lastDragAt = now
    }
    const fromX = state.ballX[ball]
    moveSnowball(state, ball, clientX - stageLeft, clientY - stageTop)
    rollOver(state, ball, fromX, state.ballX[ball])
  }

  const grabSnowball = (ball: number, clientX: number, clientY: number, cursor: string) => {
    state.heldBall = ball
    throwVx = 0
    throwVy = 0
    lastDragX = clientX
    lastDragY = clientY
    lastDragAt = performance.now()
    setStageCursor(cursor)
    dragSnowball(ball, clientX, clientY)
  }

  const resolveHeldVelocity = () => {
    const isHeldStill = performance.now() - lastDragAt > THROW_HOLD_STILL_MS
    state.heldVx = isHeldStill ? 0 : clamp(throwVx, MAX_THROW_SPEED)
    state.heldVy = isHeldStill ? 0 : clamp(throwVy, MAX_THROW_SPEED)
  }

  const releaseSnowball = () => {
    if (state.heldBall < 0) return
    resolveHeldVelocity()
    if (state.ballAlive[state.heldBall] === 1) {
      state.ballVx[state.heldBall] = state.heldVx
      state.ballVy[state.heldBall] = state.heldVy
    }
    state.heldBall = -1
    setStageCursor('')
  }

  const isNearPile = (clientX: number, clientY: number) => {
    const column = Math.round(clientX - stageLeft)
    if (column < 0 || column >= state.width) return false
    return clientY <= stageBottom && clientY >= stageBottom - state.pile[column] - SWEEP_REACH_ABOVE_PILE
  }

  const stopShoveling = () => {
    if (!isShoveling) return
    isShoveling = false
    setStageCursor('')
  }

  const shovel = () => {
    if (!isShoveling || !hasPointerMoved) return
    hasPointerMoved = false
    if (!isNearPile(pointerX, pointerY)) {
      previousSweepX = -1
      return
    }
    const x = Math.round(pointerX - stageLeft)
    const startX = previousSweepX < 0 ? x : previousSweepX
    previousSweepX = x
    if (!hasFreeSnowball(state)) return
    sweptMass += scoopPile(state, startX, x)
    if (sweptMass < SNOWBALL_FORM_MASS) return
    const ball = addSnowball(state, x, sweptMass)
    sweptMass = 0
    if (ball < 0) return
    isShoveling = false
    grabSnowball(ball, pointerX, pointerY, SHOVEL_CURSOR)
  }

  const placeHandles = () => {
    for (let ball = 0; ball < MAX_SNOWBALLS; ball++) {
      const handle = ballHandles[ball]
      const isAlive = state.ballAlive[ball] === 1
      if (handle.hidden === isAlive) handle.hidden = !isAlive
      if (!isAlive) continue
      const size = Math.max(state.ballRadius[ball], MIN_GRAB_RADIUS) * 2
      const x = state.ballX[ball]
      const y = state.ballY[ball]
      if (x === placedBallX[ball] && y === placedBallY[ball] && size === placedBallSize[ball]) continue
      placedBallX[ball] = x
      placedBallY[ball] = y
      placedBallSize[ball] = size
      handle.style.width = handle.style.height = `${size}px`
      handle.style.transform = `translate(${x - size / 2}px, ${y - size / 2}px)`
    }
    for (let snowman = 0; snowman < MAX_SNOWMEN; snowman++) {
      const handle = snowmanHandles[snowman]
      const isAlive = state.snowmanAlive[snowman] === 1
      if (handle.hidden === isAlive) handle.hidden = !isAlive
      if (!isAlive) continue
      const x = state.snowmanX[snowman] - SNOWMAN_BODY_RADIUS
      const y = snowmanBaseY(state, snowman) - SNOWMAN_HEIGHT
      if (x === placedSnowmanX[snowman] && y === placedSnowmanY[snowman]) continue
      placedSnowmanX[snowman] = x
      placedSnowmanY[snowman] = y
      handle.style.transform = `translate(${x}px, ${y}px)`
    }
  }

  const runFrame = (now: number) => {
    const frameSteps = Math.min((now - lastFrameAt) / BASE_FRAME_MS, MAX_FRAME_STEPS)
    lastFrameAt = now
    if (frameSteps > 0) {
      resolveHeldVelocity()
      shovel()
      stepFlakes(state, frameSteps)
      stepDebris(state, frameSteps)
      stepSnowballs(state, frameSteps)
      collideSnowballs(state)
      stepSnowmen(state, frameSteps)
      if (state.heldBall >= 0 && state.ballAlive[state.heldBall] === 0) releaseSnowball()
      drawSnow(context, state)
      placeHandles()
      const frameCost = performance.now() - now
      frameCostTotal += frameCost
      frameCostMax = Math.max(frameCostMax, frameCost)
      frameCostCount += 1
    }
    animationFrame = requestAnimationFrame(runFrame)
  }

  const trackPointer = (event: PointerEvent) => {
    pointerX = event.clientX
    pointerY = event.clientY
    hasPointerMoved = true
    if (state.heldBall >= 0) dragSnowball(state.heldBall, pointerX, pointerY)
    else if (isShoveling) setStageCursor(SHOVEL_CURSOR)
  }

  const startShoveling = (event: PointerEvent) => {
    if (event.button !== 0 || state.heldBall >= 0) return
    if (!(event.target instanceof Element) || event.target.closest(NOT_SHOVELABLE)) return
    event.preventDefault()
    isShoveling = true
    previousSweepX = -1
    trackPointer(event)
  }

  const releasePointer = () => {
    releaseSnowball()
    stopShoveling()
  }

  ballHandles.forEach((handle, ball) => {
    handle.addEventListener('pointerdown', (event) => {
      event.preventDefault()
      grabSnowball(ball, event.clientX, event.clientY, 'grabbing')
    })
  })
  snowmanHandles.forEach((handle, snowman) => {
    handle.style.width = `${SNOWMAN_BODY_RADIUS * 2}px`
    handle.style.height = `${SNOWMAN_HEIGHT}px`
    handle.addEventListener('click', () => pokeSnowman(state, snowman))
  })

  resize()
  const resizeObserver = new ResizeObserver(resize)
  resizeObserver.observe(canvas)
  document.addEventListener('pointermove', trackPointer, { passive: true })
  document.addEventListener('pointerdown', startShoveling)
  document.addEventListener('pointerup', releasePointer)
  document.addEventListener('pointercancel', releasePointer)
  animationFrame = requestAnimationFrame(runFrame)

  return {
    setFallSpeed: (fallSpeed) => {
      state.fallSpeed = fallSpeed
    },
    reset: () => {
      releasePointer()
      state.ballAlive.fill(0)
      state.snowmanAlive.fill(0)
      state.debrisCount = 0
      sweptMass = 0
      previousSweepX = -1
      seedPile(0)
      scatterFlakes()
    },
    takeFrameCost: () => {
      const cost = { averageMs: frameCostCount > 0 ? frameCostTotal / frameCostCount : 0, maxMs: frameCostMax }
      frameCostTotal = 0
      frameCostMax = 0
      frameCostCount = 0
      return cost
    },
    stop: () => {
      cancelAnimationFrame(animationFrame)
      resizeObserver.disconnect()
      document.removeEventListener('pointermove', trackPointer)
      document.removeEventListener('pointerdown', startShoveling)
      document.removeEventListener('pointerup', releasePointer)
      document.removeEventListener('pointercancel', releasePointer)
      setStageCursor('')
      for (const handle of ballHandles) handle.remove()
      for (const handle of snowmanHandles) handle.remove()
    },
  }
}
