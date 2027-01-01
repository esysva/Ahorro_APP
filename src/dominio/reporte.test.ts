import { describe, expect, it } from 'vitest'
import { mesPorEnviar, reporteMes } from './reporte'
import { REGLAS_2027, type Deposito, type Persona } from './tipos'

let n = 0
const persona = (clave: string, codigo: string, x: Partial<Persona> = {}): Persona => ({
  clave, nombre: clave, celular: '', cumple: '', activo: true, codigos: [codigo], canastas: 0, soloCanasta: false, usuario: '', plazo: '', ...x,
})
const dep = (clave: string, fecha: string, soles: number, x: Partial<Deposito> = {}): Deposito => ({
  id: `${++n}`, clave, fecha, monto: soles * 100, para: 'ahorro', referencia: '', operacion: '', medio: 'yape', estado: 'aprobado', motivo: '', huella: '', creado: n, ...x,
})
const gente = [
  persona('ana', '01', { cumple: '02-10' }), persona('beto', '02'), persona('ciro', '03'), persona('dora', '04', { plazo: '2027-02-28' }),
]
// Ana paga todo el mes al empezar; Beto paga enero el 31, con 30 días de mora; Ciro solo 10 días; Dora tiene plazo.
const pagos = [dep('ana', '2027-01-01', 155), dep('beto', '2027-01-31', 155 + 60), dep('ciro', '2027-01-01', 50)]

describe('reporte del mes', () => {
  const de = (hoy: string, ds = pagos) => reporteMes(REGLAS_2027, gente, ds, [], '2027-01', hoy)
  it('dice quién cumplió, quién pagó con mora, quién debe y quién tiene plazo', () => {
    const x = de('2027-02-01')
    expect(x.filas.map((f) => f.estado)).toEqual(['bien', 'mora', 'debe', 'plazo'])
    expect(x.filas[1]).toMatchObject({ puso: 21500, mora: 6000, diasConMora: 30, deuda: 0 })
    expect(x.filas[2].deuda).toBe(21 * 700)
    expect(x.filas[2].dias.filter((d) => d === 'debe')).toHaveLength(21)
    expect(x.filas[3].deuda).toBe(0)
  })
  it('suma el mes y el acumulado', () => {
    const t = de('2027-02-01').totales
    expect(t[0]).toEqual({ que: 'aportes', mes: 36000, total: 36000 })
    expect(t[1]).toEqual({ que: 'moras', mes: 6000, total: 6000 })
  })
  it('no cambia si después pagan lo atrasado', () => {
    expect(de('2027-02-20', [...pagos, dep('ciro', '2027-02-15', 300)])).toEqual(de('2027-02-01'))
  })
  it('el último día todavía se puede pagar', () => {
    const x = de('2027-01-31', [dep('ana', '2027-01-01', 150)])
    expect(x.filas[0]).toMatchObject({ estado: 'bien', deuda: 0 })
    expect(x.filas[0].dias[30]).toBe('falta')
  })
  it('avisa lo que falta revisar y quién cumple el mes siguiente', () => {
    const x = de('2027-02-01', [...pagos, dep('ciro', '2027-01-20', 20, { estado: 'revision' })])
    expect(x.sinRevisar).toBe(1)
    expect(x.proximos.map((c) => c.nombre)).toEqual(['ana'])
  })
  it('toca enviarlo el último día y la semana siguiente', () => {
    expect(['2027-01-01', '2027-01-30', '2027-01-31', '2027-02-01', '2027-02-07', '2027-02-08', '2027-02-28', '2027-12-03', '2027-12-31'].map((h) => mesPorEnviar(REGLAS_2027, h)))
      .toEqual([undefined, undefined, '2027-01', '2027-01', '2027-01', undefined, '2027-02', '2027-11', undefined])
  })
})
