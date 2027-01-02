import { useState, type CSSProperties } from 'react'
import { aCentimos, soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import { CUOTAS_CORTAS, DIAS_TOLERANCIA, cuotasDe, interesDe, maxCuotas, tasaDe, type EstadoCuota } from '../dominio/fondos'
import type { Reglas } from '../dominio/tipos'

const corta = (f: string) => fechaCorta(f).replace(/\.$/, '')

/** Una tecla por cantidad de cuotas, con el interés que le toca. */
export function ElegirCuotas({ r, extra, fecha, n, cambiar }: { r: Reglas; extra: boolean; fecha: string; n: number; cambiar: (n: number) => void }) {
  const max = maxCuotas(r, fecha)
  // En una fila, o en dos parejas
  const columnas = max <= 6 ? Math.max(4, max) : Math.ceil(max / 2)
  return (
    <div className="sim-cuotas" style={{ '--n': columnas } as CSSProperties} role="group" aria-label="En cuántas cuotas">
      {Array.from({ length: max }, (_, i) => i + 1).map((x) => (
        <button type="button" key={x} aria-pressed={x === n} aria-label={`${x} ${x === 1 ? 'cuota' : 'cuotas'}, ${tasaDe(r, extra, x)}% de interés`} onClick={() => cambiar(x)}>
          <b>{x}</b><small>{tasaDe(r, extra, x)}%</small>
        </button>
      ))}
    </div>
  )
}

/** Lo que pagaría: cuánto cada mes, de qué se compone y en qué fechas. */
export function PlanPago({ monto, pct, n, fecha }: { monto: number; pct: number; n: number; fecha: string }) {
  const interes = interesDe(monto, pct)
  const cuotas = cuotasDe({ fecha, monto, interes, cuotas: n })
  return (
    <div className="sim-plan">
      <p className="sim-pagas" aria-live="polite"><span>{n === 1 ? 'Un solo pago de' : `${n} cuotas mensuales de`}</span><strong>{soles(cuotas[0].monto)}</strong></p>
      <div className="sim-barra" aria-hidden="true"><i style={{ flexGrow: monto }} /><i style={{ flexGrow: interes }} /></div>
      <dl>
        <div><dt>Préstamo</dt><dd>{soles(monto)}</dd></div>
        <div><dt>Interés {pct}%</dt><dd>{soles(interes)}</dd></div>
        <div><dt>Total</dt><dd>{soles(monto + interes)}</dd></div>
      </dl>
      <ol className="sim-fechas" aria-label="Fechas de pago">{cuotas.map((q) => <li key={q.n}><span>{corta(q.vence)}</span><b>{soles(q.monto)}</b></li>)}</ol>
    </div>
  )
}

export const NotaAtraso = ({ pct, n }: { pct: number; n: number }) => (
  <p className="nota">{n === 1 ? 'Si' : 'En cada cuota, si'} pasan {DIAS_TOLERANCIA} días del vencimiento sin pagar, se suma una sola vez otro {pct}% de lo que falte.</p>
)

/** El monto se mueve, se ajusta con − y +, o se escribe; las cuotas se tocan. Todo lo demás se calcula al momento. */
export function Simulador({ r, extra, fecha, minimo, tope, monto, cambiar, n, cambiarCuotas }: {
  r: Reglas; extra: boolean; fecha: string; minimo: number; tope: number; monto: number; cambiar: (m: number) => void; n: number; cambiarCuotas: (n: number) => void
}) {
  const [escrito, setEscrito] = useState<string>()
  const PASO = 1000
  const dentro = (m: number) => Math.min(tope, Math.max(minimo, m))
  const poner = (m: number) => { setEscrito(undefined); cambiar(dentro(m)) }
  const avance = (monto - minimo) / Math.max(1, tope - minimo)
  return (
    <div className="simulador">
      <p className="sim-titulo">¿Cuánto necesitas?</p>
      <div className="sim-monto">
        <button type="button" aria-label="S/10 menos" disabled={monto <= minimo} onClick={() => poner((Math.ceil(monto / PASO) - 1) * PASO)}>−</button>
        <label><span>S/</span><input aria-label="Monto en soles" inputMode="decimal" value={escrito ?? String(monto / 100)} style={{ width: `${Math.max(2, (escrito ?? String(monto / 100)).length) + .4}ch` }}
          onFocus={(e) => e.target.select()} onChange={(e) => setEscrito(e.target.value)} onBlur={() => escrito !== undefined && poner(aCentimos(escrito) ?? monto)}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} /></label>
        <button type="button" aria-label="S/10 más" disabled={monto >= tope} onClick={() => poner((Math.floor(monto / PASO) + 1) * PASO)}>+</button>
      </div>
      <input className="sim-pista" type="range" aria-label="Monto" min={Math.floor(minimo / PASO) * PASO} max={Math.ceil(tope / PASO) * PASO} step={PASO} value={monto} style={{ '--p': `${avance * 100}%` } as CSSProperties} onChange={(e) => poner(Number(e.target.value))} aria-valuetext={soles(monto)} />
      <p className="sim-limites"><span>{soles(minimo)}</span><span>{soles(tope)}</span></p>
      <p className="sim-titulo">¿En cuántas cuotas?</p>
      <ElegirCuotas r={r} extra={extra} fecha={fecha} n={n} cambiar={cambiarCuotas} />
      <PlanPago monto={monto} pct={tasaDe(r, extra, n)} n={n} fecha={fecha} />
    </div>
  )
}

/** Las cuotas de un préstamo ya entregado y cómo va cada una. */
export const CuotasPrestamo = ({ cuotas, hoy }: { cuotas: EstadoCuota[]; hoy: string }) => (
  <ol className="cuotas">{cuotas.map((q) => {
    const estado = q.debe === 0 ? 'pagada' : q.vence < hoy ? 'vencida' : q.pagado > 0 ? 'parte' : ''
    return (
      <li key={q.n} className={estado}>
        <i aria-hidden="true">{q.debe === 0 ? '✓' : q.n}</i>
        <span>{corta(q.vence)}<small>{estado === 'pagada' ? 'Pagada' : estado === 'vencida' ? (q.recargo > 0 ? `Vencida, con ${soles(q.recargo)} de recargo` : `Vencida. Sin recargo hasta el ${corta(q.tolerancia)}`) : estado === 'parte' ? `Ya pagó ${soles(q.pagado)}` : 'Por pagar'}</small></span>
        <b>{soles(q.debe || q.pagado)}</b>
      </li>
    )
  })}</ol>
)

/** Los intereses según las cuotas, en una línea cada uno. */
export const tramos = (r: Reglas): [string, number][] => [['1 cuota', r.interesPct], [`De 2 a ${CUOTAS_CORTAS} cuotas`, r.cuotasPct], [`Desde ${CUOTAS_CORTAS + 1} cuotas`, r.cuotasLargasPct]]
