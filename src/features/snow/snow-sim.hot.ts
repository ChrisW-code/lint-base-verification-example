export const BASE_FRAME_MS = 1000 / 15
export const MAX_DEBRIS = 400
export const MAX_SNOWBALLS = 10
export const MAX_SNOWMEN = 6
export const MIN_GRAB_RADIUS = 8
export const SNOWMAN_BODY_RADIUS = 12
export const SNOWMAN_HEIGHT = 37
export const MAX_SNOWBALL_MASS = 450

const SNOWMAN_READY_MASS = MAX_SNOWBALL_MASS * 0.8
const MIN_COLLECT_EFFICIENCY = 0.25
const SWEEP_RADIUS = 12
const GRAVITY = 0.35
const DEBRIS_SETTLE_CHANCE = 0.35
const SNOWBALL_GRAVITY = 1.2
const WALL_BOUNCE = 0.5
const ROLL_FRICTION = 0.9
const MIN_ROLL_SPEED = 0.1
const SNOWBALL_BOUNCE = 0.6
const SNOWMAN_HEAD_RADIUS = 8
const SNOWMAN_CLICKS_TO_MELT = 3
const SNOWMAN_SHAKE_STEPS = 6
const SNOWMAN_SHAKE_REACH = 2
const SNOWMAN_MELT_DEBRIS = 40
const COAL_COLOR = '#3A3B38'
const CARROT_COLOR = '#E8833A'
const PILE_TOP_COLOR = '#F3F3EF'
const PILE_BODY_COLOR = '#C3C5C1'
const FLAKE_COLORS = ['#868880', '#A0A299', '#C3C5C1']
const FLAKE_KIND_COUNT = 3

export interface SnowState {
  width: number
  height: number
  maxPileHeight: number
  fallSpeed: number
  pile: Uint8Array
  flakeCount: number
  flakeX: Float32Array
  flakeY: Float32Array
  flakeSpeed: Float32Array
  flakeDrift: Float32Array
  flakeKind: Uint8Array
  debrisCount: number
  debrisX: Float32Array
  debrisY: Float32Array
  debrisVx: Float32Array
  debrisVy: Float32Array
  ballAlive: Uint8Array
  ballX: Float64Array
  ballY: Float64Array
  ballVx: Float64Array
  ballVy: Float64Array
  ballMass: Float64Array
  ballRadius: Float64Array
  heldBall: number
  heldVx: number
  heldVy: number
  snowmanAlive: Uint8Array
  snowmanX: Float64Array
  snowmanShake: Float32Array
  snowmanClicks: Uint8Array
}

const randomBetween = (min: number, max: number) => min + Math.random() * (max - min)

const randomDirection = () => (Math.random() < 0.5 ? -1 : 1)

const clampBetween = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value))

export const snowballRadius = (mass: number) => Math.sqrt(mass / Math.PI)

export const collectedMass = (mass: number, snow: number) =>
  snow * Math.max(MIN_COLLECT_EFFICIENCY, 1 - mass / MAX_SNOWBALL_MASS)

export const initialPileHeight = (x: number, maxHeight: number) =>
  Math.round(maxHeight * (0.45 + 0.12 * Math.sin(x / 41) + 0.05 * Math.sin(x / 9)))

export function depositSnow(pile: Uint8Array, x: number, maxHeight: number) {
  if (pile[x] >= maxHeight) return
  pile[x] += 1
  let column = x
  while (true) {
    const height = pile[column]
    const canSlideLeft = column > 0 && height - pile[column - 1] >= 2
    const canSlideRight = column < pile.length - 1 && height - pile[column + 1] >= 2
    if (!canSlideLeft && !canSlideRight) return
    const target = canSlideLeft && canSlideRight ? column + randomDirection() : column + (canSlideLeft ? -1 : 1)
    pile[column] = height - 1
    pile[target] += 1
    column = target
  }
}

export function respawnFlake(state: SnowState, index: number, y: number) {
  const roll = Math.random()
  state.flakeX[index] = Math.random() * state.width
  state.flakeY[index] = y
  state.flakeSpeed[index] = randomBetween(0.5, 1)
  state.flakeDrift[index] = randomBetween(-0.15, 0.15)
  state.flakeKind[index] = roll < 0.5 ? 0 : roll < 0.9 ? 1 : 2
}

