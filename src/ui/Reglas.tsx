import { useState, type ReactNode } from 'react'
import { soles } from '../dominio/dinero'
import { fechaCorta, hoyLima, sumarDias } from '../dominio/fechas'
import { CUOTAS_CORTAS, DIAS_TOLERANCIA, interesDe, maxCuotas, mesesDe, mesesDespues, prestaDesde, tasaDe, unMesDespues } from '../dominio/fondos'
import { tramos } from './Simulador'
import { diasTotales } from '../dominio/dinero'
import type { Reglas } from '../dominio/tipos'
import { Icono, type NombreIcono } from './Adornos'

const corta = (f: string) => fechaCorta(f).replace(/\.$/, '')

const Regla = ({ de, tono, titulo, corto, children }: { de: NombreIcono; tono: string; titulo: string; corto: ReactNode; children: ReactNode }) => (
  <section className={`regla t-${tono}`}>
    <header><span><Icono de={de} /></span><h3>{titulo}</h3></header>
    <p className="regla-corto">{corto}</p>
    {children}
  </section>
)

/** Un préstamo contado como línea de tiempo, con el monto que la persona elija. */
function Prestamo({ r, tope }: { r: Reglas; tope?: number }) {
  const [monto, setMonto] = useState(20000)
  const hoy = hoyLima()
  const interes = interesDe(monto, r.interesPct)
  const total = monto + interes
  const recargo = Math.round((total * interes) / monto)
  const vence = unMesDespues(hoy)
  return (
    <Regla de="prestamo" tono="verde" titulo="¿Cómo funciona un préstamo?" corto={<>Lo devuelves en una o en varias cuotas al mes. El interés se cobra una sola vez: desde <b>{r.interesPct}%</b>.</>}>
      <ul className="tramos">{tramos(r).map(([n, pct]) => <li key={n}>{n}<b>{pct}%</b></li>)}</ul>
      <p className="regla-nota">La última cuota vence antes de que termine el ahorro: si lo pides el {corta(prestaDesde(r))}, son hasta {maxCuotas(r, prestaDesde(r))} cuotas. Este es un ejemplo en una cuota:</p>
      <div className="opciones" role="group" aria-label="Ejemplo de préstamo">
        {[10000, 20000, 50000].map((m) => <button type="button" key={m} aria-pressed={m === monto} onClick={() => setMonto(m)}>{soles(m)}</button>)}
      </div>
      <ol className="tiempo">
        <li><span>Hoy<small>Lo recibes</small></span><b>{soles(monto)}</b></li>
        <li className="bien"><span>Hasta el {corta(vence)}<small>Devuelves con el interés</small></span><b>{soles(total)}</b></li>
        <li className="bien"><span>Hasta el {corta(sumarDias(vence, DIAS_TOLERANCIA))}<small>{DIAS_TOLERANCIA} días de tolerancia, sin recargo</small></span><b>{soles(total)}</b></li>
        <li className="tarde"><span>Después<small>Se suma una sola vez otro {r.interesPct}% de lo que falte</small></span><b>{soles(total + recargo)}</b></li>
        <li className="mal"><span>Desde el {corta(mesesDespues(hoy, 2))}<small>Si pasa un mes del vencimiento sin pagar, sales del grupo</small></span></li>
      </ol>
      <p className="regla-nota">En varias cuotas es igual con cada una: {DIAS_TOLERANCIA} días de tolerancia, el recargo una sola vez sobre lo que falte de esa cuota, y un mes como máximo de atraso.</p>
      <p className="regla-nota">Se puede pedir desde el {corta(prestaDesde(r))}, si no debes nada, hasta el <b>{r.prestamoPct}%</b> de lo que aportaste. Si tuviste mora y ya la pagaste, no hay problema.{tope !== undefined && tope > 0 && <> Hoy, tú puedes pedir hasta <b>{soles(tope)}</b>.</>}</p>
      <p className="regla-nota"><b>Préstamo extraordinario:</b> se puede pedir antes, desde el {corta(prestaDesde(r, true))}, con <b>{r.extraPct}%</b> de interés como mínimo; desde {CUOTAS_CORTAS + 1} cuotas, {tasaDe(r, true, CUOTAS_CORTAS + 1)}%. El coordinador te hace el desembolso y sube el voucher. El tope y los plazos son los mismos.</p>
      <p className="regla-nota"><b>Préstamo especial:</b> si debes algo, puedes pedir uno que primero cubra toda tu deuda, y te entregan lo que sobre. Ya no se puede si pasaste más de un mes sin aportar o con una cuota vencida.</p>
    </Regla>
  )
}

/**
 * Las reglas del ahorro, una pregunta por tarjeta y con ejemplos hechos con los montos vigentes.
 * Con `codigos`, los montos por día son los de esa persona.
 */
