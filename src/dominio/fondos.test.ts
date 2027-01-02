import { describe, expect, it } from 'vitest'
import { estadoCuenta } from './dinero'
import { anticipo, balance, canastaDe, cciValido, cierre, cuotasDe, cuotasNivelar, cumplesDe, cumplesPorPoner, deTemporada, deudaDe, errorCanasta, errorCumples, finDeMes, ganancia, gananciaCodigo, grupoDe, maxCuotas, mesesCompletos, mesesDe, nombreCodigo, ordenarCodigos, pagadoCumple, pagosDeDeuda, prestaDesde, prestamosDe, proyectado, reglasDe, repartoCumples, rondasDe, retiroDe, sortearCumples, tasaDe, tieneCanasta, topePrestamo, unMesDespues } from './fondos'
import { REGLAS_2027, type Deposito, type Persona, type Salida } from './tipos'

let n = 0
const persona = (clave: string, x: Partial<Persona> = {}): Persona => ({
  clave, nombre: clave, celular: '', cumple: '', activo: true, codigos: ['01'], canastas: 0, soloCanasta: false, usuario: '', plazo: '', ...x,
})
const dep = (clave: string, fecha: string, soles: number, para: Deposito['para'] = 'ahorro', referencia = ''): Deposito => ({
  id: `${++n}`, clave, fecha, monto: Math.round(soles * 100), para, referencia, operacion: '', medio: 'yape', estado: 'aprobado', motivo: '', huella: '', creado: n,
})
const sal = (clave: string, tipo: Salida['tipo'], fecha: string, soles: number, interes = 0): Salida => ({
  id: `${++n}`, clave, tipo, fecha, monto: soles * 100, interes: Math.round(interes * 100), vence: unMesDespues(fecha), estado: 'vigente', motivo: '', creado: n,
})

describe('con los números del Excel de 2025', () => {
  const t = { moras: 107600, intereses: 115050, aportes: 986500, bajas: 132500 }
  it('la comisión sale solo de los aportes, y moras e intereses quedan completos', () => {
    const c = cierre(t, 10, 7)
    expect([c.moras.comision, c.intereses.comision, c.aportes.comision]).toEqual([0, 0, 85400])
    expect(c.aportes.monto).toBe(854000)
    // (1,076.00 + 1,150.50 + 7,686.00) entre 7. Cobrando el 10% de todo eran S/1,384.26
    expect(c.porCodigo).toBe(141607)
    expect(c.porCodigo * 7 + c.sobrante + c.comision).toBe(1076650)
  })
  it('separa lo de cada año y cuenta los meses completos', () => {
    const xs = [{ creado: 5 }, { creado: 10 }, { creado: 20 }]
    expect(deTemporada(xs, 0, 10)).toEqual([{ creado: 5 }])
    expect(deTemporada(xs, 10)).toEqual([{ creado: 10 }, { creado: 20 }])
    expect(mesesCompletos(REGLAS_2027, undefined)).toEqual([])
    expect(mesesCompletos(REGLAS_2027, '2027-02-27')).toEqual(['2027-01'])
    expect(mesesCompletos(REGLAS_2027, '2027-11-30')).toHaveLength(11)
  })
  it('dos códigos pagan S/10 al día y S/14 con mora', () => {
    const r = reglasDe(REGLAS_2027, persona('a', { codigos: ['08', '09'] }))
    expect(r.cuotaDia + r.moraDia).toBe(1400)
    expect(estadoCuenta(r, [dep('a', '2027-01-01', 10), dep('a', '2027-01-03', 24)], '2027-01-03')).toMatchObject({ aportado: 3000, mora: 400, deuda: 0 })
  })
})

describe('ganancia del coordinador', () => {
  const calcular = (ps: Persona[], ds: Deposito[], ss: Salida[], hoy: string) => {
    const filas = ps.map((p) => {
      const suyos = ds.filter((d) => d.clave === p.clave)
      return { p, c: estadoCuenta(reglasDe(REGLAS_2027, p), suyos, hoy), prestamos: prestamosDe(ss.filter((s) => s.clave === p.clave), suyos, hoy) }
    })
    const b = balance(REGLAS_2027, ps, ds, ss, hoy)
    return { g: ganancia(REGLAS_2027, b, hoy, filas), z: cierre(b, REGLAS_2027.comisionPct, 1) }
  }
  it('es el 10% solo de los aportes, igual que en el cierre', () => {
    const { g, z } = calcular([persona('a')], [dep('a', '2027-01-01', 5), dep('a', '2027-01-03', 12), dep('a', '2027-01-03', 345, 'prestamo'), dep('a', '2027-01-03', 15, 'canasta')], [sal('a', 'prestamo', '2027-01-01', 300, 45)], '2027-01-03')
    // Aportes S/15, mora S/2 e intereses S/45; solo los aportes pagan comisión.
    expect(g).toMatchObject({ comision: 150, porDia: 50, enMes: 150, porCobrar: 0 })
    expect(g.comision).toBe(z.comision)
  })
  it('proyecta el año completo con lo atrasado, sin moras ni intereses', () => {
    const { g } = calcular([persona('a', { codigos: ['01', '02'] })], [], [sal('a', 'prestamo', '2027-01-02', 100, 15)], '2027-01-03')
    // Dos días atrasados de dos códigos (S/20 sin la mora); en el año, 334 días de S/10.
    expect(g).toMatchObject({ comision: 0, porDia: 100, porCobrar: 200, alFinal: 33400 })
  })
  it('lo que deja quien se retira va completo al grupo', () => {
    const { g } = calcular([persona('a', { activo: false })], [dep('a', '2027-01-01', 100)], [sal('a', 'retiro', '2027-01-20', 90)], '2027-01-20')
    expect(g).toMatchObject({ comision: 0, alFinal: 0, porDia: 0, retiros: { monto: 1000, neto: 1000 }, aportes: { monto: 0 } })
  })
})