function pushDebris(state: SnowState, x: number, y: number, vx: number, vy: number) {
  if (state.debrisCount >= MAX_DEBRIS) return
  const index = state.debrisCount
  state.debrisX[index] = x
  state.debrisY[index] = y
  state.debrisVx[index] = vx
  state.debrisVy[index] = vy
  state.debrisCount += 1
}

function freeSlot(alive: Uint8Array) {
  for (let index = 0; index < alive.length; index++) {
    if (alive[index] === 0) return index
  }
  return -1
}

export const hasFreeSnowball = (state: SnowState) => freeSlot(state.ballAlive) >= 0

export function moveSnowball(state: SnowState, ball: number, x: number, y: number) {
  const radius = state.ballRadius[ball]
  state.ballX[ball] = clampBetween(x, radius, state.width - radius)
  state.ballY[ball] = clampBetween(y, radius, state.height - radius)
}

function growSnowball(state: SnowState, ball: number, snow: number) {
  const mass = Math.min(state.ballMass[ball] + collectedMass(state.ballMass[ball], snow), MAX_SNOWBALL_MASS)
  state.ballMass[ball] = mass
  state.ballRadius[ball] = snowballRadius(mass)
}

export function addSnowball(state: SnowState, column: number, mass: number) {
  const ball = freeSlot(state.ballAlive)
  if (ball < 0) return -1
  state.ballAlive[ball] = 1
  state.ballVx[ball] = 0
  state.ballVy[ball] = 0
  state.ballMass[ball] = 0
  growSnowball(state, ball, mass)
  moveSnowball(state, ball, column, state.height)
  return ball
}

export function rollOver(state: SnowState, ball: number, fromX: number, toX: number) {
  if (fromX === toX || state.ballMass[ball] >= MAX_SNOWBALL_MASS) return
  const reach = Math.floor(state.ballRadius[ball] / 2)
  const from = Math.max(0, Math.round(Math.min(fromX, toX)) - reach)
  const to = Math.min(state.width - 1, Math.round(Math.max(fromX, toX)) + reach)
  const bottom = state.ballY[ball] + state.ballRadius[ball]
  let snow = 0
  for (let column = from; column <= to; column++) {
    if (bottom < state.height - state.pile[column]) continue
    snow += state.pile[column]
    state.pile[column] = 0
  }
  if (snow > 0) growSnowball(state, ball, snow)
}

export function sweepPile(
  state: SnowState,
  startX: number,
  cursorX: number,
  pushX: number,
  canScoop: boolean,
  canFling: boolean,
) {
  const from = Math.max(0, Math.min(startX, cursorX) - SWEEP_RADIUS)
  const to = Math.min(state.width, Math.max(startX, cursorX) + SWEEP_RADIUS)
  let scooped = 0
  for (let column = from; column < to; column++) {
    const columnHeight = state.pile[column]
    if (canScoop) {
      scooped += columnHeight
      state.pile[column] = 0
      continue
    }
    if (!canFling) continue
    const awayFromCursor = Math.sign(column - cursorX) || randomDirection()
    for (let level = 0; level < columnHeight; level++) {
      pushDebris(
        state,
        column,
        state.height - 1 - level,
        awayFromCursor * randomBetween(0.4, 1.8) + pushX,
        -randomBetween(1.2, 3.4),
      )
    }
    state.pile[column] = 0
  }
  return scooped
}

function snowballAt(state: SnowState, x: number, y: number) {
  for (let ball = 0; ball < MAX_SNOWBALLS; ball++) {
    if (state.ballAlive[ball] === 0) continue
    const dx = x - state.ballX[ball]
    const dy = y - state.ballY[ball]
    const radius = state.ballRadius[ball]
    if (dx * dx + dy * dy <= radius * radius) return ball
  }
  return -1
}

function topOfSnowballs(state: SnowState) {
  let top = Infinity
  for (let ball = 0; ball < MAX_SNOWBALLS; ball++) {
    if (state.ballAlive[ball] === 1) top = Math.min(top, state.ballY[ball] - state.ballRadius[ball])
  }
  return top
}