export function Reglamento({ r, codigos = 1, tope, canastas, participantes, guia }: {
  r: Reglas; codigos?: number; tope?: number; canastas: number; participantes?: number; guia?: () => void
}) {
  const dia = r.cuotaDia * codigos
  const mora = r.moraDia * codigos
  const meses = mesesDe(r).length
  const ejemplo = 50000
  const queda = Math.round((ejemplo * r.comisionPct) / 100)
  const varios = codigos > 1
  return (
    <div className="reglas">
      <dl className="reglas-resumen">
        <div><dt>Pones</dt><dd>{soles(dia)}</dd><dd>cada día{varios && `, por tus ${codigos} códigos`}</dd></div>
        <div><dt>Durante</dt><dd>{meses} meses</dd><dd>del {corta(r.inicio)} al {corta(r.fin)}</dd></div>
        <div><dt>Al final</dt><dd>Se reparte</dd><dd>con lo que ganó el grupo</dd></div>
      </dl>
      <div className="reglas-lista">
        <div>
        <Regla de="cartilla" tono="azul" titulo="¿Cuánto pongo?" corto={<><b>{soles(dia)}</b> por día. Puedes adelantar los días que quieras.</>}>
          <ul className="cuadros">
            <li><b>{soles(dia)}</b>1 día</li><li><b>{soles(dia * 7)}</b>1 semana</li><li><b>{soles(dia * 30)}</b>30 días</li><li><b>{soles(dia * diasTotales(r))}</b>todo el ahorro</li>
          </ul>
        </Regla>
        <Regla de="alerta" tono="rojo" titulo="¿Y si me atraso?" corto={r.corte === 'diario'
          ? <>El día vence a la medianoche. Después se suman <b>{soles(mora)}</b> de mora por cada día.</>
          : <>La semana vence el domingo. Después se suman <b>{soles(mora)}</b> de mora por cada día.</>}>
          <ul className="cuadros">
            <li className="bien"><b>{soles(dia)}</b>a tiempo</li>{[1, 3, 7].map((n) => <li key={n}><b>{soles((dia + mora) * n)}</b>{n === 1 ? '1 día tarde' : `${n} días tarde`}</li>)}
          </ul>
          <p className="regla-nota">Estos montos ya incluyen el aporte. Si te atrasas más de un mes, el coordinador puede retirarte.</p>
        </Regla>
        <Regla de="cumple" tono="violeta" titulo="¿Qué hago en un cumpleaños?" corto={<>Todos ponen <b>{soles(r.cumple)}</b> para quien cumple años.</>}>
          <p className="regla-nota">En el tuyo no pones: recibes. Si en un mes se juntan varios, un sorteo pasa a algunos a un mes vacío.{participantes !== undefined && participantes > 1 && <> Si los demás ponen, son <b>{soles(r.cumple * (participantes - 1))}</b>.</>}</p>
        </Regla>
        {canastas > 0 && <Regla de="canasta" tono="ambar" titulo="¿Cómo pago la canasta?" corto={<>Desde <b>{soles(r.canastaMes)}</b> al mes por cada canasta. Tú eliges cuánto.</>}>
          <p className="regla-nota">Puedes poner más del mínimo y cambiar el monto cada mes. No lleva mora y va aparte de tu ahorro.</p>
        </Regla>}
        </div>
        <div>
        <Prestamo r={r} tope={tope} />
        <Regla de="ganancia" tono="dorado" titulo="¿Cuánto recibo al final?" corto="Lo que aportaste y tu parte de lo que ganó el grupo.">
          <ol className="suma">
            <li><b>Se junta todo</b>Aportes, moras e intereses</li>
            <li><b>Se descuenta el {r.comisionPct}% de los aportes</b>Es la comisión, una sola vez. Las moras y los intereses no pagan</li>
            <li><b>Se reparte</b>En partes iguales por código</li>
          </ol>
          <p className="regla-nota">Si debes algo, se descuenta de tu parte.</p>
        </Regla>
        <Regla de="salir" tono="gris" titulo="¿Y si me retiro antes?" corto={<>Recibes tus aportes menos el <b>{r.comisionPct}%</b>, sin ganancias.</>}>
          <ul className="cuadros tres">
            <li><b>{soles(ejemplo)}</b>aportaste</li><li><b>− {soles(queda)}</b>queda en el grupo</li><li className="bien"><b>{soles(ejemplo - queda)}</b>recibes</li>
          </ul>
          <p className="regla-nota">La mora que pagaste no se devuelve. Si debes algo, también se descuenta.</p>
        </Regla>
        </div>
      </div>
      <h3>Otras preguntas</h3>
      <div className="dudas">
        <details><summary>¿Cuándo suma mi pago?</summary><p>Cuando el coordinador aprueba tu comprobante. Cuenta el día en que pagaste, no el día en que lo aprueban.</p></details>
        <details><summary>¿Qué es un código?</summary><p>Es una participación. Se puede tener de 1 a 4. Con 2 códigos pones {soles(r.cuotaDia * 2)} al día y recibes dos partes al final.</p></details>
        <details><summary>¿Quién ve mi cuenta?</summary><p>Tú y quienes administran el ahorro. Tus compañeros solo ven tu nombre, tus códigos y tu cumpleaños.</p></details>
        <details><summary>¿Y si entré tarde o tengo un permiso?</summary><p>El coordinador te da una fecha para igualarte. Hasta ese día pagas los días que faltan sin mora.</p></details>
      </div>
      {guia && <button type="button" className="boton secundario" onClick={guia}>Ver cómo se usa la app</button>}
    </div>
  )
}
