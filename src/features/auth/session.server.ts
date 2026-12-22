import 'server-only'

export type Session = {
  user: { name: string; email: string }
}

export async function getSession(): Promise<Session> {
  return { user: { name: 'Demo User', email: 'demo@example.com' } }
}
