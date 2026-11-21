declare module '#auth-utils' {
  interface User {
    id: string
    email: string
    username: string | null
    sessionVersion?: number
    /** Identifiant aléatoire de la session (appareil) ; absent des cookies émis avant la déconnexion par appareil. */
    sid?: string
  }
}
export {}
