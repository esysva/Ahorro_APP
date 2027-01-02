import { expect, it, vi } from 'vitest'
import type { Persona } from '../dominio/tipos'
import type { Datos } from './puerto'
import { soloVer } from './soloVer'

it('ver la cuenta de otra persona deja leer y solo permite subir sus comprobantes', async () => {
  const escribir = vi.fn(async () => {})
  const observarPersona = vi.fn(() => () => {})
  const salir = vi.fn(async () => {})
  const volver = vi.fn()
  const subirPor = vi.fn(async () => {})
  const s = { uid: 'jefe', nombre: 'Jefe', rol: 'super' as const }
  const p = { clave: 'carmen', nombre: 'Carmen Demo' } as Persona
  const d = soloVer({ demo: false, observarPersona, subirYape: escribir, guardarFoto: escribir, pedirPrestamo: escribir, metodoNuevo: escribir, subirPor, salir } as unknown as Datos, s, p, volver)

  d.observarPersona('carmen', () => {}, () => {})
  expect(observarPersona).toHaveBeenCalledOnce()
  await expect(d.guardarFoto('carmen', '')).rejects.toThrow('cuenta de Carmen')
  await expect((d as unknown as { metodoNuevo(): Promise<void> }).metodoNuevo()).rejects.toThrow()
  await expect(d.pedirPrestamo('carmen', {} as never)).rejects.toThrow()
  await d.subirYape('otra', { monto: 3500 } as never)
  expect(subirPor).toHaveBeenCalledExactlyOnceWith(s, p, { monto: 3500 })
  expect(escribir).not.toHaveBeenCalled()

  await d.salir()
  expect(volver).toHaveBeenCalledOnce()
  expect(salir).not.toHaveBeenCalled()
})
