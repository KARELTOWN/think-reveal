import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { debounce } from '../app/utils/debounce'

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => { vi.useRealTimers() })

describe('debounce', () => {
  it("n'appelle qu'une fois, après le dernier appel, avec ses arguments", () => {
    const fn = vi.fn()
    const d = debounce(fn, 250)
    d('a'); vi.advanceTimersByTime(100)
    d('b'); vi.advanceTimersByTime(100)
    d('c')
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(249)
    expect(fn).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith('c')
  })
  it('peut être relancé après une exécution', () => {
    const fn = vi.fn()
    const d = debounce(fn, 50)
    d(1); vi.advanceTimersByTime(50)
    d(2); vi.advanceTimersByTime(50)
    expect(fn.mock.calls).toEqual([[1], [2]])
  })
  it('cancel() abandonne l\'appel en attente', () => {
    const fn = vi.fn()
    const d = debounce(fn, 50)
    d(); d.cancel(); vi.advanceTimersByTime(500)
    expect(fn).not.toHaveBeenCalled()
  })
  it('flush() exécute tout de suite l\'appel en attente, une seule fois', () => {
    const fn = vi.fn()
    const d = debounce(fn, 50)
    d('x'); d.flush(); d.flush(); vi.advanceTimersByTime(500)
    expect(fn).toHaveBeenCalledTimes(1)
    expect(fn).toHaveBeenCalledWith('x')
  })
})
