'use client'

import { useEffect, useRef } from 'react'

import { startSnowfield } from './snowfield.client'

export function Snowfall({ pileKey, maxPileHeight }: { pileKey: string; maxPileHeight: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    return startSnowfield(canvas, { pileKey, maxPileHeight, variant: 'snowball' })
  }, [pileKey, maxPileHeight])

  return (
    <div aria-hidden className="snow-stage">
      <canvas ref={canvasRef} />
    </div>
  )
}
