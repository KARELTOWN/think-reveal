/** Anti-rebond : `fn` n'est appelée qu'une fois, `wait` ms après le dernier appel. `cancel()` abandonne l'appel en attente. */
export function debounce<A extends unknown[]>(fn: (...args: A) => void, wait: number) {
  let timer: ReturnType<typeof setTimeout> | undefined
  let last: A | undefined
  const run = (...args: A) => {
    last = args
    if (timer !== undefined) clearTimeout(timer)
    timer = setTimeout(() => {
      timer = undefined
      const a = last!
      last = undefined
      fn(...a)
    }, wait)
  }
  run.cancel = () => {
    if (timer !== undefined) clearTimeout(timer)
    timer = undefined
    last = undefined
  }
  /** Exécute tout de suite l'appel en attente, s'il y en a un. */
  run.flush = () => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    const a = last!
    last = undefined
    fn(...a)
  }
  return run
}