describe('préstamos', () => {
  it('vence en un mes, también a fin de mes', () => {
    expect(unMesDespues('2027-01-31')).toBe('2027-02-28')
    expect(unMesDespues('2027-12-15')).toBe('2028-01-15')
    expect(finDeMes('2027-02')).toBe('2027-02-28')
  })
  const ver = (pagos: Deposito[], hoy: string, x: Partial<Persona> = {}, ss: Salida[] = [], cumples: Parameters<typeof deudaDe>[4] = []) => {
    const p = persona('a', x)
    const r = reglasDe({ ...REGLAS_2027, prestaMes: 2 }, p)
    const c = estadoCuenta(r, pagos, hoy)
    const pr = prestamosDe(ss, pagos, hoy)
    const deuda = deudaDe(r, p, c, pr, cumples, pagos, hoy)
    return { ...topePrestamo(c, r, pr, deuda, hoy), deuda }
  }
  it('se presta hasta el 80% de lo aportado, menos lo que deba', () => {
    const pagos = [dep('a', '2027-01-01', 450)]
    const debe = (soles: number) => [sal('a', 'prestamo', '2027-03-20', soles)]
    expect(ver(pagos, '2027-03-31')).toMatchObject({ tope: 36000, especial: false })
    expect(ver(pagos, '2027-03-31', {}, debe(100))).toMatchObject({ tope: 26000, especial: false })
    expect(ver(pagos, '2027-03-31', {}, debe(400))).toMatchObject({ tope: 0, no: 'monto' })
  })
  it('en 2027 se presta desde el 1 de abril', () => {
    expect(prestaDesde(REGLAS_2027)).toBe('2027-04-01')
    expect(prestaDesde({ ...REGLAS_2027, inicio: '2027-11-15' })).toBe('2028-02-01')
  })
  it('el extraordinario se abre el 1 de febrero, con 20% y el mismo tope', () => {
    const r = reglasDe(REGLAS_2027, persona('a'))
    const pagos = [dep('a', '2027-01-01', 300)]
    const tope = (hoy: string, extra: boolean) => {
      const c = estadoCuenta(r, pagos, hoy)
      const pr = prestamosDe([], pagos, hoy)
      return topePrestamo(c, r, pr, deudaDe(r, persona('a'), c, pr, [], pagos, hoy), hoy, extra)
    }
    expect(tope('2027-01-31', true).no).toBe('pronto')
    expect(tope('2027-02-01', true)).toEqual({ tope: 24000, especial: false })
    expect(tope('2027-02-01', false).no).toBe('pronto')
    expect([tasaDe(r, true), tasaDe(r)]).toEqual([20, 15])
    // Pasada la tolerancia se suma otro 20% de lo que deba
    expect(prestamosDe([sal('a', 'prestamo', '2027-02-01', 100, 20)], [], '2027-03-09').debe).toBe(14400)
  })
  it('se presta desde el mes acordado, a quien no debe nada aunque antes haya pagado mora', () => {
    const enero = dep('a', '2027-01-01', 155)
    expect(ver([enero], '2027-01-31').no).toBe('pronto')
    expect(ver([enero], '2027-02-01')).toMatchObject({ tope: 12400, especial: false })
    // Pagó enero el 31: 30 días con mora. Ya no debe nada.
    const tarde = ver([dep('a', '2027-01-31', 215)], '2027-02-01')
    expect(tarde).toMatchObject({ tope: 12400, especial: false })
    expect(tarde.no).toBeUndefined()
  })
  it('quien debe solo puede pedir el especial, que alcance para toda su deuda', () => {
    const fiesta = [{ codigo: '02', nombre: 'Beto', fecha: '2027-02-05' }, { codigo: '03', nombre: 'Ciro', fecha: '2027-02-20' }, { codigo: '01', nombre: 'Ella', fecha: '2027-02-01' }]
    // Debe del 1 al 9 de febrero con mora (S/63) y un cumpleaños que ya pasó; el suyo y el que viene no cuentan
    const x = ver([dep('a', '2027-01-01', 155)], '2027-02-10', {}, [], fiesta)
    expect(x).toMatchObject({ tope: 12400, especial: true, deuda: { dias: 9, aportes: 6300, prestamo: 0, total: 9300 } })
    expect(x.no).toBeUndefined()
    expect(ver([dep('a', '2027-01-01', 155)], '2027-02-25')).toMatchObject({ especial: true, no: 'deuda' })
    // Con permiso debe los días, pero sin mora
    expect(ver([dep('a', '2027-01-10', 155)], '2027-02-10', { plazo: '2027-02-28' }).deuda).toMatchObject({ dias: 9, aportes: 4500 })
  })
  it('con más de un mes de atraso, o dos meses de préstamo, ya no se le presta', () => {
    const pagos = [dep('a', '2027-01-01', 300)] // hasta el 1 de marzo
    expect(ver(pagos, '2027-04-02').no).not.toBe('retiro')
    expect(ver(pagos, '2027-04-03').no).toBe('retiro')
    const ss = [sal('a', 'prestamo', '2027-02-10', 100, 15)]
    expect(ver([dep('a', '2027-01-01', 1000)], '2027-04-10', {}, ss)).toMatchObject({ especial: true, deuda: { prestamo: 13225 } })
    expect(ver([dep('a', '2027-01-01', 1000)], '2027-04-11', {}, ss).no).toBe('retiro')
  })
  it('el especial deja todo pagado y la caja solo entrega lo que sobra', () => {
    const hoy = '2027-03-20'
    const p = persona('a')
    const pagos = [dep('a', '2027-01-01', 375)] // 75 días, hasta el 16 de marzo
    const viejo = sal('a', 'prestamo', '2027-02-10', 100, 15)
    const fiesta = [{ codigo: '02', nombre: 'Beto', fecha: '2027-03-01' }]
    const antes = ver(pagos, hoy, {}, [viejo], fiesta)
    expect(antes).toMatchObject({ tope: 30000, especial: true, deuda: { dias: 3, aportes: 2100, prestamo: 13225, total: 18325 } })
    const nuevo = sal('a', 'prestamo', hoy, 250, 37.5)
    const todos = [...pagos, ...pagosDeDeuda(antes.deuda).map((x) => dep('a', hoy, x.monto / 100, x.para, x.referencia))]
    const despues = ver(todos, hoy, {}, [viejo, nuevo], fiesta)
    expect(despues.deuda.total).toBe(0)
    expect(prestamosDe([viejo, nuevo], todos, hoy).lista.map((x) => x.debe)).toEqual([0, 28750])
    const caja = (ds: Deposito[], ss: Salida[]) => balance(REGLAS_2027, [p], ds, ss, hoy).caja
    expect(caja(pagos, [viejo]) - caja(todos, [viejo, nuevo])).toBe(25000 - 18325)
  })
  it('S/300 al 15% se pagan con S/345; primero capital, luego interés', () => {
    const s = [sal('a', 'prestamo', '2027-02-10', 300, 45)]
    expect(prestamosDe(s, [], '2027-03-10').lista[0]).toMatchObject({ debe: 34500, estado: 'activo' })
    expect(prestamosDe(s, [], '2027-03-11').lista[0].estado).toBe('vencido')
    expect(prestamosDe(s, [dep('a', '2027-03-01', 310, 'prestamo')], '2027-03-11')).toMatchObject({ debe: 3500, interesGanado: 1000 })
    expect(prestamosDe(s, [dep('a', '2027-03-01', 345, 'prestamo')], '2027-03-11')).toMatchObject({ debe: 0, interesGanado: 4500, sobra: 0 })
  })
  it('a los dos meses de prestado se acaba el plazo', () => {
    const s = [sal('a', 'prestamo', '2026-12-31', 300, 45)]
    expect(prestamosDe(s, [], '2027-02-28').lista[0]).toMatchObject({ estado: 'vencido', actual: { limite: '2027-02-28' }, pasoLimite: false, debe: 39675 })
    expect(prestamosDe(s, [], '2027-03-01').lista[0]).toMatchObject({ pasoLimite: true, debe: 39675 })
    expect(prestamosDe(s, [dep('a', '2027-02-01', 345, 'prestamo')], '2027-03-01').lista[0].pasoLimite).toBe(false)
  })
  it('tras una semana de tolerancia suma, una sola vez, otro 15% de lo que falta', () => {
    // Vence el 10 de marzo; se puede pagar sin recargo hasta el 17.
    const s = [sal('a', 'prestamo', '2027-02-10', 300, 45)]
    const ds = [dep('a', '2027-03-12', 200, 'prestamo')]
    expect(prestamosDe(s, ds, '2027-03-17').lista[0]).toMatchObject({ recargo: 0, debe: 14500, actual: { tolerancia: '2027-03-17' } })
    expect(prestamosDe(s, ds, '2027-03-18').lista[0]).toMatchObject({ recargo: 2175, debe: 16675 })
    expect(prestamosDe(s, ds, '2027-08-01').lista[0].recargo).toBe(2175)
    // Pagar tarde no quita el recargo; un pago a tiempo que se aprueba después, sí
    expect(prestamosDe(s, [...ds, dep('a', '2027-03-18', 145, 'prestamo')], '2027-03-20').debe).toBe(2175)
    expect(prestamosDe(s, [...ds, dep('a', '2027-03-17', 145, 'prestamo')], '2027-03-20').debe).toBe(0)
    expect(prestamosDe(s, [...ds, dep('a', '2027-04-02', 166.75, 'prestamo')], '2027-04-03')).toMatchObject({ debe: 0, interesGanado: 6675 })
  })
  it('quien ya se retiró no acumula recargo', () => {
    const s = [sal('a', 'prestamo', '2027-02-10', 300, 45), { ...sal('a', 'retiro', '2027-03-01', 0), prestamo: 10000 }]
    expect(prestamosDe(s, [], '2027-06-01').debe).toBe(24500)
  })
  it('en cuotas: 15% en una, 20% de 2 a 6 y 25% desde 7; el extraordinario nunca menos de 20%', () => {
    const r = REGLAS_2027
    expect([1, 2, 6, 7, 10].map((n) => tasaDe(r, false, n))).toEqual([15, 20, 20, 25, 25])
    expect([1, 2, 6, 7].map((n) => tasaDe(r, true, n))).toEqual([20, 20, 20, 25])
    // La última vence dentro del ahorro
    expect(['2027-01-01', '2027-02-01', '2027-04-01', '2027-10-30', '2027-10-31', '2027-11-20'].map((f) => maxCuotas(r, f))).toEqual([10, 9, 7, 1, 1, 1])
    expect(cuotasDe({ fecha: '2027-04-30', monto: 20000, interes: 4000, cuotas: 3 }).map((q) => [q.vence, q.monto])).toEqual([['2027-05-30', 8000], ['2027-06-30', 8000], ['2027-07-30', 8000]])
    const impar = cuotasDe({ fecha: '2027-04-01', monto: 10000, interes: 2500, cuotas: 7 })
    expect(impar.map((q) => q.monto)).toEqual([1790, 1790, 1790, 1790, 1790, 1790, 1760])
  })
  it('cada cuota tiene su tolerancia, su recargo y su límite', () => {
    // S/300 al 20% en 3 cuotas de S/120: 10 de abril, mayo y junio
    const s = [{ ...sal('a', 'prestamo', '2027-03-10', 300, 60), cuotas: 3 }]
    const ver = (pagos: Deposito[], hoy: string) => prestamosDe(s, pagos, hoy).lista[0]
    expect(ver([], '2027-04-10')).toMatchObject({ estado: 'activo', toca: 12000, atrasado: 0, debe: 36000 })
    expect(ver([], '2027-04-17')).toMatchObject({ estado: 'vencido', toca: 12000, atrasado: 12000, recargo: 0 })
    expect(ver([], '2027-04-18')).toMatchObject({ atrasado: 14400, recargo: 2400, debe: 38400 })
    expect(ver([], '2027-05-10').pasoLimite).toBe(false)
    expect(ver([], '2027-05-11').pasoLimite).toBe(true)
    // Lo que paga de más adelanta la cuota siguiente
    const una = [dep('a', '2027-04-09', 150, 'prestamo')]
    expect(ver(una, '2027-04-20')).toMatchObject({ estado: 'activo', toca: 9000, recargo: 0, debe: 21000, actual: { n: 2 } })
    expect(ver(una, '2027-05-18')).toMatchObject({ recargo: 1800, atrasado: 10800 })
    expect(prestamosDe(s, [dep('a', '2027-04-09', 360, 'prestamo')], '2027-08-01')).toMatchObject({ debe: 0, interesGanado: 6000, sobra: 0 })
  })
  it('para pedir otro solo estorba la cuota vencida; lo que falta vencer baja el tope', () => {
    const ss = [{ ...sal('a', 'prestamo', '2027-02-10', 100, 20), cuotas: 2 }]
    const pagos = [dep('a', '2027-01-01', 1000)]
    expect(ver(pagos, '2027-03-10', {}, ss)).toMatchObject({ especial: false, tope: 80000 - 12000 })
    expect(ver(pagos, '2027-03-11', {}, ss)).toMatchObject({ especial: true, tope: 80000 - 6000, deuda: { prestamo: 6000 } })
  })
  it('un préstamo anulado no cuenta', () => {
    expect(prestamosDe([{ ...sal('a', 'prestamo', '2027-02-10', 300, 45), estado: 'anulada' }], [], '2027-03-11').debe).toBe(0)
  })
})

