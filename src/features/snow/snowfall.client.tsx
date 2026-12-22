'use client'

import { useEffect, useRef, useState } from 'react'

import { type PerfSample, startPerfMonitor } from './perf-monitor.client'
import { type SnowfieldController, startSnowfield } from './snowfield.client'

const FRAME_BUDGET_MS = 1000 / 60

interface PerfReading extends PerfSample {
  frameCostMs: number
  maxFrameCostMs: number
}

export function Snowfall({ maxPileHeight }: { maxPileHeight: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<SnowfieldController>(undefined)
  const [fallSpeed, setFallSpeed] = useState(1)
  const [isMonitorOpen, setIsMonitorOpen] = useState(true)
  const [perf, setPerf] = useState<PerfReading>()

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const field = startSnowfield(canvas, { maxPileHeight })
    fieldRef.current = field
    return () => {
      field?.stop()
      fieldRef.current = undefined
    }
  }, [maxPileHeight])

  useEffect(() => {
    if (!isMonitorOpen) return
    fieldRef.current?.takeFrameCost()
    return startPerfMonitor((sample) => {
      const frameCost = fieldRef.current?.takeFrameCost()
      setPerf({ ...sample, frameCostMs: frameCost?.averageMs ?? 0, maxFrameCostMs: frameCost?.maxMs ?? 0 })
    })
  }, [isMonitorOpen])

  const changeFallSpeed = (nextFallSpeed: number) => {
    setFallSpeed(nextFallSpeed)
    fieldRef.current?.setFallSpeed(nextFallSpeed)
  }

  return (
    <>
      <div aria-hidden className="snow-stage">
        <canvas ref={canvasRef} />
      </div>
      <aside className="snow-panel">
        <div className="snow-toolbar" role="group" aria-label="Snow controls">
          <label>
            Snowfall
            <input
              type="range"
              min={0}
              max={5}
              step={0.5}
              value={fallSpeed}
              onChange={(event) => changeFallSpeed(event.target.valueAsNumber)}
            />
            <output>{fallSpeed}x</output>
          </label>
          <div className="snow-toolbar-buttons">
            <button type="button" onClick={() => fieldRef.current?.reset()}>
              Reset
            </button>
            <button type="button" aria-pressed={isMonitorOpen} onClick={() => setIsMonitorOpen(!isMonitorOpen)}>
              Monitor
            </button>
          </div>
        </div>
        {isMonitorOpen && perf && (
          <dl className="perf-monitor" aria-label="Performance monitor">
            <dt>FPS</dt>
            <dd>{perf.fps}</dd>
            <dt>Frame work</dt>
            <dd>{perf.frameCostMs.toFixed(2)} ms</dd>
            <dt>Budget used</dt>
            <dd>{Math.round((perf.frameCostMs / FRAME_BUDGET_MS) * 100)}%</dd>
            <dt>Worst frame</dt>
            <dd>{perf.maxFrameCostMs.toFixed(2)} ms</dd>
            <dt>Slow frames</dt>
            <dd>{perf.slowFrames}</dd>
            <dt>Long tasks</dt>
            <dd>{perf.longTasks}</dd>
            <dt>GC runs seen</dt>
            <dd>{perf.gcRuns}</dd>
            {perf.heapMb !== undefined && (
              <>
                <dt>JS heap</dt>
                <dd>{perf.heapMb.toFixed(1)} MB</dd>
              </>
            )}
          </dl>
        )}
      </aside>
    </>
  )
}
