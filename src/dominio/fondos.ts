import { costoDias, cuotaEn, soles, diasTotales, estadoCuenta, limiteDe, type EstadoCuenta } from './dinero'
import { diasEntre, sumarDias } from './fechas'
import { NIVELAR, type Deposito, type Grupo, type Destino, type Fecha, type Persona, type Reglas, type Salida } from './tipos'

/** Días después del vencimiento en que todavía se puede pagar un préstamo sin recargo. */
export const DIAS_TOLERANCIA = 7

/** Códigos que todavía no se cobran antes de la fecha de `tarde`. Siempre queda al menos uno que empezó con el grupo. */
export const codigosTarde = (p: Pick<Persona, 'codigos' | 'tarde'>) => {
  const suyos = p.codigos.filter((c) => p.tarde?.codigos.includes(c))
  return suyos.length < p.codigos.length ? suyos : []
}

/** Quien tiene dos códigos aporta, paga mora y recibe el doble. Si uno empieza después, se cobra desde esa fecha. */
export const reglasDe = (r: Reglas, p: Persona): Reglas => {
  const desdeInicio = p.codigos.length - codigosTarde(p).length
  return {
    ...r,
    cuotaDia: r.cuotaDia * p.codigos.length,
    moraDia: r.moraDia * p.codigos.length,
    sinMoraHasta: p.plazo,
    ...(desdeInicio < p.codigos.length && { antes: { desde: p.tarde!.desde, cuotaDia: r.cuotaDia * desdeInicio, moraDia: r.moraDia * desdeInicio } }),
  }
}

/** Formas de nivelarse: todo de una vez o en partes iguales por mes, hasta el último mes del ahorro. */
export function cuotasNivelar(r: Reglas, falta: number, hoy: Fecha): { meses: number; cuota: number }[] {
  const quedan = Math.max(1, mesesDe(r).filter((m) => m >= hoy.slice(0, 7)).length)
  // Hacia arriba y en soles enteros: la última cuota sale menor
  return Array.from({ length: quedan }, (_, i) => ({ meses: i + 1, cuota: i === 0 ? falta : Math.min(falta, Math.ceil(falta / (i + 1) / 100) * 100) }))
}

export const esNivelar = (d: Pick<Deposito, 'para' | 'referencia'>) => d.para === 'ahorro' && d.referencia === NIVELAR

export const nombreCodigo = (p: Pick<Persona, 'codigos'>) => [...p.codigos].sort().join(', ').replace(/, ([^,]*)$/, ' y $1')

/** A dónde se paga: uno o dos números, en el orden en que se escribieron. */
export const cuentasDePago = (r: Reglas) =>
  [{ numero: r.pagoNumero, titular: r.pagoTitular }, { numero: r.pagoNumero2, titular: r.pagoTitular2 }].filter((x) => x.numero)

/** El CCI tiene 20 dígitos; los dos últimos comprueban la entidad con la oficina y la cuenta. */
export function cciValido(texto: string): boolean {
  const n = texto.replace(/[\s-]/g, '')
  if (!/^\d{20}$/.test(n)) return false
  const control = (tramo: string) => {
    const t = [...tramo].reduce((s, c, i) => {
      const x = Number(c) * (1 + (i % 2))
      return s + Math.floor(x / 10) + (x % 10)
    }, 0)
    return String((10 - (t % 10)) % 10)
  }
  return n.slice(18) === control(n.slice(0, 6)) + control(n.slice(6, 18))
}

/** El primer código identifica su cumpleaños: los que conserva mantienen su lugar y los nuevos van al final. */
export const ordenarCodigos = (previos: string[], elegidos: string[]) =>
  [...previos.filter((c) => elegidos.includes(c)), ...elegidos.filter((c) => !previos.includes(c)).sort()]

const aprobados = (ds: Deposito[], para: Destino) => ds.filter((d) => d.estado === 'aprobado' && d.para === para)
const suma = (xs: { monto: number }[]) => xs.reduce((t, x) => t + x.monto, 0)
const vigentes = (ss: Salida[], tipo: Salida['tipo']) => ss.filter((s) => s.estado === 'vigente' && s.tipo === tipo)

// Préstamos

/** Hasta cuántas cuotas se cobra `cuotasPct`; desde la siguiente, `cuotasLargasPct`. */
export const CUOTAS_CORTAS = 6

export interface Cuota { n: number; vence: Fecha; monto: number }

