import { describe, expect, it } from 'vitest'
import { aCentimos, buscarRepetido, diasTotales, estadoCuenta, indiceSemana } from './dinero'
import { lunesDe } from './fechas'
import { REGLAS_2027, type Deposito } from './tipos'

/** Calendario de semanas exactas: lunes 4 de enero al domingo 19 de diciembre. */
const CINCUENTA = { ...REGLAS_2027, inicio: '2027-01-04', fin: '2027-12-19' }
const pago = (fecha: string, soles: number, estado: Deposito['estado'] = 'aprobado') => ({
  fecha,
  monto: soles * 100,
  estado,
})
const cuenta = (pagos: ReturnType<typeof pago>[], hoy: string, corte: 'semanal' | 'diario' = 'semanal') =>
  estadoCuenta({ ...CINCUENTA, corte }, pagos, hoy)

describe('calendario 2027', () => {
  const real = (pagos: ReturnType<typeof pago>[], hoy: string) => estadoCuenta(REGLAS_2027, pagos, hoy)

  it('del 1 de enero al 30 de noviembre son 334 días, S/1,670', () => {
    expect(diasTotales(REGLAS_2027)).toBe(334)
    const c = real([pago('2027-01-01', 1670)], '2027-12-05')
    expect(c).toMatchObject({ aportado: 167000, saldoAFavor: 0, deuda: 0, pagadoHasta: '2027-11-30' })
    expect(c.semanas.every((s) => s.estado === 'pagada')).toBe(true)
  })
  it('la primera semana tiene 3 días, la última 2 y no falta ninguno', () => {
    const { semanas } = real([], '2027-01-01')
    expect(semanas).toHaveLength(49)
    expect(semanas[0]).toMatchObject({ inicio: '2027-01-01', fin: '2027-01-03', dias: 3, estado: 'en-curso' })
    expect(semanas[1]).toMatchObject({ inicio: '2027-01-04', fin: '2027-01-10', dias: 7 })
    expect(semanas[48]).toMatchObject({ inicio: '2027-11-29', fin: '2027-11-30', dias: 2 })
    expect(semanas.reduce((t, s) => t + s.dias, 0)).toBe(334)
  })
  it('el ejemplo del encargado: S/5 hasta medianoche, S/7 desde el día siguiente', () => {
    expect(real([], '2027-01-01').deuda).toBe(0)
    expect(real([], '2027-01-02').deuda).toBe(700)
    expect(real([pago('2027-01-01', 5)], '2027-01-01')).toMatchObject({ mora: 0, aportado: 500 })
    expect(real([pago('2027-01-02', 7)], '2027-01-02')).toMatchObject({ mora: 200, aportado: 500, deuda: 0 })
  })
  it('ubica la semana y reconoce lo que está fuera del ahorro', () => {
    expect(indiceSemana(REGLAS_2027, '2027-01-03')).toBe(0)
    expect(indiceSemana(REGLAS_2027, '2027-01-04')).toBe(1)
    expect(indiceSemana(REGLAS_2027, '2026-12-31')).toBe(-1)
    expect(indiceSemana(REGLAS_2027, '2027-12-01')).toBe(-1)
    expect(lunesDe('2027-01-10')).toBe('2027-01-04')
  })
})

describe('corte semanal', () => {
  it('S/35 hasta el domingo paga la semana sin mora', () => {
    const c = cuenta([pago('2027-01-10', 35)], '2027-01-11')
    expect(c).toMatchObject({ aportado: 3500, mora: 0, deuda: 0, faltaSemana: 3500 })
    expect(c.semanas[0].estado).toBe('pagada')
  })
  it('la semana atrasada cuesta S/49', () => {
    expect(cuenta([], '2027-01-10').deuda).toBe(0)
    expect(cuenta([], '2027-01-11').deuda).toBe(4900)
    const c = cuenta([pago('2027-01-12', 49)], '2027-01-12')
    expect(c).toMatchObject({ aportado: 3500, mora: 1400, deuda: 0, saldoAFavor: 0 })
  })
  it('S/35 tarde cubre 5 días y deja 2 con deuda', () => {
    const c = cuenta([pago('2027-01-12', 35)], '2027-01-12')
    expect(c).toMatchObject({ aportado: 2500, mora: 1000, deuda: 1400 })
    expect(c.semanas[0]).toMatchObject({ estado: 'debe', diasPagados: 5 })
  })
  it('el adelanto cubre semanas futuras', () => {
    const c = cuenta([pago('2027-01-04', 105)], '2027-01-20')
    expect(c).toMatchObject({ aportado: 10500, mora: 0, deuda: 0, faltaSemana: 0 })
  })
  it('el saldo a favor descuenta la deuda y no se pierde', () => {
    const c = cuenta([pago('2027-01-05', 3)], '2027-01-11')
    expect(c).toMatchObject({ saldoAFavor: 300, deuda: 4600, faltaSemana: 3500 })
  })
  it('no cambia según el orden en que llegan los depósitos', () => {
    const p = [pago('2027-01-05', 35), pago('2027-01-19', 49), pago('2027-01-20', 35)]
    expect(cuenta([...p].reverse(), '2027-01-20')).toEqual(cuenta(p, '2027-01-20'))
  })
  it('lo depositado siempre cuadra', () => {
    const c = cuenta([pago('2027-01-08', 12), pago('2027-01-25', 80), pago('2027-02-02', 33)], '2027-02-10')
    expect(c.aportado + c.mora + c.saldoAFavor).toBe(c.depositado)
  })
})

describe('corte diario', () => {
  it('cobra mora desde el día siguiente', () => {
    expect(cuenta([], '2027-01-06', 'diario').deuda).toBe(1400)
    expect(cuenta([pago('2027-01-10', 47)], '2027-01-10', 'diario')).toMatchObject({ mora: 1200, deuda: 0 })
  })
})

describe('casos límite', () => {
  it('solo suma lo aprobado', () => {
    const c = cuenta([pago('2027-01-05', 35, 'revision'), pago('2027-01-05', 35, 'anulado')], '2027-01-05')
    expect(c.depositado).toBe(0)
  })
  it('antes de empezar no debe nada', () => {
    expect(cuenta([], '2026-12-26')).toMatchObject({ deuda: 0, faltaSemana: 0 })
  })
  it('al terminar el año no pide más semanas', () => {
    const c = cuenta([pago('2027-01-04', 1750)], '2028-02-01')
    expect(c).toMatchObject({ aportado: 175000, deuda: 0, faltaSemana: 0 })
  })
})

describe('entradas', () => {
  it('lee montos y rechaza los inválidos', () => {
    expect(aCentimos('35')).toBe(3500)
    expect(aCentimos('35,5')).toBe(3550)
    for (const malo of ['', '0', '-5', 'abc', '1.234', '1e3']) expect(aCentimos(malo)).toBeNull()
  })
  it('detecta la misma captura u operación, salvo que se haya rechazado', () => {
    const base: Deposito = {
      id: 'a', clave: 'x', fecha: '2027-01-05', monto: 3500, para: 'ahorro', referencia: '', operacion: '123', medio: 'yape',
      estado: 'revision', motivo: '', huella: 'h', creado: 1,
    }
    const otro = { ...base, id: 'b', estado: 'aprobado' as const }
    expect(buscarRepetido(base, [base, { ...otro, huella: 'z' }])?.id).toBe('b')
    expect(buscarRepetido(base, [base, { ...otro, operacion: '9' }])?.id).toBe('b')
    expect(buscarRepetido(base, [base, { ...otro, estado: 'rechazado' }])).toBeUndefined()
  })
})
