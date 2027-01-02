import { describe, expect, it } from 'vitest'
import { MOTIVO_REPETIDO, aCentimos, buscarRepetido, costoDias, diasDe, diasTotales, estadoCuenta, indiceSemana, porCorregir, sobra } from './dinero'
import { lunesDe, nombrarDias } from './fechas'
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
    expect(buscarRepetido(base, [base, { ...otro, huella: 'z' }])).toMatchObject({ otro: { id: 'b' }, seguro: true })
    expect(buscarRepetido(base, [base, { ...otro, operacion: '9' }])).toMatchObject({ otro: { id: 'b' }, seguro: true })
    expect(buscarRepetido(base, [base, { ...otro, estado: 'rechazado' }])).toBeUndefined()
  })
  it('detecta otra captura del mismo comprobante', () => {
    // El primero se envió sin número; el segundo es otra captura, con número
    const a: Deposito = { id: 'a', clave: 'x', fecha: '2027-01-01', monto: 500, para: 'ahorro', referencia: '', operacion: '', medio: 'yape', estado: 'aprobado', motivo: '', huella: 'h1', creado: 1 }
    const b: Deposito = { ...a, id: 'b', operacion: '5222428', huella: 'h2', estado: 'revision', creado: 2 }
    expect(buscarRepetido(b, [a, b])).toMatchObject({ otro: { id: 'a' }, seguro: false })
    expect(buscarRepetido(b, [{ ...a, operacion: '0522 2428', monto: 900 }, b])).toMatchObject({ seguro: true })
    // Números distintos, otro monto, otro día u otra persona: son pagos distintos
    for (const x of [{ operacion: '777' }, { monto: 1000 }, { fecha: '2027-01-02' }, { clave: 'y' }]) expect(buscarRepetido(b, [{ ...a, ...x }, b])).toBeUndefined()
  })
})

describe('pagar eligiendo cuántos días', () => {
  const r = REGLAS_2027
  it('calcula el monto y los días libres que siguen', () => {
    const c = estadoCuenta(r, [pago('2027-01-01', 150)], '2027-01-01')
    expect([3, 4, 6].map((n) => costoDias(r, c, n, '2027-01-01').monto)).toEqual([1500, 2000, 3000])
    expect(costoDias(r, c, 29, '2027-01-01').dias.map((d) => d.dia).filter((_, i, x) => i === 0 || i === x.length - 1)).toEqual(['2027-01-31', '2027-02-28'])
  })
  it('primero van los atrasados con su mora, según el día en que pagó', () => {
    const c = estadoCuenta(r, [pago('2027-01-01', 5)], '2027-01-04')
    const x = costoDias(r, c, 4, '2027-01-04')
    expect([x.monto, x.dias.map((d) => d.mora)]).toEqual([2400, [200, 200, 0, 0]])
    expect(costoDias(r, c, 4, '2027-01-02').monto).toBe(2000)
  })
  it('descuenta el saldo a favor, no pasa del final, y al pagarlo cubre justo esos días', () => {
    const antes = [pago('2027-01-01', 7)]
    const x = costoDias(r, estadoCuenta(r, antes, '2027-01-05'), 6, '2027-01-05')
    expect(x.monto).toBe(6 * 500 + 3 * 200 - 200)
    expect(estadoCuenta(r, [...antes, pago('2027-01-05', x.monto / 100)], '2027-01-05')).toMatchObject({ pagadoHasta: '2027-01-07', saldoAFavor: 0 })
    expect(costoDias(r, estadoCuenta(r, [], '2027-01-01'), 999, '2027-01-01').dias).toHaveLength(334)
  })
  it('cobra los dos códigos desde que empieza el segundo', () => {
    const dos = { ...r, cuotaDia: 1000, moraDia: 400, antes: { desde: '2027-04-01', cuotaDia: 500, moraDia: 200 } }
    expect(costoDias(dos, estadoCuenta(dos, [pago('2027-01-01', 445)], '2027-01-01'), 2, '2027-01-01').monto).toBe(1500)
  })
})

