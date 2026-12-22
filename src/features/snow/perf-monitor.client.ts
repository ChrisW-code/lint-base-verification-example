'use client'

const SAMPLE_INTERVAL_MS = 500
const SLOW_FRAME_MS = 25
const SAME_GC_WINDOW_MS = 50

export interface PerfSample {
  fps: number
  slowFrames: number
  longTasks: number
  gcRuns: number
  heapMb: number | undefined
}

interface ChromePerformance extends Performance {
  memory?: { usedJSHeapSize: number }
}

export function startPerfMonitor(onSample: (sample: PerfSample) => void) {
  let frames = 0
  let slowFrames = 0
  let longTasks = 0
  let gcRuns = 0
  let lastGcAt = 0
  let lastFrameAt = performance.now()
  let lastSampleAt = lastFrameAt
  let animationFrame = 0

  const collected = new FinalizationRegistry(() => {
    const now = performance.now()
    if (now - lastGcAt > SAME_GC_WINDOW_MS) gcRuns += 1
    lastGcAt = now
  })

  const longTaskObserver = PerformanceObserver.supportedEntryTypes.includes('longtask')
    ? new PerformanceObserver((list) => {
        longTasks += list.getEntries().length
      })
    : undefined
  longTaskObserver?.observe({ type: 'longtask' })

  const runFrame = (now: number) => {
    frames += 1
    if (now - lastFrameAt > SLOW_FRAME_MS) slowFrames += 1
    lastFrameAt = now
    const elapsed = now - lastSampleAt
    if (elapsed >= SAMPLE_INTERVAL_MS) {
      const heapBytes = (performance as ChromePerformance).memory?.usedJSHeapSize
      onSample({
        fps: Math.round((frames * 1000) / elapsed),
        slowFrames,
        longTasks,
        gcRuns,
        heapMb: heapBytes === undefined ? undefined : heapBytes / 1_048_576,
      })
      collected.register({}, undefined)
      frames = 0
      lastSampleAt = now
    }
    animationFrame = requestAnimationFrame(runFrame)
  }
  animationFrame = requestAnimationFrame(runFrame)

  return () => {
    cancelAnimationFrame(animationFrame)
    longTaskObserver?.disconnect()
  }
}
