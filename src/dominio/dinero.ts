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
  pagos: { fecha: Fecha; monto: number; mora: number; nivela: number }[]
}

export const diasTotales = (r: Reglas) => diasEntre(r.inicio, r.fin) + 1

/** Lo que cuesta ese día y su mora: menos si todavía no empiezan todos los códigos. */
export const cuotaEn = (r: Reglas, f: Fecha): { cuotaDia: number; moraDia: number } => (r.antes && f < r.antes.desde ? r.antes : r)

/** Semana del calendario (lunes a domingo) contada desde el inicio; -1 si está fuera del ahorro. */
export const indiceSemana = (r: Reglas, f: Fecha) =>
  f < r.inicio || f > r.fin ? -1 : Math.floor((diasEntre(r.inicio, f) + diaSemana(r.inicio)) / 7)

type Pago = Pick<Deposito, 'fecha' | 'monto' | 'estado'> & { para?: Deposito['para']; referencia?: string }

/**
 * Reparte lo depositado desde el día más antiguo sin pagar.
 * Un día cuesta la cuota, más la mora si el pago llegó después de su límite.
 * Un día se paga completo o no se paga: el resto queda como saldo a favor.
 */
export function estadoCuenta(reglas: Reglas, depositos: Pago[], hoy: Fecha): EstadoCuenta {
  const { inicio, corte, antes } = reglas
  const totalDias = diasTotales(reglas)
  const precio = (i: number) => cuotaEn(reglas, sumarDias(inicio, i))
  const nivelarTotal = antes ? Math.min(totalDias, Math.max(0, diasEntre(inicio, antes.desde))) * (reglas.cuotaDia - antes.cuotaDia) : 0
  const desfase = diaSemana(inicio)
  // Primer día de cada semana, contado desde el inicio
  const arranque = (s: number) => Math.min(totalDias, Math.max(0, s * 7 - desfase))
  const limite = (i: number) => {
    const normal = sumarDias(inicio, corte === 'diario' ? i : arranque(Math.floor((i + desfase) / 7) + 1) - 1)
    const plazo = reglas.sinMoraHasta ?? ''
    return plazo > normal ? plazo : normal
  }

  const pagos = depositos
    .filter((d) => d.estado === 'aprobado' && (d.para ?? 'ahorro') === 'ahorro')
    .sort((a, b) => a.fecha.localeCompare(b.fecha))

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
    while (dia < totalDias) {
      const { cuotaDia, moraDia } = precio(dia)
      const recargo = pago.fecha > limite(dia) ? moraDia : 0
      if (saldo < cuotaDia + recargo) break
      saldo -= cuotaDia + recargo
      mora += recargo
      aportado += cuotaDia
      dias.push(recargo > 0)
      dia++
    }
    detalle.push({ fecha: pago.fecha, monto: pago.monto, mora: mora - moraAntes, nivela })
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

/** Avisa si un depósito parece repetido. No bloquea: decide quien revisa. */
export function buscarRepetido(d: Deposito, todos: Deposito[]): Deposito | undefined {
  return todos.find(
    (o) =>
      o.id !== d.id &&
      (o.estado === 'aprobado' || o.estado === 'revision') &&
      ((!!d.huella && o.huella === d.huella) || (!!d.operacion && o.operacion === d.operacion)),
  )
}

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
