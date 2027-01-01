import { expect, it, vi } from 'vitest'
import type { Datos } from './puerto'
import { soloVer } from './soloVer'

it('ver la cuenta de otra persona deja leer y bloquea todo lo demás', async () => {
  const escribir = vi.fn(async () => {})
  const observarPersona = vi.fn(() => () => {})
  const salir = vi.fn(async () => {})
  const volver = vi.fn()
  const d = soloVer({ demo: false, observarPersona, subirYape: escribir, guardarFoto: escribir, metodoNuevo: escribir, salir } as unknown as Datos, 'Carmen', volver)

  d.observarPersona('carmen', () => {}, () => {})
  expect(observarPersona).toHaveBeenCalledOnce()
  await expect(d.guardarFoto('carmen', '')).rejects.toThrow('cuenta de Carmen')
  await expect((d as unknown as { metodoNuevo(): Promise<void> }).metodoNuevo()).rejects.toThrow()
  await expect(d.subirYape('carmen', {} as never)).rejects.toThrow()
  expect(escribir).not.toHaveBeenCalled()

  await d.salir()
  expect(volver).toHaveBeenCalledOnce()
  expect(salir).not.toHaveBeenCalled()
})