describe('proyectado', () => {
  it('suma los días completos de cada código, mes a mes, sin contar a quien salió', () => {
    const x = proyectado(REGLAS_2027, [persona('a'), persona('b', { codigos: ['02', '03'] }), persona('c', { codigos: ['04'], activo: false })])
    expect(x).toHaveLength(11)
    expect(x[0]).toMatchObject({ hasta: '2027-01-31', dias: 31, suma: 46500, total: 46500 })
    expect(x[5]).toMatchObject({ hasta: '2027-06-30', dias: 181, suma: 45000, total: 271500 })
    expect(x[10]).toMatchObject({ hasta: '2027-11-30', dias: 334, total: 501000 })
  })
  it('el código que empieza después entra en su mes, ya nivelado, y el plazo no cambia nada', () => {
    const x = proyectado(REGLAS_2027, [persona('a', { codigos: ['05', '13'], tarde: { codigos: ['13'], desde: '2027-04-01' }, plazo: '2027-02-28' })])
    expect(x[2].total).toBe(45000)
    expect(x[3]).toMatchObject({ suma: 75000, total: 120000 })
    expect(x[10].total).toBe(334000)
  })
})

describe('canasta, cumpleaños y retiro', () => {
  it('la canasta es libre: cada mes vale lo que puso, sin deuda', () => {
    expect(mesesDe(REGLAS_2027)).toHaveLength(11)
    const ds = [dep('a', '2027-01-05', 20, 'canasta'), dep('a', '2027-03-02', 30, 'canasta'), dep('a', '2027-03-20', 5, 'canasta')]
    const c = canastaDe(REGLAS_2027, persona('a', { canastas: 1 }), ds, [])
    expect(c).toMatchObject({ minimo: 1500, pagado: 5500 })
    expect(c.meses.slice(0, 4).map((m) => m.monto)).toEqual([2000, 0, 3500, 0])
    expect(c).not.toHaveProperty('debe')
  })
  it('el primer aporte del mes a la canasta es de S/15 o más', () => {
    const ds = [dep('a', '2027-01-05', 15, 'canasta')]
    expect(errorCanasta(REGLAS_2027, ds, '2027-02-01', 1000)).toContain('mínimo')
    expect(errorCanasta(REGLAS_2027, ds, '2027-02-01', 1500)).toBe('')
    expect(errorCanasta(REGLAS_2027, ds, '2027-02-01', 3700)).toBe('')
    expect(errorCanasta(REGLAS_2027, ds, '2027-01-20', 500)).toBe('')
  })
  it('ordena los cumpleaños y suma por festejado', () => {
    const ps = [persona('a', { cumple: '12-19' }), persona('b', { cumple: '01-09', codigos: ['02'] }), persona('c', { cumple: '05-01', activo: false })]
    expect(cumplesDe(REGLAS_2027, ps).map((c) => c.fecha)).toEqual(['2027-01-09', '2027-12-19'])
    expect(pagadoCumple([dep('a', '2027-01-08', 30, 'cumple', '02'), dep('a', '2027-01-08', 30, 'cumple', '07')], '02')).toBe(3000)
  })
  it('quien se retira recibe sus aportes menos 10%, sin moras', () => {
    const c = estadoCuenta(REGLAS_2027, [dep('a', '2027-01-01', 150), dep('a', '2027-02-05', 35)], '2027-02-05')
    expect(c.mora).toBe(1000)
    expect(retiroDe(c, REGLAS_2027, 5000)).toMatchObject({ aportes: 17500, descuento: 1750, cobrado: 5000, quedaDebiendo: 0, cobradoCumples: 0, recibe: 10750 })
    expect(retiroDe(c, REGLAS_2027, 20000)).toMatchObject({ cobrado: 15750, quedaDebiendo: 4250, recibe: 0 })
  })
  it('si ya recibió su cumpleaños, se le descuentan los que le falta poner y pasan al festejado', () => {
    const a = persona('a', { cumple: '01-10' })
    const ps = [a, persona('b', { cumple: '01-20', codigos: ['02'] }), persona('c', { cumple: '05-01', codigos: ['03'] }), persona('d', { cumple: '08-01', codigos: ['04'] })]
    const ds = [dep('a', '2027-01-01', 200), dep('a', '2027-01-19', 30, 'cumple', '02'), dep('b', '2027-01-09', 30, 'cumple', '01')]
    const ss = [sal('a', 'cumple', '2027-01-10', 30)]
    const suyos = ds.filter((d) => d.clave === 'a')
    expect(cumplesPorPoner(REGLAS_2027, ps, a, suyos, [])).toEqual([])
    const faltan = cumplesPorPoner(REGLAS_2027, ps, a, suyos, ss)
    expect(faltan).toEqual([{ codigo: '03', monto: 3000 }, { codigo: '04', monto: 3000 }])
    const c = estadoCuenta(REGLAS_2027, suyos, '2027-02-09')
    const x = retiroDe(c, REGLAS_2027, 0, faltan)
    expect(x).toMatchObject({ cobradoCumples: 6000, faltaCumples: 0, recibe: 12000 })
    expect(retiroDe(c, REGLAS_2027, 14000, faltan)).toMatchObject({ cumples: { '03': 3000, '04': 1000 }, faltaCumples: 2000, recibe: 0 })
    const todas = [...ss, { ...sal('a', 'retiro', '2027-02-09', x.recibe / 100), cumples: x.cumples }]
    expect(pagadoCumple(ds, '03', todas)).toBe(3000)
    const b = balance(REGLAS_2027, ps.map((p) => (p === a ? { ...p, activo: false } : p)), ds, todas, '2027-02-09')
    // En el ahorro solo queda el 10%; en caja, además, lo de los tres cumpleaños por entregar
    expect(b).toMatchObject({ disponible: 2000, caja: 2000 + 9000 })
    expect(b.aportes + b.moras + b.intereses - b.bajas).toBe(2000)
  })
  it('la canasta se devuelve completa y no toca los aportes', () => {
    const p = persona('a', { canastas: 1, activo: false })
    const ds = [dep('a', '2027-01-01', 100), dep('a', '2027-01-20', 15, 'canasta')]
    const ss = [sal('a', 'retiro', '2027-02-20', 90), sal('a', 'canasta', '2027-02-20', 15)]
    expect(canastaDe(REGLAS_2027, p, ds, ss).pagado).toBe(0)
    expect(tieneCanasta(p)).toBe(false)
    expect(tieneCanasta({ ...p, soloCanasta: true })).toBe(true)
    expect(balance(REGLAS_2027, [p], ds, ss, '2027-02-21')).toMatchObject({ canastas: 0, caja: 1000, disponible: 1000, bajas: 9000 })
  })
  it.each([[450, 300], [1000, 900]])('con S/%i aportados y S/%i prestados, al retirarse el cierre reparte solo lo que hay en caja', (aporte, prestado) => {
    const ds = [dep('a', '2027-01-01', aporte)]
    const antes = [sal('a', 'prestamo', '2027-01-10', prestado, prestado * 0.15)]
    const x = retiroDe(estadoCuenta(REGLAS_2027, ds, '2027-03-11'), REGLAS_2027, prestamosDe(antes, ds, '2027-03-11').debe)
    const ss = [...antes, { ...sal('a', 'retiro', '2027-03-11', x.recibe / 100), prestamo: x.cobrado }]
    const b = balance(REGLAS_2027, [persona('a', { activo: false })], ds, ss, '2027-03-11')
    expect(b.porCobrarPrestamos).toBe(x.quedaDebiendo)
    expect(b.aportes + b.moras + b.intereses - b.bajas).toBe(b.caja)
    expect(b.disponible).toBe(b.caja)
  })
})

