import { diaSemana, diasEntre, sumarDias } from './fechas'
import { NIVELAR, type Deposito, type Fecha, type Reglas } from './tipos'

export type EstadoSemana = 'pagada' | 'debe' | 'en-curso' | 'futura'

export interface Semana {
  numero: number
  inicio: Fecha
  fin: Fecha
  /** 7, salvo la primera y la última semana si empiezan o terminan a medias. */
  dias: number
  diasPagados: number
  estado: EstadoSemana
}

export interface DiaPagado { dia: Fecha; mora: number }

export interface EstadoCuenta {
  /** Todo lo aprobado: aporte + mora + saldo a favor. */
  depositado: number
  aportado: number
  mora: number
  saldoAFavor: number
  diasVencidos: number
  /** La parte de mora de esos días. */
  moraVencida: number
  /** Lo que los códigos que empezaron después deben por los días anteriores. `toca`: ya se puede cobrar. */
  nivelar: { total: number; pagado: number; falta: number; toca: boolean }
  /** Último día cubierto, o null si aún no hay ninguno. */
  pagadoHasta: Fecha | null
  /** Lo atrasado con su mora, ya descontado el saldo a favor. */
  deuda: number
  /** Lo que falta hasta completar la semana en curso, sin contar atrasos. Con plazo incluye los días por igualar. */
  faltaSemana: number
  semanas: Semana[]
  /** Por cada día pagado, si llevó mora. */
  dias: boolean[]
  /** Cuánto de cada depósito fue mora y cuánto para nivelarse. */
  pagos: { id?: string; fecha: Fecha; monto: number; mora: number; nivela: number; dias: DiaPagado[] }[]
}

export const diasTotales = (r: Reglas) => diasEntre(r.inicio, r.fin) + 1

/** Lo que cuesta ese día y su mora: menos si todavía no empiezan todos los códigos. */
export const cuotaEn = (r: Reglas, f: Fecha): { cuotaDia: number; moraDia: number } => (r.antes && f < r.antes.desde ? r.antes : r)

/** Semana del calendario (lunes a domingo) contada desde el inicio; -1 si está fuera del ahorro. */
export const indiceSemana = (r: Reglas, f: Fecha) =>
  f < r.inicio || f > r.fin ? -1 : Math.floor((diasEntre(r.inicio, f) + diaSemana(r.inicio)) / 7)

type Pago = Pick<Deposito, 'fecha' | 'monto' | 'estado'> & { para?: Deposito['para']; referencia?: string; id?: string; creado?: number }

// Primer día de cada semana, contado desde el inicio
const arranqueDe = (r: Reglas, s: number) => Math.min(diasTotales(r), Math.max(0, s * 7 - diaSemana(r.inicio)))

/** Hasta cuándo se paga ese día sin mora. Los días se cuentan desde 0. */
export function limiteDe(r: Reglas, i: number): Fecha {
  const normal = sumarDias(r.inicio, r.corte === 'diario' ? i : arranqueDe(r, Math.floor((i + diaSemana(r.inicio)) / 7) + 1) - 1)
  const plazo = r.sinMoraHasta ?? ''
  return plazo > normal ? plazo : normal
}

/** Lo que cuesta pagar en esa fecha los siguientes `n` días libres, empezando por los atrasados con su mora. */
export function costoDias(r: Reglas, c: EstadoCuenta, n: number, fecha: Fecha) {
  const desde = c.dias.length
  const dias = Array.from({ length: Math.max(0, Math.min(n, diasTotales(r) - desde)) }, (_, k) => {
    const dia = sumarDias(r.inicio, desde + k)
    return { dia, mora: fecha > limiteDe(r, desde + k) ? cuotaEn(r, dia).moraDia : 0, cuota: cuotaEn(r, dia).cuotaDia }
  })
  return { dias, monto: Math.max(0, dias.reduce((t, d) => t + d.cuota + d.mora, 0) - c.saldoAFavor) }
}

/**
 * Reparte lo depositado desde el día más antiguo sin pagar.
 * Un día cuesta la cuota, más la mora si el pago llegó después de su límite.
 * Un día se paga completo o no se paga: el resto queda como saldo a favor.
 */
