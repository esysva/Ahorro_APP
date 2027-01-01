import { estadoCuenta } from './dinero'
import { sumarDias } from './fechas'
import { balance, cumplesDe, finDeMes, reglasDe, type Cumple } from './fondos'
import type { Deposito, Fecha, Persona, Reglas, Salida } from './tipos'

export type Cumplio = 'bien' | 'mora' | 'plazo' | 'debe'
export type Dia = '' | 'pagado' | 'mora' | 'debe' | 'falta'

export interface FilaReporte {
  p: Persona
  estado: Cumplio
  /** Lo que depositó para su ahorro en el mes, con la mora. */
  puso: number
  /** Mora que pagó en el mes. */
  mora: number
  diasConMora: number
  /** Atrasado al cierre, con mora, de este mes y de los anteriores. */
  deuda: number
  dias: Dia[]
}

/** Cómo terminó el mes: solo cuenta lo que entró hasta su último día. Del mes en curso, lo que va hasta hoy. */
export function reporteMes(r: Reglas, personas: Persona[], depositos: Deposito[], salidas: Salida[], mes: string, hoy: Fecha) {
  const fin = finDeMes(mes)
  const terminado = hoy > fin
  const corte = terminado ? fin : hoy
  // Al terminar el mes se mira el día siguiente, para que el último día sin pagar ya cuente como mora.
  const mirada = terminado ? sumarDias(fin, 1) : hoy
  const ds = depositos.filter((d) => d.fecha <= corte)
  const ss = salidas.filter((s) => s.fecha <= corte)
  const primero = `${mes}-01`
  const dias = Number(fin.slice(8))

  const filas = personas.map((p): FilaReporte => {
    const suyas = reglasDe(r, p)
    const c = estadoCuenta(suyas, ds.filter((d) => d.clave === p.clave), mirada)
    const delMes = c.pagos.filter((x) => x.fecha.startsWith(mes))
    const vencidoHasta = sumarDias(r.inicio, c.dias.length + c.diasVencidos - 1)
    const marcas = Array.from({ length: dias }, (_, i): Dia => {
      const f = sumarDias(primero, i)
      if (f < r.inicio || f > r.fin) return ''
      if (c.pagadoHasta && f <= c.pagadoHasta) return c.dias[Math.round((Date.parse(f) - Date.parse(r.inicio)) / 86400000)] ? 'mora' : 'pagado'
      if (!p.activo || f > corte) return ''
      return f <= vencidoHasta ? 'debe' : 'falta'
    })
    const diasConMora = marcas.filter((m) => m === 'mora').length
    const estado = c.deuda > 0 || marcas.includes('debe') ? 'debe' : marcas.includes('falta') && (p.plazo ?? '') >= corte ? 'plazo' : diasConMora > 0 ? 'mora' : 'bien'
    return {
      p, estado, diasConMora, dias: marcas, deuda: c.deuda,
      puso: delMes.reduce((t, x) => t + x.monto, 0), mora: delMes.reduce((t, x) => t + x.mora, 0),
    }
  }).filter((f) => f.p.activo || f.dias.some(Boolean)).sort((a, b) => a.p.nombre.localeCompare(b.p.nombre, 'es'))

  const b = balance(r, personas, ds, ss, mirada)
  const fila = b.meses.find((m) => m.mes === mes)
  const totales = (['aportes', 'moras', 'intereses', 'canastas', 'cumples'] as const).map((que) => ({ que, mes: fila?.[que] ?? 0, total: b[que] }))
  const siguiente = sumarDias(fin, 1).slice(0, 7)
  const cumplesEn = (m: string): Cumple[] => cumplesDe(r, personas).filter((c) => c.fecha.startsWith(m))
  return {
    mes, corte, terminado, filas, totales,
    porCobrar: b.porCobrarPrestamos,
    cumples: cumplesEn(mes), proximos: cumplesEn(siguiente), siguiente,
    /** Comprobantes del mes que nadie ha revisado: el reporte saldría incompleto. */
    sinRevisar: depositos.filter((d) => d.estado === 'revision' && d.fecha.startsWith(mes)).length,
  }
}
export type Reporte = ReturnType<typeof reporteMes>

/** El mes que toca enviar: desde su último día y durante la semana siguiente. */
export function mesPorEnviar(r: Reglas, hoy: Fecha): string | undefined {
  const este = hoy.slice(0, 7)
  const mes = hoy === finDeMes(este) ? este : Number(hoy.slice(8)) <= 7 ? sumarDias(`${este}-01`, -1).slice(0, 7) : undefined
  return mes && mes >= r.inicio.slice(0, 7) && mes <= r.fin.slice(0, 7) ? mes : undefined
}