export interface EstadoCuota extends Cuota {
  recargo: number
  pagado: number
  debe: number
  /** Último día para pagarla sin recargo. */
  tolerancia: Fecha
  /** Un mes después de vencer: si no la paga hasta ese día, sale del grupo. */
  limite: Fecha
}

export interface EstadoPrestamo {
  s: Salida
  cuotas: EstadoCuota[]
  /** La primera que falta pagar, o la última si ya terminó. */
  actual: EstadoCuota
  /** Lo que toca pagar ahora: las cuotas vencidas o, si no hay, la siguiente. */
  toca: number
  /** Lo que debe de cuotas ya vencidas. */
  atrasado: number
  /** Capital, interés y recargo. */
  total: number
  pagado: number
  debe: number
  recargo: number
  estado: 'pagado' | 'activo' | 'vencido'
  /** Pasó más de un mes sin pagar una cuota. */
  pasoLimite: boolean
}

export const interesDe = (monto: number, pct: number) => Math.round((monto * pct) / 100)

/** Cuotas mensuales iguales, redondeadas a diez céntimos; la última ajusta la diferencia. */
export function cuotasDe(s: Pick<Salida, 'fecha' | 'monto' | 'interes' | 'cuotas'>): Cuota[] {
  const n = s.cuotas ?? 1
  const total = s.monto + s.interes
  const cada = n === 1 ? total : Math.ceil(total / n / 10) * 10
  return Array.from({ length: n }, (_, i) => ({ n: i + 1, vence: mesesDespues(s.fecha, i + 1), monto: i === n - 1 ? total - cada * (n - 1) : cada }))
}

/** Lo que se suma a una cuota si no la paga dentro de la tolerancia: el mismo porcentaje del préstamo, sobre lo que falta de ella. */
export const recargoDe = (s: Salida, debe: number) => Math.round((debe * s.interes) / s.monto)

/**
 * Lo pagado, o cobrado de sus aportes al retirarse, cubre primero la cuota que vence antes. En cada préstamo cuenta primero como capital.
 * El recargo se cobra una sola vez por cuota, sobre lo que faltaba de ella al terminar la tolerancia. Quien ya se retiró no acumula más.
 */
export function prestamosDe(salidas: Salida[], depositos: Deposito[], hoy: Fecha) {
  const retiros = vigentes(salidas, 'retiro')
  const cuentas = vigentes(salidas, 'prestamo')
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.creado - b.creado)
    .map((s) => ({
      s, pagado: 0,
      cuotas: cuotasDe(s).map((q): EstadoCuota => ({
        ...q, recargo: 0, pagado: 0, debe: q.monto, tolerancia: sumarDias(q.vence, DIAS_TOLERANCIA), limite: mesesDespues(s.fecha, q.n + 1),
      })),
    }))
  const porPagar = cuentas.flatMap((x) => x.cuotas.map((q) => ({ x, q }))).sort((a, b) => a.q.vence.localeCompare(b.q.vence))
  const porRecargar = porPagar.filter(({ q }) => q.tolerancia < hoy && !retiros.some((r) => r.fecha <= q.tolerancia))
  const recargar = ({ x, q }: (typeof porPagar)[number]) => {
    q.recargo = recargoDe(x.s, q.debe)
    q.debe += q.recargo
  }
  const pagos = [
    ...aprobados(depositos, 'prestamo').map((d) => ({ fecha: d.fecha, monto: d.monto })),
    ...retiros.map((s) => ({ fecha: s.fecha, monto: s.prestamo ?? 0 })),
  ].sort((a, b) => a.fecha.localeCompare(b.fecha))
  /** El interés cuenta el día en que se cobra. */
  const ganado: { fecha: Fecha; monto: number }[] = []
  let sobra = 0
  for (const pago of pagos) {
    while (porRecargar.length > 0 && porRecargar[0].q.tolerancia < pago.fecha) recargar(porRecargar.shift()!)
    let queda = pago.monto
    for (const { x, q } of porPagar) {
      const parte = Math.min(q.debe, queda)
      const antes = Math.max(0, x.pagado - x.s.monto)
      q.pagado += parte
      q.debe -= parte
      x.pagado += parte
      queda -= parte
      const interes = Math.max(0, x.pagado - x.s.monto) - antes
      if (interes > 0) ganado.push({ fecha: pago.fecha, monto: interes })
    }
    sobra += queda
  }
  porRecargar.forEach(recargar)
  const lista = cuentas.map((x): EstadoPrestamo => {
    const sumar = (qs: EstadoCuota[], campo: 'debe' | 'recargo') => qs.reduce((t, q) => t + q[campo], 0)
    const debe = sumar(x.cuotas, 'debe')
    const atrasado = sumar(x.cuotas.filter((q) => q.vence < hoy), 'debe')
    const actual = x.cuotas.find((q) => q.debe > 0) ?? x.cuotas[x.cuotas.length - 1]
    return {
      ...x, actual, atrasado, toca: atrasado || actual.debe, debe, total: debe + x.pagado, recargo: sumar(x.cuotas, 'recargo'),
      estado: debe === 0 ? 'pagado' : atrasado > 0 ? 'vencido' : 'activo', pasoLimite: x.cuotas.some((q) => q.debe > 0 && q.limite < hoy),
    }
  })
  const de = (campo: 'debe' | 'atrasado') => lista.reduce((t, x) => t + x[campo], 0)
  return { lista, debe: de('debe'), atrasado: de('atrasado'), ganado, interesGanado: suma(ganado), sobra }
}