describe('lo que va ganando cada persona', () => {
  const calcular = (ps: Persona[], ds: Deposito[], ss: Salida[], hoy: string) => {
    const filas = ps.map((p) => {
      const suyos = ds.filter((d) => d.clave === p.clave)
      return { p, c: estadoCuenta(reglasDe(REGLAS_2027, p), suyos, hoy), debe: prestamosDe(ss.filter((s) => s.clave === p.clave), suyos, hoy).debe }
    })
    const b = balance(REGLAS_2027, ps, ds, ss, hoy)
    const g = gananciaCodigo(REGLAS_2027, b, filas)
    const codigos = ps.filter((p) => p.activo).reduce((t, p) => t + p.codigos.length, 0)
    return { g, z: cierre(b, REGLAS_2027.comisionPct, codigos), a: filas.map((f) => anticipo(REGLAS_2027, f.p, f.c, f.debe, g)) }
  }
  it('si todos completan, es lo mismo que reparte el cierre', () => {
    const ps = [persona('a'), persona('b', { codigos: ['02', '03'] }), persona('c', { codigos: ['04'], activo: false })]
    const ds = [dep('a', '2027-01-01', 1670), dep('b', '2027-01-01', 3340), dep('c', '2027-01-01', 100), dep('a', '2027-02-10', 115, 'prestamo')]
    const { g, z, a } = calcular(ps, ds, [sal('a', 'prestamo', '2027-01-15', 100, 15), sal('c', 'retiro', '2027-01-20', 90)], '2027-11-30')
    // S/15 de interés y S/10 del retiro entre tres códigos, sin comisión
    expect(g).toEqual({ moras: 0, intereses: 500, retiros: 333 })
    expect(a[0]).toMatchObject({ aportes: 167000, ganado: 833, lleva: 167833, comision: 16700, mora: 0, prestamo: 0, cierre: z.porCodigo, alFinal: z.porCodigo })
    expect(a[1]).toMatchObject({ ganado: 1666, cierre: z.porCodigo * 2 })
  })
  it('descuenta la comisión y el préstamo', () => {
    const { a } = calcular([persona('a')], [dep('a', '2027-01-01', 300)], [sal('a', 'prestamo', '2027-01-02', 100, 15)], '2027-01-10')
    expect(a[0]).toMatchObject({ aportes: 30000, comision: 3000, ganado: 0, prestamo: 11500, cierre: 15500, alFinal: 150300 })
  })
  it('la mora que debe se descuenta por día y por código, y la pagada vuelve a repartirse', () => {
    const { g, a } = calcular([persona('a', { codigos: ['01', '02'] })], [dep('a', '2027-01-01', 100), dep('a', '2027-01-12', 14)], [], '2027-01-14')
    // Pagó hasta el 11 (un día con mora de S/4); debe el 12 y el 13
    expect(g).toEqual({ moras: 200, intereses: 0, retiros: 0 })
    expect(a[0]).toMatchObject({ aportes: 11000, ganado: 400, comision: 1100, mora: 800, cierre: 9500 })
  })
  it('sin nadie activo no divide entre cero', () => {
    expect(calcular([persona('a', { activo: false })], [], [], '2027-01-10').g).toEqual({ moras: 0, intereses: 0, retiros: 0 })
  })
})

