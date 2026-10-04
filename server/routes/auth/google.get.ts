import { findOrCreateUser } from '../../utils/otp'

export default defineOAuthGoogleEventHandler({
  config: { scope: ['email', 'profile'] },
  async onSuccess(event, { user: g }) {
    const user = await findOrCreateUser(String(g.email).toLowerCase(), String(g.sub))
    await setUserSession(event, { user: { id: user.id, email: user.email, username: user.username } })
    return sendRedirect(event, user.username ? '/messages' : '/pseudo')
  },
  onError: (event) => sendRedirect(event, '/?error=google'),
})
