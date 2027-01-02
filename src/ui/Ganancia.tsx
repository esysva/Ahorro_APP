import { useState } from 'react'
import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import type { ganancia } from '../dominio/fondos'
import type { Reglas } from '../dominio/tipos'
import { Titulo } from './Adornos'
import { Hoja } from './comunes'
import { Cifra, Tacometro } from './Tablero'

type Ganado = ReturnType<typeof ganancia>

function Detalle({ g, r, mes }: { g: Ganado; r: Reglas; mes: string }) {
  return (
    <div className="g-detalle">
      <ul className="simple g-partes">
        <li><span>Aportes<small>{r.comisionPct}% de {soles(g.aportes.monto)}</small></span><strong>{soles(g.comision)}</strong></li>
      </ul>
      <dl className="datos">
        <div><dt>Ganado en {mes}</dt><dd>{soles(g.enMes)}</dd></div>
        <div><dt>Cada día, si todos pagan</dt><dd>{soles(g.porDia)}</dd></div>
        <div><dt>Cuando paguen lo que deben</dt><dd>+ {soles(g.porCobrar)}</dd></div>
      </dl>
      <p className="nota">Las moras y los intereses van completos al grupo. Esta ganancia ya está dentro de la caja. Se separa al cerrar el año.</p>
    </div>
  )
}

/** Lo que lleva ganado el coordinador. En celular es una franja que abre el detalle; en pantallas grandes se ve todo. */
export function Ganancia({ g, r, mes, propia }: { g: Ganado; r: Reglas; mes: string; propia: boolean }) {
  const [ver, setVer] = useState(false)
  const titulo = propia ? 'Tu ganancia' : 'Ganancia del coordinador'
  const avance = g.alFinal > 0 ? g.comision / g.alFinal : 0
  const meta = `${soles(g.alFinal)} al ${fechaCorta(r.fin)} si todos cumplen`
  return (
    <section className="ganancia tarjeta">
      <Titulo de="ganancia">{titulo}</Titulo>
      <Tacometro valor={avance} cortes={[0, .25, .5, .75, 1]} marcas={[{ en: .25, texto: '25%' }, { en: .5, texto: '50%' }, { en: .75, texto: '75%' }]}
        texto={`${titulo}: ${soles(g.comision)} hasta hoy, de ${meta}`}>
        <strong><Cifra monto={g.comision} /></strong>
        <span>hasta hoy</span>
      </Tacometro>
      <p className="g-meta">Llegará a <strong>{soles(g.alFinal)}</strong> el {fechaCorta(r.fin)} si todos cumplen</p>
      <Detalle g={g} r={r} mes={mes} />
      <button type="button" className="g-franja" onClick={() => setVer(true)}>
        <span>{titulo} hasta hoy<small>{meta}</small></span>
        <strong>{soles(g.comision)}</strong>
      </button>
      {ver && <Hoja titulo={titulo} cerrar={() => setVer(false)}>
        <p className="g-total">{soles(g.comision)}</p>
        <p className="nota">Llegará a {meta}.</p>
        <Detalle g={g} r={r} mes={mes} />
      </Hoja>}
    </section>
  )
}