describe('quien entra tarde', () => {
  // Entra el 1 de marzo: ya pasaron 59 días. Tiene plazo hasta el 31.
  const r = reglasDe(REGLAS_2027, persona('a', { plazo: '2027-03-31' }))
  it('paga los días que faltan a S/5, sin mora dentro del plazo', () => {
    expect(estadoCuenta(r, [], '2027-03-01')).toMatchObject({ deuda: 0, diasVencidos: 0, faltaSemana: 66 * 500 })
    const c = estadoCuenta(r, [dep('a', '2027-03-31', 450)], '2027-03-31')
    expect(c).toMatchObject({ aportado: 45000, mora: 0, deuda: 0, pagadoHasta: '2027-03-31' })
  })
  it('si no se iguala, al vencer el plazo corre la mora de lo que falte', () => {
    expect(estadoCuenta(r, [dep('a', '2027-03-20', 400)], '2027-04-01')).toMatchObject({ diasVencidos: 10, deuda: 7000 })
  })
  it('con permiso desde el inicio, paga enero y febrero juntos sin mora', () => {
    const permiso = reglasDe(REGLAS_2027, persona('a', { plazo: '2027-02-15' }))
    expect(estadoCuenta(permiso, [], '2027-01-31').deuda).toBe(0)
    expect(estadoCuenta(permiso, [dep('a', '2027-02-15', 230)], '2027-02-15')).toMatchObject({ aportado: 23000, mora: 0, pagadoHasta: '2027-02-15' })
  })
  it('sin plazo sí se le cobraría la mora', () => {
    expect(estadoCuenta(REGLAS_2027, [], '2027-03-01').deuda).toBe(59 * 700)
  })
})

