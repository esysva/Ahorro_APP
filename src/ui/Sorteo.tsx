import { useEffect, useState } from 'react'
import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import { repartoCumples, sortearCumples, type Turno } from '../dominio/fondos'
import type { Persona, Reglas, Salida, Sesion } from '../dominio/tipos'
import { textoSorteo } from '../datos/textos'
import { mesTexto } from './dibujo'
import { Formulario, Hoja, useDatos } from './comunes'

const mesLargo = (mes: string) => mesTexto(mes).toLowerCase()
const primero = (nombre: string) => nombre.split(' ')[0]
const lista = (xs: string[]) => xs.join(', ').replace(/, ([^,]*)$/, ' y $1')

interface Datos { sesion: Sesion; reglas: Reglas; personas: Persona[]; salidas: Salida[]; hoy: string }

/** El año de un vistazo: quién recibe en cada mes, cuáles están vacíos, y el sorteo para llenarlos. */
export function MesesCumple({ alSortear, ...d }: Datos & { alSortear: (enCurso: boolean) => void }) {
  const [hoja, setHoja] = useState<'sorteo' | 'deshacer'>()
  const datos = useDatos()
  const reparto = repartoCumples(d.reglas, d.personas, d.salidas, d.hoy)
  const sobran = reparto.repetidos.reduce((t, x) => t + x.salen, 0)
  const caben = Math.min(sobran, reparto.vacios.length)
  const cerrar = () => { setHoja(undefined); alSortear(false) }
  return (
    <>
      <ol className="anio-cumples">{reparto.meses.map(({ mes, cumples }) => (
        <li key={mes} className={cumples.length === 0 ? 'vacio-mes' : cumples.length > 1 ? 'junto-mes' : ''}>
          <b>{mesLargo(mes).slice(0, 3)}</b>
          <span>{cumples.length === 0 ? 'Vacío' : cumples.map((c) => primero(c.nombre)).join(', ')}</span>
        </li>
      ))}</ol>
      {caben > 0 && (
        <div className="debo">
          <p>Hay meses con más de un cumpleaños y meses vacíos.<small>El sorteo pasa {caben} a {caben === 1 ? 'un mes vacío' : 'meses vacíos'}.</small></p>
          <button type="button" className="boton" onClick={() => setHoja('sorteo')}>Hacer el sorteo</button>
        </div>
      )}
      {reparto.sorteados.length > 0 && <p className="nota">Por sorteo: {reparto.sorteados.map((c) => `${primero(c.nombre)} recibe en ${mesLargo(c.fecha.slice(0, 7))}`).join(', ')}.{' '}
        {reparto.sePuedeDeshacer && <button type="button" className="enlace" onClick={() => setHoja('deshacer')}>Deshacer el sorteo</button>}</p>}
      {hoja === 'sorteo' && <Hoja titulo="Sorteo de cumpleaños" cerrar={cerrar}><Sorteo {...d} empezar={() => alSortear(true)} cerrar={cerrar} /></Hoja>}
      {hoja === 'deshacer' && (
        <Hoja titulo="Deshacer el sorteo" cerrar={cerrar}>
          <Formulario boton="Deshacer el sorteo" enviando="Guardando…" clase="boton peligro" enviar={async () => {
            await datos.guardarTurnos(d.sesion, reparto.sorteados.map((c) => ({ clave: c.clave, turno: '' })), 'Deshizo el sorteo de cumpleaños')
            cerrar()
          }}>
            <p>{lista(reparto.sorteados.map((c) => primero(c.nombre)))} {reparto.sorteados.length === 1 ? 'vuelve' : 'vuelven'} al mes de su cumpleaños. Lo que ya se puso no se pierde. Queda anotado en Actividad.</p>
          </Formulario>
        </Hoja>
      )}
    </>
  )
}

function Sorteo({ empezar, cerrar, ...d }: Datos & { empezar: () => void; cerrar: () => void }) {
  const datos = useDatos()
  // Lo que había antes de sortear: al guardar, los datos cambian y esta hoja sigue abierta.
  const [reparto] = useState(() => repartoCumples(d.reglas, d.personas, d.salidas, d.hoy))
  const [turnos, setTurnos] = useState<Turno[]>()
  const [vistos, setVistos] = useState(0)
  const [giro, setGiro] = useState(0)
  const nombres = reparto.repetidos.flatMap((x) => x.candidatos.map((c) => primero(c.nombre)))
  const total = turnos?.length ?? 0
  const girando = !!turnos && vistos < total

  useEffect(() => {
    if (!girando) return
    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
    const gira = quieto ? undefined : setInterval(() => setGiro((g) => g + 1), 90)
    const sale = setTimeout(() => { navigator.vibrate?.(40); setVistos((v) => v + 1) }, quieto ? 0 : 1900)
    return () => { clearInterval(gira); clearTimeout(sale) }
  }, [girando, vistos])

  if (!turnos) return (
    <Formulario boton="Sortear ahora" enviando="Sorteando…" enviar={async () => {
      const salio = sortearCumples(reparto, (n) => {
        // Sin el sesgo de «módulo»: todos tienen la misma probabilidad.
        const tope = Math.floor(2 ** 32 / n) * n
        let x: number
        do [x] = crypto.getRandomValues(new Uint32Array(1)); while (x >= tope)
        return x % n
      })
      empezar()
      try {
        // Se guarda antes de mostrarlo: nadie puede repetirlo hasta que salga otro.
        await datos.guardarTurnos(d.sesion, salio, textoSorteo(salio))
      } catch (e) {
        cerrar()
        throw e
      }
      setTurnos(salio)
    }}>
      <p>Para que no se junten, en cada uno de estos meses se queda una persona y las demás pasan a un mes vacío. La suerte decide quién y a qué mes.</p>
      <dl className="datos">
        {reparto.repetidos.map((x) => <div key={x.mes}><dt>{mesTexto(x.mes)}</dt><dd>{lista(x.candidatos.map((c) => primero(c.nombre)))}</dd></div>)}
        <div><dt>Meses vacíos</dt><dd>{lista(reparto.vacios.map(mesLargo))}</dd></div>
      </dl>
      <p className="nota">Se guarda apenas sale y queda anotado en Actividad. Hazlo con el grupo mirando.</p>
    </Formulario>
  )

  const mensaje = `Sorteo de cumpleaños, ${d.reglas.nombre} ESYSVA:\n${turnos.map((t) => `${mesTexto(t.fecha.slice(0, 7))}: ${t.nombre}, ${fechaCorta(t.fecha)}`).join('\n')}\nCada uno pone ${soles(d.reglas.cumple)} para esa fecha.`
  return (
    <>
      <ol className="sorteo" aria-live="polite">{turnos.map((t, i) => (
        <li key={t.clave} className={i < vistos ? 'salio' : i === vistos ? 'gira' : ''}>
          <span>{mesLargo(t.fecha.slice(0, 7))}</span>
          <strong aria-hidden={i >= vistos}>{i < vistos ? t.nombre : i === vistos ? nombres[giro % nombres.length] : '?'}</strong>
          <small>{i < vistos ? `Recibe el ${fechaCorta(t.fecha)}` : ' '}</small>
        </li>
      ))}</ol>
      {!girando && <div className="acciones">
        <a className="boton" target="_blank" rel="noreferrer" href={`https://wa.me/?text=${encodeURIComponent(mensaje)}`}>Enviar al grupo</a>
        <button type="button" className="boton secundario" onClick={cerrar}>Listo</button>
      </div>}
    </>
  )
}