export function stepFlakes(state: SnowState, frameSteps: number) {
  const { width, height, pile, maxPileHeight } = state
  const fallSteps = frameSteps * state.fallSpeed
  const snowballsTop = topOfSnowballs(state)
  for (let index = 0; index < state.flakeCount; index++) {
    const y = state.flakeY[index] + state.flakeSpeed[index] * fallSteps
    const x = (state.flakeX[index] + state.flakeDrift[index] * fallSteps + width) % width
    state.flakeY[index] = y
    state.flakeX[index] = x
    const hitBall = y < snowballsTop ? -1 : snowballAt(state, x, y)
    if (hitBall >= 0) {
      growSnowball(state, hitBall, 1)
      respawnFlake(state, index, -2)
      continue
    }
    const column = Math.round(x) % width
    if (y < height - pile[column]) continue
    const kind = state.flakeKind[index]
    const from = Math.max(0, column + (kind === 2 ? -1 : 0))
    const to = Math.min(width - 1, column + (kind === 0 ? 0 : 1))
    for (let target = from; target <= to; target++) depositSnow(pile, target, maxPileHeight)
    respawnFlake(state, index, -2)
  }
}

export function stepDebris(state: SnowState, frameSteps: number) {
  const { width, height, pile } = state
  let index = 0
  while (index < state.debrisCount) {
    const vy = state.debrisVy[index] + GRAVITY * frameSteps
    const x = state.debrisX[index] + state.debrisVx[index] * frameSteps
    const y = state.debrisY[index] + vy * frameSteps
    const column = Math.round(x)
    const isInside = column >= 0 && column < width
    if (isInside && !(vy > 0 && y >= height - pile[column])) {
      state.debrisVy[index] = vy
      state.debrisX[index] = x
      state.debrisY[index] = y
      index += 1
      continue
    }
    if (isInside && Math.random() < DEBRIS_SETTLE_CHANCE) depositSnow(pile, column, state.maxPileHeight)
    const last = state.debrisCount - 1
    state.debrisX[index] = state.debrisX[last]
    state.debrisY[index] = state.debrisY[last]
    state.debrisVx[index] = state.debrisVx[last]
    state.debrisVy[index] = state.debrisVy[last]
    state.debrisCount = last
  }
}

const restYOf = (state: SnowState, ball: number) =>
  state.height - state.pile[Math.round(state.ballX[ball])] - state.ballRadius[ball]

export function stepSnowballs(state: SnowState, frameSteps: number) {
  for (let ball = 0; ball < MAX_SNOWBALLS; ball++) {
    if (state.ballAlive[ball] === 0 || ball === state.heldBall) continue
    if (state.ballVx[ball] === 0 && state.ballY[ball] === restYOf(state, ball)) continue
    const radius = state.ballRadius[ball]
    const fromX = state.ballX[ball]
    let vx = state.ballVx[ball]
    let vy = state.ballVy[ball] + SNOWBALL_GRAVITY * frameSteps
    let x = fromX + vx * frameSteps
    if (x < radius || x > state.width - radius) {
      x = clampBetween(x, radius, state.width - radius)
      vx *= -WALL_BOUNCE
    }
    let y = state.ballY[ball] + vy * frameSteps
    if (y < radius) {
      y = radius
      vy = 0
    }
    state.ballX[ball] = x
    const restY = restYOf(state, ball)
    const hasLanded = y >= restY
    if (hasLanded) {
      y = restY
      vy = 0
      vx *= ROLL_FRICTION ** frameSteps
      if (Math.abs(vx) < MIN_ROLL_SPEED) vx = 0
    }
    state.ballY[ball] = y
    state.ballVx[ball] = vx
    state.ballVy[ball] = vy
    if (hasLanded) rollOver(state, ball, fromX, x)
  }
}

const velocityXOf = (state: SnowState, ball: number) => (ball === state.heldBall ? state.heldVx : state.ballVx[ball])

const velocityYOf = (state: SnowState, ball: number) => (ball === state.heldBall ? state.heldVy : state.ballVy[ball])

const speedOf = (state: SnowState, ball: number) =>
  Math.abs(velocityXOf(state, ball)) + Math.abs(velocityYOf(state, ball))