describe('sorteo de cumpleaños', () => {
  // Como el grupo de 2027: sobran uno en mayo, uno en julio y dos en septiembre; cuatro meses vacíos.
  const fechas = ['01-21', '12-19', '07-19', '09-05', '10-06', '09-09', '03-21', '06-10', '05-19', '05-13', '07-18', '09-10']
  const grupo = fechas.map((cumple, i) => persona(`p${i}`, { cumple, codigos: [String(i + 1).padStart(2, '0')] }))
  const azar = (n: number) => Math.floor(Math.random() * n)
  const aplicar = (ps: Persona[], ts: { clave: string; turno: string }[]) => ps.map((p) => ({ ...p, turno: ts.find((t) => t.clave === p.clave)?.turno ?? p.turno }))

  it('deja uno por mes y solo mueve a los que se juntan', () => {
    for (let i = 0; i < 200; i++) {
      const antes = repartoCumples(REGLAS_2027, grupo, [], '2027-01-01')
      expect(antes.vacios).toEqual(['2027-02', '2027-04', '2027-08', '2027-11'])
      const ts = sortearCumples(antes, azar)
      expect(ts).toHaveLength(4)
      expect(ts.every((t) => ['05', '07', '09'].includes(grupo.find((p) => p.clave === t.clave)!.cumple.slice(0, 2)))).toBe(true)
      const despues = repartoCumples(REGLAS_2027, aplicar(grupo, ts), [], '2027-01-01')
      expect(despues.meses.every((m) => m.cumples.length === 1)).toBe(true)
      expect(despues.repetidos).toEqual([])
      expect(despues.sePuedeDeshacer).toBe(true)
    }
  })
  it('todos los que se juntan tienen la misma suerte', () => {
    const veces = new Map<string, number>()
    for (let i = 0; i < 6000; i++) for (const t of sortearCumples(repartoCumples(REGLAS_2027, grupo, [], '2027-01-01'), azar)) veces.set(t.clave, (veces.get(t.clave) ?? 0) + 1)
    for (const c of ['p2', 'p10', 'p8', 'p9']) expect(veces.get(c)! / 6000).toBeCloseTo(1 / 2, 1)
    for (const c of ['p3', 'p5', 'p11']) expect(veces.get(c)! / 6000).toBeCloseTo(2 / 3, 1)
  })
  it('no mueve a quien ya pasó o ya recibió, ni usa meses ya empezados', () => {
    const x = repartoCumples(REGLAS_2027, grupo, [sal('p3', 'cumple', '2027-07-20', 330)], '2027-08-02')
    expect(x.vacios).toEqual(['2027-11'])
    expect(x.repetidos.map((r) => [r.mes, r.candidatos.map((c) => c.clave)])).toEqual([['2027-09', ['p5', 'p11']]])
    expect(sortearCumples(x, azar)).toHaveLength(1)
  })
  it('con más repetidos que meses, en cada giro todos los de la ruleta tienen la misma suerte', () => {
    const conNoviembre = [...grupo, persona('n', { cumple: '11-26', codigos: ['15'] }), persona('m', { cumple: '03-28', codigos: ['14'] })]
    const x = repartoCumples(REGLAS_2027, conNoviembre, [], '2027-01-01')
    const primero = new Map<string, number>()
    for (let i = 0; i < 9000; i++) {
      const ts = sortearCumples(x, azar)
      expect(ts.map((t) => t.fecha.slice(0, 7))).toEqual(['2027-02', '2027-04', '2027-08'])
      primero.set(ts[0].clave, (primero.get(ts[0].clave) ?? 0) + 1)
    }
    expect(primero.size).toBe(9)
    for (const n of primero.values()) expect(Math.abs(n / 9000 - 1 / 9)).toBeLessThan(.02)
  })
  it('los giros se pueden volver a armar con el resultado guardado', () => {
    const x = repartoCumples(REGLAS_2027, grupo, [], '2027-01-01')
    const ts = sortearCumples(x, azar)
    const rondas = rondasDe(x, ts)
    expect(rondas.map((r) => r.opciones[r.cual])).toEqual(ts.map((t) => t.nombre))
    expect(rondas[0].opciones).toHaveLength(7)
    // Quien ya salió no vuelve a la ruleta, ni quien se quedó solo en su mes
    for (const [i, r] of rondas.entries()) for (const t of ts.slice(0, i)) expect(r.opciones).not.toContain(t.nombre)
    const guardado = repartoCumples(REGLAS_2027, aplicar(grupo, ts), [], '2027-01-01').sorteados
    expect(guardado.map((c) => c.clave)).toEqual(ts.map((t) => t.clave))
    expect(rondasDe(x, [{ ...ts[0], clave: 'otro' }])).toEqual([])
  })
  it('un día 31 pasa al último del mes corto', () => {
    const ps = [persona('a', { cumple: '03-31' }), persona('b', { cumple: '03-31', codigos: ['02'] })]
    const x = { ...repartoCumples(REGLAS_2027, ps, [], '2027-01-01'), vacios: ['2027-02'] }
    expect(sortearCumples(x, azar)[0].turno).toBe('02-28')
  })
})

