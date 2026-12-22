'use client'

import { useEffect, useRef, useState } from 'react'

import { type SnowfieldController, startSnowfield } from './snowfield.client'

export function Snowfall({ maxPileHeight }: { maxPileHeight: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fieldRef = useRef<SnowfieldController>(undefined)
  const [fallSpeed, setFallSpeed] = useState(1)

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

  const changeFallSpeed = (nextFallSpeed: number) => {
    setFallSpeed(nextFallSpeed)
    fieldRef.current?.setFallSpeed(nextFallSpeed)
  }

  return (
    <>
      <div aria-hidden className="snow-stage">
        <canvas ref={canvasRef} />
      </div>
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
        <button type="button" onClick={() => fieldRef.current?.reset()}>
          Reset
        </button>
      </div>
    </>
  )
}
