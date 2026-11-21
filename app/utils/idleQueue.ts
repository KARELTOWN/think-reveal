/**
 * File de tâches exécutées au repos, une par créneau d'inactivité du navigateur : le premier affichage d'une page
 * n'attend pas des dessins secondaires (vignettes), qui arrivent ensuite sans geler l'interface.
 */
const queue: (() => void)[] = []
let scheduled = false

function next() {
  scheduled = false
  const task = queue.shift()
  try { task?.() } catch { /* une vignette ratée ne doit pas bloquer les suivantes */ }
  if (queue.length) schedule()
}
function schedule() {
  if (scheduled) return
  scheduled = true
  if (typeof requestIdleCallback === 'function') requestIdleCallback(next, { timeout: 1000 })
  else setTimeout(next, 16)
}

/** Planifie `task` au repos. Renvoie une fonction d'annulation (utile au démontage du composant). */
export function runWhenIdle(task: () => void): () => void {
  queue.push(task)
  schedule()
  return () => {
    const i = queue.indexOf(task)
    if (i >= 0) queue.splice(i, 1)
  }
}
