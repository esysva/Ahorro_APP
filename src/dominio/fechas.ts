import type { Fecha } from './tipos'

const DIA = 86_400_000
const aMs = (f: Fecha) => Date.parse(f + 'T00:00:00Z')

let desfase = 0
/** Solo para la demostración: mueve el reloj de la app a otra fecha. */
export const simularHoy = (f: Fecha) => { desfase = 0; desfase = diasEntre(hoyLima(), f) * DIA }
export const ahora = () => Date.now() + desfase

export const hoyLima = (d = new Date(ahora())): Fecha =>
  d.toLocaleDateString('en-CA', { timeZone: 'America/Lima' })

export const sumarDias = (f: Fecha, n: number): Fecha =>
  new Date(aMs(f) + n * DIA).toISOString().slice(0, 10)

export const diasEntre = (a: Fecha, b: Fecha) => Math.round((aMs(b) - aMs(a)) / DIA)

/** 0 lunes … 6 domingo */
export const diaSemana = (f: Fecha) => (new Date(aMs(f)).getUTCDay() + 6) % 7

export const lunesDe = (f: Fecha): Fecha => sumarDias(f, -diaSemana(f))

/** «1, 2 y 3 de enero», o «del 1 al 30 de enero» si son muchos. Los días son seguidos. */
export function nombrarDias(dias: Fecha[]): string {
  if (dias.length === 0) return ''
  const mes = (f: Fecha) => new Date(aMs(f)).toLocaleDateString('es-PE', { month: 'long', timeZone: 'UTC' }).toLowerCase()
  const n = (f: Fecha) => Number(f.slice(8))
  const [a, z] = [dias[0], dias[dias.length - 1]]
  if (dias.length === 1) return `${n(a)} de ${mes(a)}`
  if (a.slice(0, 7) !== z.slice(0, 7)) return `del ${n(a)} de ${mes(a)} al ${n(z)} de ${mes(z)}`
  return dias.length <= 5 ? `${dias.slice(0, -1).map(n).join(', ')} y ${n(z)} de ${mes(a)}` : `del ${n(a)} al ${n(z)} de ${mes(a)}`
}

export const fechaCorta = (f: Fecha) =>
  new Date(aMs(f)).toLocaleDateString('es-PE', { day: 'numeric', month: 'short', timeZone: 'UTC' })
