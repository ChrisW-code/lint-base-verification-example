'use client'

import { useState } from 'react'

export function Widget() {
  const [count] = useState(0)
  return <span>{count}</span>
}
