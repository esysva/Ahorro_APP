import { useState } from 'react'
import { cuotaEn, soles, type EstadoCuenta } from '../dominio/dinero'
import { diaSemana, diasEntre, fechaCorta } from '../dominio/fechas'
import { mesesDe } from '../dominio/fondos'
import type { Reglas } from '../dominio/tipos'
import { diasDelMes, estadoDia, nombreMes } from './Cuentas'

const TEXTO = { pagado: 'pagado', mora: 'pagado con mora', debe: 'atrasado', hoy: 'falta pagar hoy', '': 'por venir', fuera: 'fuera del ahorro' }

/** Calendario del ahorro: una placa por día y una pestaña por mes. Cada día pagado enciende la suya. */
export function Cartilla({ c, reglas, activo, hoy }: { c: EstadoCuenta; reglas: Reglas; activo: boolean; hoy: string }) {
  const meses = mesesDe(reglas)
  const [mes, setMes] = useState(meses.filter((m) => m <= hoy.slice(0, 7)).at(-1) ?? meses[0])
  const estado = (d: string) => {
    if (d < reglas.inicio || d > reglas.fin) return 'fuera'
    return estadoDia({ p: { activo }, c }, reglas, d) || (activo && d === hoy ? 'hoy' : '')
  }
  const resumen = (m: string) => {
    const dias = diasDelMes(m).map(estado).filter((e) => e !== 'fuera')
    return { total: dias.length, pagados: dias.filter((e) => e === 'pagado' || e === 'mora').length, debe: dias.includes('debe') }
  }
  const este = resumen(mes)
  const dias = diasDelMes(mes)
  // Si un código empieza a mitad de mes, la cuota cambia ese día
  const cuota = cuotaEn(reglas, dias[0]).cuotaDia
  const sube = cuotaEn(reglas, dias.at(-1)!).cuotaDia !== cuota ? reglas.antes?.desde : undefined
  return (
    <div className="calendario">
      <div className="meses">
        {meses.map((m) => {
          const r = resumen(m)
          return (
            <button type="button" key={m} className={r.debe ? 'con-deuda' : ''} aria-pressed={m === mes} onClick={() => setMes(m)}
              aria-label={`${nombreMes(m)}: ${r.pagados} de ${r.total} días pagados${r.debe ? ', con atraso' : ''}`}>
              {nombreMes(m).slice(0, 3)}<i style={{ width: `${(r.pagados / r.total) * 100}%` }} />
            </button>
          )
        })}
      </div>
      <p className="calendario-texto"><strong>{este.pagados} de {este.total} días</strong> pagados en {nombreMes(mes).toLowerCase()}. Cada día son {soles(cuota)}{sube && `, y desde el ${fechaCorta(sube)} ${soles(reglas.cuotaDia)}`}.</p>
      <div className="semana" aria-hidden="true">{['L', 'M', 'M', 'J', 'V', 'S', 'D'].map((d, i) => <span key={i}>{d}</span>)}</div>
      <ol className="dias" key={mes}>
        {dias.map((d, i) => {
          const e = estado(d)
          return (
            <li key={d} className={`${e} ${d === hoy ? 'es-hoy' : ''}`} title={`${fechaCorta(d)}: ${TEXTO[e]}`}
              style={{ gridColumnStart: i === 0 ? diaSemana(d) + 1 : undefined, '--n': Math.min(i, diasEntre(dias[0], d)) } as React.CSSProperties}>
              <span>{i + 1}</span><span className="oculto">{TEXTO[e]}</span>
            </li>
          )
        })}
      </ol>
      <p className="leyenda" aria-hidden="true">
        <span className="l-pagada">Pagado</span><span className="l-mora">Con mora</span><span className="l-debe">Atrasado</span><span className="l-curso">Hoy</span>
      </p>
    </div>
  )
}