/** Mismo día, n meses después, o el último día del mes si no existe. */
export function mesesDespues(f: Fecha, n: number): Fecha {
  const [a, m, d] = f.split('-').map(Number)
  const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate()
  return new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo))).toISOString().slice(0, 10)
}
export const unMesDespues = (f: Fecha) => mesesDespues(f, 1)

/** Primer día en que se presta. El extraordinario se abre antes y cuesta más; lo demás es igual. */
export const prestaDesde = (r: Reglas, extra = false) => mesesDespues(`${r.inicio.slice(0, 7)}-01`, (extra ? r.extraMes : r.prestaMes) - 1)
/** Interés único según las cuotas. El extraordinario nunca cobra menos que lo suyo. */
export const tasaDe = (r: Reglas, extra = false, cuotas = 1) => {
  const pct = cuotas <= 1 ? r.interesPct : cuotas <= CUOTAS_CORTAS ? r.cuotasPct : r.cuotasLargasPct
  return extra ? Math.max(pct, r.extraPct) : pct
}
/** La última cuota vence a más tardar el último día del ahorro: es un mes menos que los que quedan, contando el actual. */
export const maxCuotas = (r: Reglas, fecha: Fecha) => {
  let n = 1
  while (mesesDespues(fecha, n + 1) <= r.fin) n++
  return n
}

/** Lo que tiene atrasado y no puede quedar debiendo al prestarle. */
export interface Deuda {
  /** Días de aporte sin pagar hasta ayer, con o sin permiso. */
  dias: number
  /** Lo que cuestan hoy esos días, con su mora. */
  aportes: number
  /** Lo que debe de cuotas vencidas de sus préstamos. */
  prestamo: number
  /** Cumpleaños que ya pasaron y no puso completos. */
  cumples: { codigo: string; nombre: string; monto: number }[]
  total: number
}

type Prestamos = Pick<ReturnType<typeof prestamosDe>, 'lista' | 'debe' | 'atrasado'>

/** `r`: las reglas de esa persona. `depositos`: los suyos. Lo que falta nivelar no cuenta: se paga por partes. */
export function deudaDe(r: Reglas, p: Pick<Persona, 'codigos'>, c: EstadoCuenta, prestamos: Prestamos, cumples: Pick<Cumple, 'codigo' | 'nombre' | 'fecha'>[], depositos: Deposito[], hoy: Fecha): Deuda {
  const total = diasTotales(r)
  let dias = 0
  while (c.dias.length + dias < total && limiteDe({ ...r, sinMoraHasta: '' }, c.dias.length + dias) < hoy) dias++
  const aportes = dias > 0 ? costoDias(r, c, dias, hoy).monto : 0
  const prestamo = prestamos.atrasado
  const faltan = cumples
    .filter((x) => x.fecha < hoy && !p.codigos.includes(x.codigo))
    .map((x) => ({ codigo: x.codigo, nombre: x.nombre, monto: Math.max(0, r.cumple - pagadoCumple(depositos, x.codigo)) }))
    .filter((x) => x.monto > 0)
  return { dias, aportes, prestamo, cumples: faltan, total: aportes + prestamo + faltan.reduce((t, x) => t + x.monto, 0) }
}

/** Los pagos con que un préstamo especial deja la deuda en cero. */
export const pagosDeDeuda = (d: Deuda): Pick<Deposito, 'para' | 'monto' | 'referencia'>[] => [
  { para: 'ahorro' as const, monto: d.aportes, referencia: '' },
  { para: 'prestamo' as const, monto: d.prestamo, referencia: '' },
  ...d.cumples.map((x) => ({ para: 'cumple' as const, monto: x.monto, referencia: x.codigo })),
].filter((x) => x.monto > 0)