export function estadoCuenta(reglas: Reglas, depositos: Pago[], hoy: Fecha): EstadoCuenta {
  const { inicio, antes } = reglas
  const totalDias = diasTotales(reglas)
  const precio = (i: number) => cuotaEn(reglas, sumarDias(inicio, i))
  const nivelarTotal = antes ? Math.min(totalDias, Math.max(0, diasEntre(inicio, antes.desde))) * (reglas.cuotaDia - antes.cuotaDia) : 0
  const desfase = diaSemana(inicio)
  const arranque = (s: number) => arranqueDe(reglas, s)
  const limite = (i: number) => limiteDe(reglas, i)

  const pagos = depositos
    .filter((d) => d.estado === 'aprobado' && (d.para ?? 'ahorro') === 'ahorro')
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.creado ?? 0) - (b.creado ?? 0))

  let dia = 0
  let saldo = 0
  let mora = 0
  let depositado = 0
  let aportado = 0
  let nivelado = 0
  const dias: boolean[] = []
  const detalle: EstadoCuenta['pagos'] = []
  for (const pago of pagos) {
    const nivela = pago.referencia === NIVELAR ? Math.min(pago.monto, nivelarTotal - nivelado) : 0
    nivelado += nivela
    saldo += pago.monto - nivela
    depositado += pago.monto
    const moraAntes = mora
    const cubiertos: DiaPagado[] = []
    while (dia < totalDias) {
      const { cuotaDia, moraDia } = precio(dia)
      const recargo = pago.fecha > limite(dia) ? moraDia : 0
      if (saldo < cuotaDia + recargo) break
      saldo -= cuotaDia + recargo
      mora += recargo
      aportado += cuotaDia
      dias.push(recargo > 0)
      cubiertos.push({ dia: sumarDias(inicio, dia), mora: recargo })
      dia++
    }
    detalle.push({ id: pago.id, dias: cubiertos, fecha: pago.fecha, monto: pago.monto, mora: mora - moraAntes, nivela })
  }

  let vencidos = 0
  let costoVencido = 0
  let moraVencida = 0
  while (dia + vencidos < totalDias && limite(dia + vencidos) < hoy) {
    const { cuotaDia, moraDia } = precio(dia + vencidos)
    costoVencido += cuotaDia + moraDia
    moraVencida += moraDia
    vencidos++
  }
  const deuda = Math.max(0, costoVencido - saldo)
  const sobra = Math.max(0, saldo - costoVencido)

  const semanaActual = indiceSemana(reglas, hoy)
  let faltaSemana = 0
  if (semanaActual >= 0) {
    let costo = 0
    for (let i = dia + vencidos; i < arranque(semanaActual + 1); i++) costo += precio(i).cuotaDia
    faltaSemana = Math.max(0, costo - sobra)
  }

  return {
    depositado,
    aportado: aportado + nivelado,
    mora,
    saldoAFavor: saldo,
    diasVencidos: vencidos,
    moraVencida,
    nivelar: { total: nivelarTotal, pagado: nivelado, falta: nivelarTotal - nivelado, toca: !!antes && hoy >= antes.desde },
    pagadoHasta: dia > 0 ? sumarDias(inicio, dia - 1) : null,
    deuda,
    faltaSemana,
    dias,
    pagos: detalle,
    semanas: Array.from({ length: Math.ceil((totalDias + desfase) / 7) }, (_, s) => {
      const primero = arranque(s)
      const dias = arranque(s + 1) - primero
      const diasPagados = Math.min(dias, Math.max(0, dia - primero))
      const tieneVencidos = dia + vencidos > primero && diasPagados < dias && vencidos > 0
      return {
        numero: s + 1,
        inicio: sumarDias(inicio, primero),
        fin: sumarDias(inicio, primero + dias - 1),
        dias,
        diasPagados,
        estado:
          diasPagados === dias ? 'pagada' : tieneVencidos ? 'debe' : s <= semanaActual ? 'en-curso' : 'futura',
      }
    }),
  }
}

