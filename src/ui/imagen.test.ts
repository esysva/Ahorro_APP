import { expect, it } from 'vitest'
import { esLisa } from './imagen'

/** Mil puntos del color de fondo, con algunos de otro color. */
const imagen = (fondo: number, otros = 0, color = 255 - fondo) =>
  new Uint8ClampedArray(Array.from({ length: 1000 }, (_, i) => i < otros ? [color, color, color, 255] : [fondo, fondo, fondo, 255]).flat())

it('reconoce la captura negra o blanca, también si solo se ve la hora', () => {
  expect(esLisa(imagen(0))).toBe(true)
  expect(esLisa(imagen(255))).toBe(true)
  expect(esLisa(imagen(0, 1))).toBe(true)
  expect(esLisa(new Uint8ClampedArray(4000))).toBe(true)
})
it('acepta un comprobante con texto, también en modo oscuro', () => {
  expect(esLisa(imagen(0, 20))).toBe(false)
  expect(esLisa(imagen(255, 20))).toBe(false)
  expect(esLisa(imagen(18, 20, 90))).toBe(false)
})
