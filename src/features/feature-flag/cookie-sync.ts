/* eslint-disable arch/runtime-api-suffix -- demo 7: delete this line */
import { NEW_TABLE_COOKIE } from './flag-cookie'

export function readNewTableOverride(): boolean {
  if (typeof document === 'undefined') return false
  return document.cookie.split('; ').includes(`${NEW_TABLE_COOKIE}=1`)
}
