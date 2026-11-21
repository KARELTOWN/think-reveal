import { checkEnv } from '../utils/env'

// Démarrage du serveur : refuse de démarrer avec une configuration manquante ou invalide.
export default defineNitroPlugin(() => {
  checkEnv('app')
})