export interface Tope {
  /** Hasta cuánto alcanza el porcentaje de lo aportado, menos los préstamos que seguirá debiendo. */
  tope: number
  /** Debe algo: solo puede pedir uno que primero cubra toda su deuda. */
  especial: boolean
  /** Por qué no puede pedir ninguno. `deuda`: su tope no alcanza para cubrirla. */
  no?: 'pronto' | 'retiro' | 'deuda' | 'monto'
}

/** `r`: las reglas de esa persona. Haber pagado mora antes no importa. */
export function topePrestamo(c: EstadoCuenta, r: Reglas, prestamos: Prestamos, deuda: Deuda, hoy: Fecha, extra = false): Tope {
  const especial = deuda.total > 0
  if (hoy < prestaDesde(r, extra)) return { tope: 0, especial, no: 'pronto' }
  // Más de un mes sin aportar o sin pagar una cuota vencida: ya no se le presta, toca retirarlo
  const atrasado = c.dias.length < diasTotales(r) && mesesDespues(limiteDe(r, c.dias.length), 1) < hoy
  if (atrasado || prestamos.lista.some((x) => x.pasoLimite)) return { tope: 0, especial, no: 'retiro' }
  const tope = Math.max(0, Math.floor((c.aportado * r.prestamoPct) / 100) - (prestamos.debe - deuda.prestamo))
  if (especial && tope < deuda.total) return { tope, especial, no: 'deuda' }
  return tope > 0 ? { tope, especial } : { tope, especial, no: 'monto' }
}

// Canasta

export function mesesDe(r: Reglas): string[] {
  const meses: string[] = []
  let [a, m] = r.inicio.split('-').map(Number)
  while (`${a}-${String(m).padStart(2, '0')}` <= r.fin.slice(0, 7)) {
    meses.push(`${a}-${String(m).padStart(2, '0')}`)
    if (++m > 12) [a, m] = [a + 1, 1]
  }
  return meses
}

/** Los meses que ya tiene pagados completos. */
export const mesesCompletos = (r: Reglas, pagadoHasta?: Fecha | null) =>
  mesesDe(r).filter((m) => !!pagadoHasta && (finDeMes(m) < r.fin ? finDeMes(m) : r.fin) <= pagadoHasta)

/** Lo registrado mientras un año estuvo abierto. */
export const deTemporada = <T extends { creado: number }>(xs: T[], desde: number, hasta = Infinity) =>
  xs.filter((x) => x.creado >= desde && x.creado < hasta)

export const tieneCanasta = (p: Persona) => p.canastas > 0 && (p.activo || p.soloCanasta)

/** Aporte libre, sin deuda ni mora: cada mes vale lo que puso en ese mes. `depositos` y `salidas` son los de esa persona. */
export function canastaDe(r: Reglas, p: Persona, depositos: Deposito[], salidas: Salida[]) {
  const suyos = aprobados(depositos, 'canasta')
  return {
    minimo: r.canastaMes * Math.max(1, p.canastas),
    meses: mesesDe(r).map((mes) => ({ mes, monto: suma(suyos.filter((d) => d.fecha.startsWith(mes))) })),
    pagado: suma(suyos) - suma(vigentes(salidas, 'canasta')),
  }
}

/** El primer aporte del mes va desde el mínimo de una canasta; después puede sumar lo que quiera. */
export function errorCanasta(r: Reglas, depositos: Deposito[], fecha: Fecha, monto: number) {
  const yaPuso = depositos.some((d) => d.para === 'canasta' && (d.estado === 'aprobado' || d.estado === 'revision') && d.fecha.slice(0, 7) === fecha.slice(0, 7))
  return monto < r.canastaMes && !yaPuso ? `Para la canasta el mínimo es ${soles(r.canastaMes)} al mes. Desde ahí, el monto es libre.` : ''
}

// Proyectado

/**
 * Lo que habría al terminar cada mes si todos los activos aportan sus días completos. Solo aportes: sin moras,
 * préstamos, canastas ni cumpleaños. El código que empieza después se suma desde su fecha, ya nivelado.
 */
export function proyectado(r: Reglas, personas: Persona[]) {
  const suyas = personas.filter((p) => p.activo).map((p) => reglasDe(r, p))
  let antes = 0
  return mesesDe(r).map((mes) => {
    const hasta = finDeMes(mes) < r.fin ? finDeMes(mes) : r.fin
    const dias = diasEntre(r.inicio, hasta) + 1
    const total = suyas.reduce((t, x) => t + dias * cuotaEn(x, hasta).cuotaDia, 0)
    const suma = total - antes
    antes = total
    return { mes, hasta, dias, suma, total }
  })
}