describe('qué días cubre un depósito', () => {
  const dep = (id: string, fecha: string, soles: number, estado: Deposito['estado'], creado: number): Deposito => ({ id, clave: 'x', fecha, monto: soles * 100, para: 'ahorro', referencia: '', operacion: '', medio: 'yape', estado, motivo: '', huella: '', creado })
  const ver = (ds: Deposito[], d: Deposito, hoy = d.fecha) => diasDe(REGLAS_2027, ds, d, hoy).map((x) => x.dia)
  it('S/15 el 1 de enero son el 1, 2 y 3', () => {
    const d = dep('a', '2027-01-01', 15, 'revision', 1)
    expect(nombrarDias(ver([d], d))).toBe('1, 2 y 3 de enero')
  })
  it('dos en revisión no cubren los mismos días, y el aprobado conserva los suyos', () => {
    const a = dep('a', '2027-01-01', 150, 'revision', 1)
    const b = dep('b', '2027-01-01', 140, 'revision', 2)
    expect(nombrarDias(ver([b, a], a))).toBe('del 1 al 30 de enero')
    expect(nombrarDias(ver([b, a], b))).toBe('del 31 de enero al 27 de febrero')
    const ya = { ...a, estado: 'aprobado' as const }
    expect(nombrarDias(ver([b, ya], ya))).toBe('del 1 al 30 de enero')
  })
  it('marca la mora y no inventa días para lo rechazado', () => {
    const d = dep('a', '2027-01-03', 12, 'revision', 1)
    expect(diasDe(REGLAS_2027, [d], d, '2027-01-03')).toEqual([{ dia: '2027-01-01', mora: 200 }])
    expect(ver([], { ...d, estado: 'rechazado' })).toEqual([])
  })
})

describe('corregir un pago rechazado', () => {
  const d: Deposito = { id: 'a', clave: 'x', fecha: '2027-01-02', monto: 1000, para: 'ahorro', referencia: '', operacion: '1111', medio: 'yape', estado: 'rechazado', motivo: 'No se lee', huella: 'h', creado: 5 }
  it('se puede corregir hasta que se envía de nuevo', () => {
    expect(porCorregir(d, [d])).toBe(true)
    expect(porCorregir(d, [d, { ...d, id: 'b', monto: 1500, estado: 'revision', creado: 9 }])).toBe(false)
    // Si también se rechaza la corrección, se corrige esa y no la primera
    const otra = { ...d, id: 'b', creado: 9 }
    expect([d, otra].map((x) => porCorregir(x, [d, otra]))).toEqual([false, true])
  })
  it('un repetido no pide corrección: su pago ya está con el otro', () => {
    const bueno: Deposito = { ...d, id: 'b', estado: 'aprobado', motivo: '', creado: 1 }
    expect(porCorregir(d, [d, bueno])).toBe(false)
    expect(porCorregir({ ...d, motivo: MOTIVO_REPETIDO }, [])).toBe(false)
    // Aunque se haya rechazado con otro motivo, el que sobra no se muestra; el que se corrigió después, sí
    expect([sobra(d, [d, bueno]), sobra(bueno, [d, bueno]), sobra(d, [d, { ...bueno, creado: 9 }]), sobra(d, [d])]).toEqual([true, false, false, false])
  })
  it('un anulado no se muestra si se reemplazó con otro comprobante; si no, sí', () => {
    const anulado: Deposito = { ...d, estado: 'anulado', motivo: 'La imagen llegó en negro' }
    const nuevo: Deposito = { ...d, id: 'b', estado: 'aprobado', motivo: '', creado: 9 }
    expect([sobra(anulado, [anulado, nuevo]), sobra(nuevo, [anulado, nuevo]), sobra(anulado, [anulado]), sobra(anulado, [anulado, { ...nuevo, monto: 500 }])]).toEqual([true, false, false, false])
  })
  it('corregido días después con su fecha original, no lleva mora', () => {
    const nuevo: Deposito = { ...d, id: 'b', estado: 'aprobado', motivo: '', creado: 9 }
    expect(buscarRepetido(nuevo, [d])).toBeUndefined()
    expect(estadoCuenta(REGLAS_2027, [d, { ...nuevo, fecha: '2027-01-01' }], '2027-01-02')).toMatchObject({ mora: 0, deuda: 0, pagadoHasta: '2027-01-02' })
  })
})
