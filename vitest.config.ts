import { defineConfig } from 'vitest/config'

// Les worktrees d'agents (.claude/) contiennent des copies des tests : ne pas les exécuter.
export default defineConfig({
  test: { exclude: ['**/node_modules/**', '**/.claude/**', '**/.output/**', '**/.nuxt/**'] },
})