// Cumpleaños

/** `sorteo`: la fecha no es la de su cumpleaños, le tocó por sorteo. */
export interface Cumple { codigo: string; nombre: string; fecha: Fecha; sorteo?: boolean }

/** El primer cumpleaños de cada uno desde que empieza el ahorro hasta fin de ese año. */
export function cumplesDe(r: Reglas, personas: Persona[]): Cumple[] {
  const anio = Number(r.inicio.slice(0, 4))
  return personas
    .filter((p) => p.activo && p.cumple)
    .map((p) => {
      const dia = p.turno || p.cumple
      const este = `${anio}-${dia}`
      return { codigo: p.codigos[0], nombre: p.nombre, fecha: este >= r.inicio ? este : `${anio + 1}-${dia}`, ...(p.turno && { sorteo: true }) }
    })
    .filter((c) => c.fecha <= `${r.fin.slice(0, 4)}-12-31`)
    .sort((a, b) => a.fecha.localeCompare(b.fecha))
}

export interface Turno { clave: string; nombre: string; fecha: Fecha; turno: string }

/** Qué meses tienen más de un cumpleaños y cuáles ninguno. No se mueve a quien ya pasó, ya recibió o ya fue sorteado. */
export function repartoCumples(r: Reglas, personas: Persona[], salidas: Salida[], hoy: Fecha) {
  const todos = cumplesDe(r, personas).map((c) => ({ ...c, clave: personas.find((p) => p.codigos[0] === c.codigo)!.clave }))
  const recibio = (clave: string) => vigentes(salidas, 'cumple').some((s) => s.clave === clave)
  const meses = mesesDe({ ...r, fin: `${r.fin.slice(0, 4)}-12-31` }).map((mes) => ({ mes, cumples: todos.filter((c) => c.fecha.startsWith(mes)) }))
  const sorteados = todos.filter((c) => c.sorteo)
  return {
    meses,
    repetidos: meses.filter((m) => m.cumples.length > 1).map(({ mes, cumples }) => {
      const candidatos = cumples.filter((c) => !c.sorteo && c.fecha > hoy && !recibio(c.clave))
      return { mes, candidatos, salen: Math.min(candidatos.length, cumples.length - 1) }
    }).filter((x) => x.salen > 0),
    /** Solo meses de ahorro que todavía no empiezan, para que dé tiempo de juntar. */
    vacios: meses.filter((m) => m.cumples.length === 0 && m.mes > hoy.slice(0, 7) && m.mes <= r.fin.slice(0, 7)).map((m) => m.mes),
    sorteados,
    sePuedeDeshacer: sorteados.every((c) => c.fecha > hoy && !recibio(c.clave)),
  }
}

type Reparto = ReturnType<typeof repartoCumples>

/** Un giro de la ruleta: los nombres que están en ella y quién sale para ese mes. */
export interface Ronda { opciones: string[]; cual: number; de: string; turno: Turno }

/** Los que todavía pueden salir: de cada mes repetido, mientras le sobre gente. */
const enJuego = (x: Reparto, salieron: string[]) => x.repetidos.flatMap((r) => {
  const quedan = r.candidatos.filter((c) => !salieron.includes(c.clave))
  return r.candidatos.length - quedan.length < r.salen ? quedan : []
})

/**
 * Un giro por cada mes vacío, en orden. En cada giro, todos los que están en la ruleta tienen la misma suerte.
 * `azar(n)` da un entero de 0 a n-1. Cada uno conserva el día de su cumpleaños, o el último del mes.
 */
export function sortearCumples(x: Reparto, azar: (n: number) => number): Turno[] {
  const libres = [...x.vacios]
  const sobran = x.repetidos.reduce((t, r) => t + r.salen, 0)
  // Si hay más meses vacíos que personas, también la suerte decide cuáles se usan
  while (libres.length > sobran) libres.splice(azar(libres.length), 1)
  const turnos: Turno[] = []
  for (const mes of libres) {
    const juegan = enJuego(x, turnos.map((t) => t.clave))
    const c = juegan[azar(juegan.length)]
    const ultimo = finDeMes(mes)
    const suyo = `${mes}-${c.fecha.slice(8)}`
    const fecha = suyo < ultimo ? suyo : ultimo
    turnos.push({ clave: c.clave, nombre: c.nombre, fecha, turno: fecha.slice(5) })
  }
  return turnos
}