function bounceApart(state: SnowState, ball: number, other: number, normalX: number, normalY: number, overlap: number) {
  const isEitherHeld = ball === state.heldBall || other === state.heldBall
  const closingSpeed =
    (velocityXOf(state, ball) - velocityXOf(state, other)) * normalX +
    (velocityYOf(state, ball) - velocityYOf(state, other)) * normalY
  const share = isEitherHeld ? 1 : 0.5
  const impulse = Math.max(0, closingSpeed) * (1 + SNOWBALL_BOUNCE) * share
  if (ball !== state.heldBall) {
    state.ballVx[ball] -= impulse * normalX
    state.ballVy[ball] -= impulse * normalY
    moveSnowball(
      state,
      ball,
      state.ballX[ball] - normalX * overlap * share,
      state.ballY[ball] - normalY * overlap * share,
    )
  }
  if (other !== state.heldBall) {
    state.ballVx[other] += impulse * normalX
    state.ballVy[other] += impulse * normalY
    moveSnowball(
      state,
      other,
      state.ballX[other] + normalX * overlap * share,
      state.ballY[other] + normalY * overlap * share,
    )
  }
}

const isSnowmanReady = (state: SnowState, ball: number) => state.ballMass[ball] >= SNOWMAN_READY_MASS

export function collideSnowballs(state: SnowState) {
  for (let ball = 0; ball < MAX_SNOWBALLS; ball++) {
    if (state.ballAlive[ball] === 0) continue
    for (let other = ball + 1; other < MAX_SNOWBALLS; other++) {
      if (state.ballAlive[other] === 0) continue
      const dx = state.ballX[other] - state.ballX[ball]
      const dy = state.ballY[other] - state.ballY[ball]
      const reach = state.ballRadius[ball] + state.ballRadius[other]
      const distance = Math.hypot(dx, dy)
      if (distance >= reach) continue
      const snowman = freeSlot(state.snowmanAlive)
      if (snowman < 0 || !isSnowmanReady(state, ball) || !isSnowmanReady(state, other)) {
        const normalX = distance > 0 ? dx / distance : 1
        const normalY = distance > 0 ? dy / distance : 0
        bounceApart(state, ball, other, normalX, normalY, reach - distance)
        continue
      }
      const hitBall = ball === state.heldBall || speedOf(state, ball) > speedOf(state, other) ? other : ball
      state.snowmanAlive[snowman] = 1
      state.snowmanClicks[snowman] = 0
      state.snowmanShake[snowman] = 0
      state.snowmanX[snowman] = clampBetween(
        state.ballX[hitBall],
        SNOWMAN_BODY_RADIUS,
        state.width - SNOWMAN_BODY_RADIUS,
      )
      state.ballAlive[ball] = 0
      state.ballAlive[other] = 0
      return
    }
  }
}

export const snowmanBaseY = (state: SnowState, snowman: number) =>
  state.height - state.pile[Math.round(state.snowmanX[snowman])]

export function pokeSnowman(state: SnowState, snowman: number) {
  state.snowmanClicks[snowman] += 1
  state.snowmanShake[snowman] = SNOWMAN_SHAKE_STEPS
  if (state.snowmanClicks[snowman] < SNOWMAN_CLICKS_TO_MELT) return
  state.snowmanAlive[snowman] = 0
  for (let piece = 0; piece < SNOWMAN_MELT_DEBRIS; piece++) {
    pushDebris(
      state,
      state.snowmanX[snowman] + randomBetween(-10, 10),
      snowmanBaseY(state, snowman) - randomBetween(0, SNOWMAN_HEIGHT),
      randomBetween(-1.5, 1.5),
      -randomBetween(0.5, 2.5),
    )
  }
}

export function stepSnowmen(state: SnowState, frameSteps: number) {
  for (let snowman = 0; snowman < MAX_SNOWMEN; snowman++) {
    if (state.snowmanShake[snowman] > 0) {
      state.snowmanShake[snowman] = Math.max(0, state.snowmanShake[snowman] - frameSteps)
    }
  }
}

function fillDisc(context: CanvasRenderingContext2D, centerX: number, centerY: number, radius: number) {
  const reach = Math.floor(radius)
  for (let dy = -reach; dy <= reach; dy++) {
    const halfWidth = Math.round(Math.sqrt(radius * radius - dy * dy))
    context.fillRect(centerX - halfWidth, centerY + dy, halfWidth * 2 + 1, 1)
  }
}

