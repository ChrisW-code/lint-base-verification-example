'use client'

import { useState } from 'react'

const STATUS_OPTION_LIST = ['all', 'running', 'stopped']

export function StatusFilter() {
  const [status, setStatus] = useState('all')

  return (
    <p>
      <label>
        Status{' '}
        <select value={status} onChange={(event) => setStatus(event.target.value)}>
          {STATUS_OPTION_LIST.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>{' '}
      <span>Selected: {status}</span>
    </p>
  )
}