/** Los giros de un sorteo ya hecho, para mostrarlo o volver a grabarlo sin sortear otra vez. Vacío si ya no se puede armar igual. */
export function rondasDe(x: Reparto, turnos: Turno[]): Ronda[] {
  const rondas = turnos.map((turno, i) => {
    const juegan = enJuego(x, turnos.slice(0, i).map((t) => t.clave))
    const cual = juegan.findIndex((c) => c.clave === turno.clave)
    return { opciones: juegan.map((c) => c.nombre), cual, de: juegan[cual]?.fecha.slice(0, 7) ?? '', turno }
  })
  return rondas.every((r) => r.cual >= 0) ? rondas : []
}

const sumaCumples = (s: Salida) => Object.values(s.cumples ?? {}).reduce((t, m) => t + m, 0)

/** Para qué cumpleaños es un pago. */
export const festejadosDe = (referencia: string) => referencia.split(',').filter(Boolean)
export const esPara = (d: Pick<Deposito, 'para' | 'referencia'>, codigo: string) => d.para === 'cumple' && festejadosDe(d.referencia).includes(codigo)

/** Un pago para varios se reparte en partes iguales; los céntimos que sobran van a los primeros. */
const parteDe = (d: Deposito, codigo: string) => {
  const codigos = festejadosDe(d.referencia)
  const i = codigos.indexOf(codigo)
  return i < 0 ? 0 : Math.floor(d.monto / codigos.length) + (i < d.monto % codigos.length ? 1 : 0)
}

/** Por qué no se puede registrar ese pago de cumpleaños, o vacío si está bien. */
export function errorCumples(referencia: string, monto: number, cada: number): string {
  const n = festejadosDe(referencia).length
  if (n === 0) return 'Elige de quién es el cumpleaños.'
  return n > 1 && monto !== n * cada ? `Para ${n} cumpleaños son ${soles(n * cada)}: ${soles(cada)} por cada uno.` : ''
}

/** Lo depositado para ese cumpleaños y lo que se descontó a quienes se retiraron. */
export const pagadoCumple = (depositos: Deposito[], codigo: string, salidas: Salida[] = []) =>
  aprobados(depositos, 'cumple').reduce((t, d) => t + parteDe(d, codigo), 0) +
  vigentes(salidas, 'retiro').reduce((t, s) => t + (s.cumples?.[codigo] ?? 0), 0)

/** Si ya recibió su cumpleaños, lo que le falta poner en los de los demás. `depositos` y `salidas` son los de esa persona. */
export function cumplesPorPoner(r: Reglas, personas: Persona[], p: Persona, depositos: Deposito[], salidas: Salida[]) {
  if (vigentes(salidas, 'cumple').length === 0) return []
  return cumplesDe(r, personas)
    .filter((c) => !p.codigos.includes(c.codigo))
    .map((c) => ({ codigo: c.codigo, monto: Math.max(0, r.cumple - pagadoCumple(depositos, c.codigo)) }))
    .filter((c) => c.monto > 0)
}

// Retiro

/** Devuelve sus aportes menos la comisión, lo que deba de préstamos y lo que le falte poner en cumpleaños. No recibe moras ni intereses. La canasta va aparte, completa. */
export function retiroDe(c: EstadoCuenta, r: Reglas, debePrestamo: number, porPoner: { codigo: string; monto: number }[] = []) {
  const aportes = c.aportado + c.saldoAFavor
  const descuento = Math.round((aportes * r.comisionPct) / 100)
  const cobrado = Math.min(debePrestamo, aportes - descuento)
  let recibe = aportes - descuento - cobrado
  const cumples: Record<string, number> = {}
  for (const c of porPoner) {
    const parte = Math.min(c.monto, recibe)
    if (parte > 0) cumples[c.codigo] = parte
    recibe -= parte
  }
  const cobradoCumples = aportes - descuento - cobrado - recibe
  return {
    aportes, descuento, cobrado, quedaDebiendo: debePrestamo - cobrado,
    cumples, cobradoCumples, faltaCumples: suma(porPoner) - cobradoCumples, recibe,
  }
}

// Balance y cierre

export interface FilaMes { mes: string; aportes: number; moras: number; canastas: number; intereses: number; cumples: number }