function drawFlakes(context: CanvasRenderingContext2D, state: SnowState) {
  for (let kind = 0; kind < FLAKE_KIND_COUNT; kind++) {
    context.fillStyle = FLAKE_COLORS[kind]
    for (let index = 0; index < state.flakeCount; index++) {
      if (state.flakeKind[index] !== kind) continue
      const x = Math.round(state.flakeX[index])
      const y = Math.round(state.flakeY[index])
      if (kind === 0) context.fillRect(x, y, 1, 1)
      else if (kind === 1) context.fillRect(x, y, 2, 2)
      else {
        context.fillRect(x, y - 1, 1, 3)
        context.fillRect(x - 1, y, 3, 1)
      }
    }
  }
}

function drawSnowman(context: CanvasRenderingContext2D, state: SnowState, snowman: number) {
  const shake = state.snowmanShake[snowman]
  const sway = shake > 0 ? Math.round(Math.sin(shake * 4) * SNOWMAN_SHAKE_REACH) : 0
  const x = Math.round(state.snowmanX[snowman]) + sway
  const baseY = snowmanBaseY(state, snowman)
  const bodyY = baseY - SNOWMAN_BODY_RADIUS
  const headY = baseY - SNOWMAN_HEIGHT + SNOWMAN_HEAD_RADIUS
  context.fillStyle = PILE_BODY_COLOR
  fillDisc(context, x, bodyY, SNOWMAN_BODY_RADIUS)
  fillDisc(context, x, headY, SNOWMAN_HEAD_RADIUS)
  context.fillStyle = PILE_TOP_COLOR
  fillDisc(context, x - 1, bodyY - 1, SNOWMAN_BODY_RADIUS - 1)
  fillDisc(context, x - 1, headY - 1, SNOWMAN_HEAD_RADIUS - 1)
  context.fillStyle = COAL_COLOR
  context.fillRect(x - 4, headY - 3, 2, 2)
  context.fillRect(x + 2, headY - 3, 2, 2)
  context.fillRect(x - 1, bodyY - 5, 2, 2)
  context.fillRect(x - 1, bodyY + 1, 2, 2)
  context.fillStyle = CARROT_COLOR
  context.fillRect(x - 1, headY, 5, 2)
}

function drawPileRuns(context: CanvasRenderingContext2D, state: SnowState, isBody: number) {
  const { width, height, pile } = state
  let runStart = 0
  for (let x = 1; x <= width; x++) {
    if (x < width && pile[x] === pile[runStart]) continue
    const runHeight = pile[runStart]
    if (runHeight > isBody) {
      context.fillRect(runStart, height - runHeight + isBody, x - runStart, isBody ? runHeight - 1 : 1)
    }
    runStart = x
  }
}

export function drawSnow(context: CanvasRenderingContext2D, state: SnowState) {
  const { width, height } = state
  context.clearRect(0, 0, width, height)
  drawFlakes(context, state)
  // eslint-disable-next-line arch/no-alloc-in-hot -- demo 8: delete this line
  const pileColors = [PILE_BODY_COLOR, PILE_TOP_COLOR]
  context.fillStyle = pileColors[0]
  drawPileRuns(context, state, 1)
  context.fillStyle = pileColors[1]
  drawPileRuns(context, state, 0)
  for (let index = 0; index < state.debrisCount; index++) {
    context.fillRect(Math.round(state.debrisX[index]), Math.round(state.debrisY[index]), 1, 1)
  }
  for (let ball = 0; ball < MAX_SNOWBALLS; ball++) {
    if (state.ballAlive[ball] === 0) continue
    const x = Math.round(state.ballX[ball])
    const y = Math.round(state.ballY[ball])
    const radius = state.ballRadius[ball]
    context.fillStyle = PILE_BODY_COLOR
    fillDisc(context, x, y, radius)
    context.fillStyle = PILE_TOP_COLOR
    fillDisc(context, x - 1, y - 1, radius - 1)
    if (!isSnowmanReady(state, ball)) continue
    context.fillStyle = COAL_COLOR
    context.fillRect(x - 4, y - 3, 2, 2)
    context.fillRect(x + 2, y - 3, 2, 2)
  }
  for (let snowman = 0; snowman < MAX_SNOWMEN; snowman++) {
    if (state.snowmanAlive[snowman] === 1) drawSnowman(context, state, snowman)
  }
}
