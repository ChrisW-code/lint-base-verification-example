import { getSession } from '@/features/auth/session.server'

export async function UserBadge() {
  const session = await getSession()

  return <span>{session.user.name}</span>
}