/**
 * Qué días cubre un depósito de ahorro. Si está en revisión, los que cubriría al aprobarlo,
 * contando antes los que se enviaron primero y también esperan.
 */
export function diasDe(r: Reglas, suyos: Deposito[], d: Deposito, hoy: Fecha): DiaPagado[] {
  if (d.para !== 'ahorro' || (d.estado !== 'revision' && d.estado !== 'aprobado')) return []
  const cuentan = suyos.filter((x) => x.id !== d.id).map((x) => d.estado === 'revision' && x.estado === 'revision' && x.creado < d.creado ? { ...x, estado: 'aprobado' as const } : x)
  return estadoCuenta(r, [...cuentan, { ...d, estado: 'aprobado' }], hoy).pagos.find((x) => x.id === d.id)?.dias ?? []
}

/** El mismo número, aunque se escriba con espacios, guiones o ceros delante. */
const numeroDe = (operacion: string) => operacion.toLowerCase().replace(/[^a-z0-9]/g, '').replace(/^0+/, '')

type Parecido = Pick<Deposito, 'clave' | 'fecha' | 'monto' | 'para' | 'referencia' | 'operacion' | 'huella'> & { id?: string }

/**
 * Busca otro depósito con el mismo comprobante. `seguro`: misma imagen o mismo número de operación.
 * Si no, la misma persona ya puso ese monto ese día para lo mismo, y los números no prueban que sean dos pagos.
 */
export function buscarRepetido(d: Parecido, todos: Deposito[]): { otro: Deposito; seguro: boolean } | undefined {
  const vivos = todos.filter((o) => o.id !== d.id && (o.estado === 'aprobado' || o.estado === 'revision'))
  const numero = numeroDe(d.operacion)
  const mismo = vivos.find((o) => (!!d.huella && o.huella === d.huella) || (!!numero && numeroDe(o.operacion) === numero))
  if (mismo) return { otro: mismo, seguro: true }
  const parecido = vivos.find((o) => o.clave === d.clave && o.fecha === d.fecha && o.monto === d.monto && o.para === d.para && o.referencia === d.referencia && !(numero && numeroDe(o.operacion)))
  return parecido && { otro: parecido, seguro: false }
}

/** Motivo con que se quita un comprobante enviado dos veces. Quien lo envió ya no lo ve: su pago es el otro. */
export const MOTIVO_REPETIDO = 'Este comprobante ya se había enviado antes.'

/** Rechazado o anulado, y ese mismo pago ya está puesto con otro comprobante: a quien lo envió no se le muestra. */
export const sobra = (d: Deposito, suyos: Deposito[]) =>
  (d.estado === 'rechazado' || d.estado === 'anulado') && (d.motivo === MOTIVO_REPETIDO || suyos.some((o) =>
    (o.estado === 'aprobado' || o.estado === 'revision') && (d.estado === 'anulado' || o.creado < d.creado) && o.para === d.para && o.referencia === d.referencia && o.fecha === d.fecha && o.monto === d.monto))

/** Un pago rechazado que todavía espera su corrección: ni se volvió a enviar ni ya está puesto con otro comprobante. */
export const porCorregir = (d: Deposito, suyos: Deposito[]) =>
  d.estado === 'rechazado' && d.motivo !== MOTIVO_REPETIDO && !suyos.some((o) =>
    o.id !== d.id && o.para === d.para && o.referencia === d.referencia && o.fecha === d.fecha &&
    (((o.estado === 'aprobado' || o.estado === 'revision') && o.monto === d.monto) || (o.creado > d.creado && o.estado !== 'anulado')))

export const soles = (centimos: number) =>
  'S/' +
  (centimos / 100).toLocaleString('es-PE', {
    minimumFractionDigits: centimos % 100 ? 2 : 0,
    maximumFractionDigits: 2,
  })

/** "35", "35.5" o "35,50" a céntimos; null si no es un monto válido. */
export function aCentimos(texto: string): number | null {
  const t = texto.trim().replace(',', '.')
  if (!/^\d{1,5}(\.\d{1,2})?$/.test(t)) return null
  const c = Math.round(Number(t) * 100)
  return c > 0 ? c : null
}
