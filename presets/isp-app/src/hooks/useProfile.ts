import { authApi } from '../services/authApi'
import { hasPermissions } from '../utils/access'
import { useAppSelector } from './redux'

export function useProfile() {
  const session = useAppSelector((state) => state.session.current)
  const query = authApi.useProfileQuery(undefined, { skip: !session })
  return {
    ...query,
    session,
    can: (required: string | readonly string[], mode: 'any' | 'all' = 'any') =>
      hasPermissions(query.data?.permissions || [], required, mode)
  }
}