describe('un pago para varios cumpleaños', () => {
  it('se reparte en partes iguales y se ve en cada uno', () => {
    const ds = [dep('a', '2027-01-10', 90, 'cumple', '02,03,04'), dep('a', '2027-01-11', 30, 'cumple', '05')]
    expect(['02', '03', '04', '05', '06'].map((c) => pagadoCumple(ds, c))).toEqual([3000, 3000, 3000, 3000, 0])
    const justo = [dep('a', '2027-01-10', 100, 'cumple', '02,03,04')]
    expect(['02', '03', '04'].reduce((t, c) => t + pagadoCumple(justo, c), 0)).toBe(10000)
  })
  it('pide el monto completo cuando son varios', () => {
    expect(errorCumples('', 3000, 3000)).toMatch('Elige')
    expect(errorCumples('02', 2000, 3000)).toBe('')
    expect(errorCumples('02,03', 3000, 3000)).toMatch('S/60')
    expect(errorCumples('02,03', 6000, 3000)).toBe('')
  })
})

describe('CCI', () => {
  it('acepta los bien escritos, con guiones o sin ellos', () => {
    expect(cciValido('003-000-000000000001-72')).toBe(false)
    expect(cciValido('00219100000000000158')).toBe(true)
    expect(cciValido('002-191-000000000001-58')).toBe(true)
  })
  it('rechaza un dígito cambiado o de menos', () => {
    expect(cciValido('00219100000000000258')).toBe(false)
    expect(cciValido('0021910000000000015')).toBe(false)
  })
})

describe('un segundo código que se iguala a fin de marzo', () => {
  const r = reglasDe(REGLAS_2027, persona('a', { codigos: ['05', '13'], plazo: '2027-03-31' }))
  const alDia = Array.from({ length: 90 }, (_, i) => dep('a', new Date(Date.UTC(2027, 0, 1 + i)).toISOString().slice(0, 10), 5))
  it('paga S/5 diarios por el primero y S/450 por el otro el 31, sin mora', () => {
    const c = estadoCuenta(r, [...alDia, dep('a', '2027-03-31', 450)], '2027-03-31')
    expect([c.deuda, c.mora, c.aportado, c.pagadoHasta]).toEqual([0, 0, 90000, '2027-03-31'])
  })
  it('durante el plazo no le corre mora, y el 1 de abril sí por lo que falte', () => {
    expect(estadoCuenta(r, alDia.slice(0, 40), '2027-02-10').deuda).toBe(0)
    expect(estadoCuenta(r, alDia, '2027-04-01').deuda).toBeGreaterThan(45000)
  })
})