export function balance(r: Reglas, personas: Persona[], depositos: Deposito[], salidas: Salida[], hoy: Fecha) {
  const porMes = new Map<string, FilaMes>()
  const fila = (f: Fecha) => {
    const mes = f.slice(0, 7)
    if (!porMes.has(mes)) porMes.set(mes, { mes, aportes: 0, moras: 0, canastas: 0, intereses: 0, cumples: 0 })
    return porMes.get(mes)!
  }
  let porCobrarPrestamos = 0
  let deRetirados = 0
  for (const p of personas) {
    const ds = depositos.filter((d) => d.clave === p.clave)
    const c = estadoCuenta(reglasDe(r, p), ds, hoy)
    if (!p.activo) deRetirados += c.depositado - c.mora
    for (const x of c.pagos) {
      fila(x.fecha).aportes += x.monto - x.mora
      fila(x.fecha).moras += x.mora
    }
    for (const d of aprobados(ds, 'canasta')) fila(d.fecha).canastas += d.monto
    for (const d of aprobados(ds, 'cumple')) fila(d.fecha).cumples += d.monto
    const todas = salidas.filter((s) => s.clave === p.clave)
    for (const s of vigentes(todas, 'canasta')) fila(s.fecha).canastas -= s.monto
    for (const s of vigentes(todas, 'retiro')) fila(s.fecha).cumples += sumaCumples(s)
    const prestamos = prestamosDe(todas, ds, hoy)
    for (const g of prestamos.ganado) fila(g.fecha).intereses += g.monto
    porCobrarPrestamos += prestamos.debe
  }
  const meses = [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes))
  const total = (k: Exclude<keyof FilaMes, 'mes'>) => meses.reduce((t, m) => t + m[k], 0)
  const entradas = suma(depositos.filter((d) => d.estado === 'aprobado'))
  const ahorroYPrestamos = suma(aprobados(depositos, 'ahorro')) + suma(aprobados(depositos, 'prestamo'))
  const retiros = suma(vigentes(salidas, 'retiro'))
  const aCumples = vigentes(salidas, 'retiro').reduce((t, s) => t + sumaCumples(s), 0)
  const bajas = retiros + aCumples + vigentes(salidas, 'retiro').reduce((t, s) => t + (s.prestamo ?? 0), 0)
  return {
    meses,
    aportes: total('aportes'),
    moras: total('moras'),
    canastas: total('canastas'),
    intereses: total('intereses'),
    cumples: total('cumples'),
    retiros,
    /** Lo que los retiros quitaron de los aportes: lo devuelto y lo cobrado por préstamos y cumpleaños. */
    bajas,
    /** Lo que dejaron para el grupo quienes se retiraron. */
    dejado: Math.max(0, deRetirados - bajas),
    prestado: suma(vigentes(salidas, 'prestamo')),
    porCobrarPrestamos,
    /** Todo lo que el encargado debería tener. */
    caja: entradas - suma(salidas.filter((s) => s.estado === 'vigente')),
    /** Sin canastas ni cumpleaños: lo único que se puede prestar. */
    disponible: ahorroYPrestamos - suma(vigentes(salidas, 'prestamo')) - retiros - aCumples,
  }
}

/** La comisión sale solo de los aportes: moras, intereses y lo que dejaron los retiros van completos al grupo. Todo se divide en partes iguales por código. */
export function cierre(t: { moras: number; intereses: number; aportes: number; bajas: number; dejado?: number }, pct: number, codigos: number) {
  const dejado = t.dejado ?? 0
  const parte = (monto: number, cobra = 0) => {
    const comision = Math.round((monto * cobra) / 100)
    return { monto, comision, neto: monto - comision }
  }
  const moras = parte(t.moras)
  const intereses = parte(t.intereses)
  const retiros = parte(dejado)
  const aportes = parte(t.aportes - t.bajas - dejado, pct)
  const comision = aportes.comision
  const neto = moras.neto + intereses.neto + retiros.neto + aportes.neto
  const porCodigo = codigos > 0 ? Math.floor(neto / codigos) : 0
  return { moras, intereses, retiros, aportes, comision, neto, porCodigo, sobrante: neto - porCodigo * codigos }
}

/**
 * Lo que gana el coordinador, con la misma cuenta del cierre. Al final del año supone que cada código activo
 * completa sus días.
 */
