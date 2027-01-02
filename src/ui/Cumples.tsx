import { useState } from 'react'
import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import { cumplesDe, pagadoCumple } from '../dominio/fondos'
import type { Persona } from '../dominio/tipos'
import { Inicial } from './Adornos'
import { Cabecera, Formulario, Hoja, useDatos } from './comunes'
import { Anular, type Todo } from './Cuentas'
import { MesesCumple, PanelSorteo } from './Sorteo'

type Parte = 'todos' | 'sorteo'

/** Los cumpleaños del año y, en su propia parte, los meses repetidos y el sorteo. */
export function Cumples(t: Todo) {
  const [parte, setParte] = useState<Parte>('todos')
  const [abierto, setAbierto] = useState<string>()
  // Mientras se sortea, la lista de atrás no adelanta el resultado.
  const [antes, setAntes] = useState<Persona[]>()
  const personas = antes ?? t.filas.map((f) => f.p)
  const lista = cumplesDe(t.reglas, personas)
  const activos = t.filas.filter((f) => f.p.activo)
  const sin = activos.filter((f) => !f.p.cumple)
  const c = lista.find((x) => x.codigo === abierto)
  const festejado = c && activos.find((f) => f.p.codigos[0] === c.codigo)!.p
  const reunido = c ? pagadoCumple(t.depositos, c.codigo, t.salidas) : 0
  const entregasDe = (clave?: string) => t.salidas.filter((s) => s.clave === clave && s.tipo === 'cumple' && s.estado === 'vigente')
  const entregado = (clave?: string) => entregasDe(clave).reduce((s, x) => s + x.monto, 0)
  const entregas = entregasDe(festejado?.clave)
  const porEntregar = reunido - entregado(festejado?.clave)
  const deRetirados = (codigo: string) =>
    pagadoCumple(t.depositos, codigo, t.salidas) - pagadoCumple(t.depositos.filter((d) => activos.some((f) => f.p.clave === d.clave)), codigo)
  const aviso = sin.length > 0 && <p className="alerta">Falta la fecha de cumpleaños de {sin.map((f) => f.p.nombre).join(', ')}. Complétala en Personas{parte === 'sorteo' && ' antes de sortear'}.</p>
  return (
    <>
      <Cabecera titulo="Cumpleaños" texto={`Cada persona pone ${soles(t.reglas.cumple)}; el cumpleañero no pone`} />
      <div className="opciones deslizar">
        <button aria-pressed={parte === 'todos'} onClick={() => setParte('todos')}>Todos</button>
        <button aria-pressed={parte === 'sorteo'} onClick={() => setParte('sorteo')}>Repetidos y sorteo</button>
      </div>
      {parte === 'sorteo' ? (
        <section className="tarjeta">{aviso}<PanelSorteo sesion={t.sesion} reglas={t.reglas} personas={personas} salidas={t.salidas} hoy={t.hoy} alSortear={(si) => setAntes(si ? personas : undefined)} /></section>
      ) : <section className="tarjeta">
      {aviso}
      <MesesCumple reglas={t.reglas} personas={personas} salidas={t.salidas} hoy={t.hoy} />
      <ul className="lista">{lista.map((x) => {
        const p = activos.find((f) => f.p.codigos[0] === x.codigo)!.p
        const junto = pagadoCumple(t.depositos, x.codigo, t.salidas)
        const dado = entregado(p.clave)
        return (
          <li key={x.codigo}><button className="fila" onClick={() => setAbierto(x.codigo)}>
            <Inicial nombre={x.nombre} clave={p.clave} /><span className="fila-texto"><strong>{x.nombre}</strong><small>{fechaCorta(x.fecha)}{x.sorteo && ', por sorteo'}</small></span>
            <span className="fila-fin"><strong>{soles(junto)}</strong><small>{dado > 0 ? (junto > dado ? `Falta entregar ${soles(junto - dado)}` : 'Entregado') : `de ${soles(t.reglas.cumple * (activos.length - 1) + deRetirados(x.codigo))}`}</small></span>
          </button></li>
        )
      })}</ul>
      {c && festejado && (
        <Hoja titulo={`Cumpleaños de ${c.nombre}`} cerrar={() => setAbierto(undefined)}>
          <p>{fechaCorta(c.fecha).replace(/\.$/, '')}. Reunido: <strong>{soles(reunido)}</strong></p>
          <ul className="simple">{activos.filter((f) => f.p.clave !== festejado.clave).map((f) => {
            const puso = pagadoCumple(t.depositos.filter((d) => d.clave === f.p.clave), c.codigo)
            return <li key={f.p.clave}><span>{f.p.nombre}</span><span className={puso >= t.reglas.cumple ? '' : 'debe'}>{puso >= t.reglas.cumple ? `Puso ${soles(puso)}` : `Falta ${soles(t.reglas.cumple - puso)}`}</span></li>
          })}
            {deRetirados(c.codigo) > 0 && <li><span>De quienes se retiraron</span><span>{soles(deRetirados(c.codigo))}</span></li>}</ul>
          {entregas.map((x) => <div key={x.id}><p className="nota">Entregaste {soles(x.monto)} el {fechaCorta(x.fecha)}.</p><Anular sesion={t.sesion} p={festejado} x={x} listo={() => setAbierto(undefined)} /></div>)}
          {(entregas.length === 0 || porEntregar > 0) && <Entregar {...t} p={festejado} reunido={porEntregar} listo={() => setAbierto(undefined)} />}
        </Hoja>
      )}
      </section>}
    </>
  )
}

function Entregar({ sesion, p, reunido, listo, hoy }: Todo & { p: Persona; reunido: number; listo: () => void }) {
  const datos = useDatos()
  return (
    <Formulario boton={`Entregar ${soles(reunido)}`} enviando="Registrando…" bloqueado={reunido === 0} enviar={async () => {
      await datos.registrarSalida(sesion, p, { tipo: 'cumple', fecha: hoy, monto: reunido, interes: 0, vence: hoy })
      listo()
    }}>
      <p className="nota">Marca la entrega cuando ya le diste el dinero.</p>
    </Formulario>
  )
}