describe('un segundo código que empieza en abril', () => {
  const p = persona('a', { codigos: ['05', '13'], tarde: { codigos: ['13'], desde: '2027-04-01' } })
  const r = reglasDe(REGLAS_2027, p)
  const alDia = [dep('a', '2027-01-01', 450)]
  it('hasta marzo cobra solo el primero: S/150 son 30 días', () => {
    const c = estadoCuenta(r, [dep('a', '2027-01-01', 150)], '2027-01-01')
    expect(c).toMatchObject({ pagadoHasta: '2027-01-30', aportado: 15000, saldoAFavor: 0, deuda: 0, faltaSemana: 0 })
    expect(c.nivelar).toMatchObject({ falta: 45000, toca: false })
    expect(estadoCuenta(r, [], '2027-01-03')).toMatchObject({ diasVencidos: 2, deuda: 1400, moraVencida: 400 })
  })
  it('desde abril cobra los dos y aparte lo que falta nivelar, sin mora', () => {
    const c = estadoCuenta(r, alDia, '2027-04-01')
    expect(c).toMatchObject({ pagadoHasta: '2027-03-31', deuda: 0, mora: 0 })
    expect(c.nivelar).toEqual({ total: 45000, pagado: 0, falta: 45000, toca: true })
    // Un día sin pagar de abril ya son los dos códigos
    expect(estadoCuenta(r, alDia, '2027-04-02')).toMatchObject({ deuda: 1400, moraVencida: 400 })
  })
  it('lo que nivela por partes no adelanta días, y lo que sobre sí', () => {
    const parte = estadoCuenta(r, [...alDia, dep('a', '2027-04-01', 57, 'ahorro', 'nivelar')], '2027-04-01')
    expect(parte).toMatchObject({ pagadoHasta: '2027-03-31', aportado: 50700, depositado: 50700, nivelar: { pagado: 5700, falta: 39300 } })
    expect(estadoCuenta(r, [...alDia, dep('a', '2027-04-01', 470, 'ahorro', 'nivelar')], '2027-04-01')).toMatchObject({ pagadoHasta: '2027-04-02', nivelar: { falta: 0 } })
  })
  it('al final puso lo mismo que dos códigos completos, y la caja cuadra', () => {
    const ds = [...alDia, dep('a', '2027-04-01', 450, 'ahorro', 'nivelar'), dep('a', '2027-04-01', 2440)]
    const c = estadoCuenta(r, ds, '2027-11-30')
    expect(c).toMatchObject({ aportado: 334 * 1000, pagadoHasta: '2027-11-30', saldoAFavor: 0, deuda: 0 })
    const b = balance(REGLAS_2027, [p], ds, [], '2027-11-30')
    expect([b.aportes, b.moras, b.caja]).toEqual([334000, 0, 334000])
    expect(anticipo(REGLAS_2027, p, c, 0).alFinal).toBe(334000 * 0.9)
  })
  it('se puede pagar de una vez o por mes hasta noviembre', () => {
    const planes = cuotasNivelar(REGLAS_2027, 45000, '2027-04-01')
    expect(planes).toHaveLength(8)
    expect([planes[0].cuota, planes[2].cuota, planes[7].cuota]).toEqual([45000, 15000, 5700])
    expect(cuotasNivelar(REGLAS_2027, 5100, '2027-11-05')).toEqual([{ meses: 1, cuota: 5100 }])
  })
  it('si se quita la fecha, todo vuelve a contar desde el inicio', () => {
    expect(estadoCuenta(reglasDe(REGLAS_2027, { ...p, tarde: null }), [dep('a', '2027-01-01', 150)], '2027-01-01').pagadoHasta).toBe('2027-01-15')
  })
})

describe('balance', () => {
  it('cuadra la caja y separa canastas y cumpleaños de lo que se puede prestar', () => {
    const ps = [persona('a', { canastas: 1 }), persona('b', { codigos: ['02'], activo: false })]
    const ds = [
      dep('a', '2027-01-01', 155), dep('a', '2027-02-02', 7), dep('b', '2027-01-01', 100),
      dep('a', '2027-01-20', 15, 'canasta'), dep('b', '2027-01-20', 30, 'cumple', '01'), dep('a', '2027-03-05', 57.5, 'prestamo'),
    ]
    const ss = [sal('a', 'prestamo', '2027-02-10', 50, 7.5), sal('b', 'retiro', '2027-02-20', 90), sal('a', 'cumple', '2027-01-21', 30)]
    const b = balance(REGLAS_2027, ps, ds, ss, '2027-03-10')
    expect(b).toMatchObject({ aportes: 26000, moras: 200, canastas: 1500, cumples: 3000, intereses: 750, retiros: 9000, porCobrarPrestamos: 0 })
    expect(b.caja).toBe(36450 - 17000)
    expect(b.disponible).toBe(b.caja - b.canastas)
    expect(b.meses.find((m) => m.mes === '2027-03')!.intereses).toBe(750)
  })
})

describe('códigos', () => {
  it('se eligen salteados y se leen en orden, sin cambiar el que identifica su cumpleaños', () => {
    expect(ordenarCodigos(['05'], ['01', '05', '12'])).toEqual(['05', '01', '12'])
    expect(ordenarCodigos(['03', '04'], ['04'])).toEqual(['04'])
    expect(nombreCodigo({ codigos: ['05', '01', '12'] })).toBe('01, 05 y 12')
    expect(nombreCodigo({ codigos: ['08', '09'] })).toBe('08 y 09')
  })
  it('todos ven nombres y códigos por orden alfabético, sin quienes salieron', () => {
    const g = grupoDe(REGLAS_2027, [persona('Zoe', { codigos: ['01'] }), persona('Ángela', { codigos: ['02', '03'] }), persona('Beto', { codigos: ['04'], activo: false })], [], [], '2027-01-02')
    expect(g.lista).toEqual([{ nombre: 'Ángela', codigos: ['02', '03'] }, { nombre: 'Zoe', codigos: ['01'] }])
  })
  it('el cumpleaños es uno por persona, como en el Excel de 2025 (08 y 09 ponen S/30)', () => {
    const gente = [persona('a', { cumple: '04-16' }), persona('b', { codigos: ['08', '09'], cumple: '05-01' })]
    expect(cumplesDe(REGLAS_2027, gente)).toHaveLength(2)
    expect(cumplesPorPoner(REGLAS_2027, gente, gente[1], [], [sal('b', 'cumple', '2027-05-01', 30)])).toEqual([{ codigo: '01', monto: 3000 }])
  })
})