export function ganancia(
  r: Reglas, b: ReturnType<typeof balance>, hoy: Fecha,
  filas: { p: Persona; c: EstadoCuenta }[],
) {
  const activas = filas.filter((f) => f.p.activo)
  const codigos = activas.reduce((t, f) => t + f.p.codigos.length, 0)
  const hoyVa = cierre(b, r.comisionPct, codigos)
  const pct = (monto: number) => Math.round((monto * r.comisionPct) / 100)
  let aportes = 0
  for (const { p, c } of activas) {
    const suyas = reglasDe(r, p)
    aportes += Math.max(0, diasTotales(r) * suyas.cuotaDia - c.aportado - c.saldoAFavor)
  }
  const final = cierre({ ...b, aportes: b.aportes + aportes }, r.comisionPct, codigos)
  const mes = b.meses.find((m) => m.mes === hoy.slice(0, 7))
  return {
    ...hoyVa,
    alFinal: final.comision,
    /** Lo que suma un día en que todos aportan. */
    porDia: pct(activas.reduce((t, f) => t + cuotaEn(reglasDe(r, f.p), hoy).cuotaDia, 0)),
    enMes: mes ? pct(mes.aportes) : 0,
    /** Su parte de los aportes atrasados, sin la mora. */
    porCobrar: pct(activas.reduce((t, f) => t + Math.max(0, f.c.deuda - f.c.moraVencida) + (f.c.nivelar.toca ? f.c.nivelar.falta : 0), 0)),
  }
}

/** Lo que gana cada código con las moras, los intereses y lo que dejaron los retiros. No paga comisión. Los aportes de cada uno van aparte. */
export function gananciaCodigo(r: Reglas, b: ReturnType<typeof balance>, filas: { p: Persona; c: EstadoCuenta }[]) {
  const activas = filas.filter((f) => f.p.activo)
  const codigos = activas.reduce((t, f) => t + f.p.codigos.length, 0)
  const z = cierre(b, r.comisionPct, codigos)
  const parte = (monto: number) => (codigos > 0 ? Math.max(0, Math.floor(monto / codigos)) : 0)
  return { moras: parte(z.moras.monto), intereses: parte(z.intereses.monto), retiros: parte(z.retiros.monto) }
}

/** Lo que cada participante puede saber del grupo, sin ver cuentas ajenas. */
export function grupoDe(r: Reglas, personas: Persona[], depositos: Deposito[], salidas: Salida[], hoy: Fecha): Grupo {
  const filas = personas.map((p) => ({ p, c: estadoCuenta(reglasDe(r, p), depositos.filter((d) => d.clave === p.clave), hoy) }))
  const activos = personas.filter((p) => p.activo)
  return {
    total: filas.reduce((t, f) => t + f.c.depositado, 0),
    participantes: activos.length,
    codigos: activos.reduce((t, p) => t + p.codigos.length, 0),
    lista: activos.map((p) => ({ nombre: p.nombre, codigos: p.codigos })).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')),
    cumples: cumplesDe(r, personas).map((c) => ({
      ...c, reunido: pagadoCumple(depositos, c.codigo, salidas),
      pusieron: activos.filter((p) => !p.codigos.includes(c.codigo) && pagadoCumple(depositos.filter((d) => d.clave === p.clave), c.codigo) >= r.cumple).length,
    })),
    ganancia: gananciaCodigo(r, balance(r, personas, depositos, salidas, hoy), filas),
  }
}

/** Lo que lleva una persona y lo que recibiría si el ahorro cerrara hoy: sus aportes menos la comisión, toda su ganancia, y menos lo que debe. */
export function anticipo(r: Reglas, p: Persona, c: EstadoCuenta, prestamo: number, g: Grupo['ganancia'] = { moras: 0, intereses: 0, retiros: 0 }) {
  const suyas = reglasDe(r, p)
  const pct = (monto: number) => Math.round((monto * r.comisionPct) / 100)
  const n = p.codigos.length
  const aportes = c.depositado - c.mora
  const partes = { moras: g.moras * n, intereses: g.intereses * n, retiros: g.retiros * n }
  const ganado = partes.moras + partes.intereses + partes.retiros
  const comision = pct(aportes)
  const mora = c.deuda > 0 ? Math.min(c.deuda, c.moraVencida) : 0
  const completo = Math.max(aportes, diasTotales(r) * suyas.cuotaDia)
  return {
    aportes, partes, ganado, comision, mora, prestamo,
    /** Ganancia por cada S/100 aportados. */
    rinde: aportes > 0 ? (ganado / aportes) * 100 : 0,
    lleva: aportes + ganado,
    cierre: Math.max(0, aportes + ganado - comision - mora - prestamo),
    alFinal: completo + ganado - pct(completo),
  }
}

export const finDeMes = (mes: string) => sumarDias(unMesDespues(`${mes}-01`), -1)
