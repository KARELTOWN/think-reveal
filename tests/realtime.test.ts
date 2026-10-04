import { describe, it, expect } from 'vitest'
import { publishToUser, subscribeToUser, type RealtimeEvent } from '../server/utils/realtime'

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))
const ev = (id: string): RealtimeEvent => ({ type: 'message', id, createdAt: new Date().toISOString() })

describe('realtime (Redis pub/sub)', () => {
  it('livre un événement à l’utilisateur concerné seulement', async () => {
    const a: string[] = []
    const b: string[] = []
    const stopA = await subscribeToUser('user-a', (e) => a.push(e.id))
    const stopB = await subscribeToUser('user-b', (e) => b.push(e.id))
    await publishToUser('user-a', ev('1'))
    await wait(150)
    expect(a).toEqual(['1'])
    expect(b).toEqual([])
    await stopA()
    await stopB()
  })
  it('plusieurs onglets reçoivent tous l’événement, puis plus rien après la fermeture', async () => {
    const t1: string[] = []
    const t2: string[] = []
    const stop1 = await subscribeToUser('user-c', (e) => t1.push(e.id))
    const stop2 = await subscribeToUser('user-c', (e) => t2.push(e.id))
    await publishToUser('user-c', ev('x'))
    await wait(150)
    await stop1()
    await publishToUser('user-c', ev('y'))
    await wait(150)
    expect(t1).toEqual(['x'])
    expect(t2).toEqual(['x', 'y'])
    await stop2()
  })
})
