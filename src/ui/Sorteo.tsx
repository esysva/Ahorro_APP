import { useEffect, useRef, useState } from 'react'
import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import { repartoCumples, rondasDe, sortearCumples, type Turno } from '../dominio/fondos'
import type { Persona, Reglas, Salida, Sesion } from '../dominio/tipos'
import { textoSorteo } from '../datos/textos'
import { mesTexto } from './dibujo'
import { Formulario, Hoja, mensajeError, useDatos } from './comunes'
import { ALTO, ANCHO, correrRuleta, formatoVideo, type Escena } from './ruleta'

const mesLargo = (mes: string) => mesTexto(mes).toLowerCase()
const primero = (nombre: string) => nombre.split(' ')[0]
const lista = (xs: string[]) => xs.join(', ').replace(/, ([^,]*)$/, ' y $1')

const mensajeSorteo = (r: Reglas, turnos: Pick<Turno, 'nombre' | 'fecha'>[]) => [
  `*Sorteo de cumpleaños, ${r.nombre} ESYSVA*`,
  `Ya se hizo el sorteo. ${turnos.length === 1 ? 'Esta persona pasa a un mes que estaba vacío y recibe' : 'Estas personas pasan a un mes que estaba vacío y reciben'} su regalo de cumpleaños en ${turnos.length === 1 ? 'esta fecha' : 'estas fechas'}:`,
  turnos.map((t) => `• ${mesTexto(t.fecha.slice(0, 7))}: *${t.nombre}*, ${fechaCorta(t.fecha)}`).join('\n'),
  `Los demás reciben en la fecha de su cumpleaños. Cada persona pone ${soles(r.cumple)} por cada cumpleaños; el cumpleañero no pone.`,
].join('\n\n')
const enlaceSorteo = (r: Reglas, turnos: Pick<Turno, 'nombre' | 'fecha'>[]) => `https://wa.me/?text=${encodeURIComponent(mensajeSorteo(r, turnos))}`

/** Sin el sesgo de «módulo»: todos tienen la misma probabilidad. */
function azar(n: number): number {
  const tope = Math.floor(2 ** 32 / n) * n
  let x: number
  do [x] = crypto.getRandomValues(new Uint32Array(1)); while (x >= tope)
  return x % n
}
/** El navegador solo deja sonar si se crea al tocar un botón. */
const crearAudio = () => { try { const a = new AudioContext(); void a.resume(); return a } catch { return undefined } }

interface Datos { sesion: Sesion; reglas: Reglas; personas: Persona[]; salidas: Salida[]; hoy: string }

/** El año de un vistazo: quién recibe en cada mes y cuáles están vacíos. */
export function MesesCumple(d: Omit<Datos, 'sesion'>) {
  return (
    <ol className="anio-cumples">{repartoCumples(d.reglas, d.personas, d.salidas, d.hoy).meses.map(({ mes, cumples }) => (
      <li key={mes} className={cumples.length === 0 ? 'vacio-mes' : cumples.length > 1 ? 'junto-mes' : ''}>
        <b>{mesLargo(mes).slice(0, 3)}</b>
        <span>{cumples.length === 0 ? 'Vacío' : cumples.map((c) => primero(c.nombre)).join(', ')}</span>
      </li>
    ))}</ol>
  )
}

/** Quiénes se repiten, qué meses están vacíos, el sorteo y su resultado. */
export function PanelSorteo({ alSortear, ...d }: Datos & { alSortear: (enCurso: boolean) => void }) {
  const [hoja, setHoja] = useState<'sorteo' | 'deshacer' | 'video'>()
  const datos = useDatos()
  const reparto = repartoCumples(d.reglas, d.personas, d.salidas, d.hoy)
  const juntos = reparto.meses.filter((m) => m.cumples.length > 1)
  const sobran = reparto.repetidos.reduce((t, x) => t + x.salen, 0)
  const caben = Math.min(sobran, reparto.vacios.length)
  const cerrar = () => { setHoja(undefined); alSortear(false) }
  // Cómo estaba antes del sorteo, para volver a grabarlo con el mismo resultado
  const sinSorteo = repartoCumples(d.reglas, d.personas.map((p) => (p.turno ? { ...p, turno: '' } : p)), d.salidas, d.hoy)
  const hecho = rondasDe(sinSorteo, reparto.sorteados.map((c) => ({ clave: c.clave, nombre: c.nombre, fecha: c.fecha, turno: c.fecha.slice(5) })))
  return (
    <>
      <div className="debo">
        {caben > 0 ? <>
          <p><b>{caben === 1 ? '1 persona pasa' : `${caben} personas pasan`} a {caben === 1 ? 'un mes vacío' : 'meses vacíos'}</b><small>{sobran > caben ? `Sobran ${sobran}, pero solo hay ${caben === 1 ? 'un mes vacío' : `${caben} meses vacíos`}: ${sobran - caben === 1 ? 'una se queda' : `${sobran - caben} se quedan`} en su mes.` : 'La suerte decide quién y a qué mes.'}</small></p>
          <button type="button" className="boton" onClick={() => setHoja('sorteo')}>Hacer el sorteo</button>
        </> : <p><b>{reparto.sorteados.length > 0 ? 'El sorteo ya está hecho' : 'No hace falta sortear'}</b><small>{juntos.length === 0 ? 'Ningún mes se repite.' : sobran === 0 ? 'Los meses que se repiten ya no se pueden mover.' : 'No quedan meses vacíos por delante.'}</small></p>}
      </div>
      {reparto.sorteados.length > 0 && <>
        <h3>Resultado del sorteo</h3>
        <ul className="simple">{reparto.sorteados.map((c) => {
          const suyo = d.personas.find((p) => p.clave === c.clave)!.cumple
          return <li key={c.clave}><span>{c.nombre}<small>Su cumpleaños es el {fechaCorta(`${c.fecha.slice(0, 4)}-${suyo}`)}</small></span><strong>Recibe el {fechaCorta(c.fecha)}</strong></li>
        })}</ul>
        <div className="acciones">
          {hecho.length > 0 && <button type="button" className="boton" onClick={() => setHoja('video')}>Video de la ruleta</button>}
          <a className={`boton ${hecho.length > 0 ? 'secundario' : ''}`} target="_blank" rel="noreferrer" href={enlaceSorteo(d.reglas, reparto.sorteados)}>Enviar el mensaje</a>
          {reparto.sePuedeDeshacer && <button type="button" className="boton secundario" onClick={() => setHoja('deshacer')}>Deshacer el sorteo</button>}
        </div>
      </>}
      {juntos.length > 0 && <>
        <h3>Se repiten</h3>
        <ul className="repiten">{juntos.map(({ mes, cumples }) => (
          <li key={mes}>
            <b>{mesTexto(mes).split(' ')[0]}<small>{cumples.length} personas</small></b>
            <span>{cumples.map((c) => <i key={c.clave}>{c.nombre}<small>{fechaCorta(c.fecha)}{c.sorteo && ', por sorteo'}</small></i>)}</span>
          </li>
        ))}</ul>
      </>}
      <h3>Meses vacíos</h3>
      <p className="nota">{reparto.vacios.length > 0 ? `${lista(reparto.vacios.map((m, i) => i === 0 ? mesTexto(m) : mesLargo(m)))}.` : 'Ninguno por delante.'}</p>
      {hoja === 'sorteo' && <Hoja titulo="Sorteo de cumpleaños" cerrar={cerrar}><Sorteo {...d} empezar={() => alSortear(true)} cerrar={cerrar} /></Hoja>}
      {hoja === 'video' && <Hoja titulo="Video del sorteo" cerrar={cerrar}><Repetir escena={{ reglas: d.reglas, rondas: hecho, ensayo: false }} cerrar={cerrar} /></Hoja>}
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
  const [gira, setGira] = useState<{ escena: Escena; audio?: AudioContext }>()
  const mostrar = (turnos: Turno[], ensayo: boolean, audio?: AudioContext) => setGira({ escena: { reglas: d.reglas, rondas: rondasDe(reparto, turnos), ensayo }, audio })

  if (gira) return <Ruleta {...gira} cerrar={gira.escena.ensayo ? () => setGira(undefined) : cerrar} />
  return (
    <>
      <Formulario boton="Sortear ahora" enviando="Sorteando…" enviar={async () => {
        const audio = crearAudio()
        const salio = sortearCumples(reparto, azar)
        empezar()
        try {
          // Se guarda antes de mostrarlo: nadie puede repetirlo hasta que salga otro.
          await datos.guardarTurnos(d.sesion, salio, textoSorteo(salio))
        } catch (e) {
          void audio?.close()
          cerrar()
          throw e
        }
        mostrar(salio, false, audio)
      }}>
        <p>La ruleta gira una vez por cada mes vacío y dice quién pasa a ese mes. Todos los nombres que están en ella tienen la misma suerte.</p>
        <dl className="datos">
          {reparto.repetidos.map((x) => <div key={x.mes}><dt>{mesTexto(x.mes)}</dt><dd>{lista(x.candidatos.map((c) => primero(c.nombre)))}</dd></div>)}
          <div><dt>Meses vacíos</dt><dd>{lista(reparto.vacios.map(mesLargo))}</dd></div>
        </dl>
        <p className="nota">Se graba en video para enviarlo al grupo. El resultado se guarda al tocar «Sortear ahora» y queda anotado en Actividad.</p>
        <AvisoFormato />
      </Formulario>
      <button type="button" className="enlace" onClick={() => mostrar(sortearCumples(reparto, azar), true, crearAudio())}>Hacer un ensayo primero, sin guardar nada</button>
    </>
  )
}

function AvisoFormato() {
  const f = formatoVideo()
  if (f?.sirve) return null
  return <p className="alerta">{f ? 'Este navegador graba en un formato que WhatsApp puede no abrir. Hazlo desde Chrome o Safari actualizado.' : 'Este navegador no puede grabar el video. Hazlo desde Chrome o Safari actualizado.'}</p>
}

/** Volver a girar un sorteo ya hecho, con el mismo resultado. */
function Repetir({ escena, cerrar }: { escena: Escena; cerrar: () => void }) {
  const [audio, setAudio] = useState<{ de?: AudioContext }>()
  if (audio) return <Ruleta escena={escena} audio={audio.de} cerrar={cerrar} />
  return (
    <>
      <p>La ruleta vuelve a girar y se graba. <strong>No se sortea otra vez</strong>: sale el mismo resultado que ya está guardado.</p>
      <AvisoFormato />
      <button type="button" className="boton" onClick={() => setAudio({ de: crearAudio() })}>Grabar el video</button>
    </>
  )
}

/** La ruleta girando y, al terminar, el video listo para el grupo. */
function Ruleta({ escena, audio, cerrar }: { escena: Escena; audio?: AudioContext; cerrar: () => void }) {
  const hoja = useRef<HTMLCanvasElement>(null)
  const [salieron, setSalieron] = useState(0)
  const [fin, setFin] = useState<{ archivo?: File; url?: string }>()
  const [error, setError] = useState('')
  const [primera] = useState(escena)
  const turnos = primera.rondas.map((r) => r.turno)

  useEffect(() => {
    const corte = new AbortController()
    let url: string | undefined
    setSalieron(0)
    correrRuleta(hoja.current!, primera, audio, corte.signal, setSalieron).then((archivo) => {
      if (corte.signal.aborted) return
      void audio?.close()
      url = archivo && URL.createObjectURL(archivo)
      setFin({ archivo, url })
    }, (e) => { if (!corte.signal.aborted) { setError(mensajeError(e)); setFin({}) } })
    return () => { corte.abort(); if (url) URL.revokeObjectURL(url) }
  }, [primera, audio])

  const archivo = fin?.archivo
  const puede = !!archivo && !!navigator.canShare?.({ files: [archivo] })
  async function compartir() {
    try {
      await navigator.share({ files: [archivo!], text: primera.ensayo ? 'Ensayo del sorteo, no vale' : mensajeSorteo(primera.reglas, turnos) })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('No se pudo abrir el menú de compartir. Descarga el video y envíalo.')
    }
  }
  const ultimo = turnos[salieron - 1]
  return (
    <div className="ruleta">
      {fin?.url ? <video src={fin.url} controls playsInline aria-label="Video del sorteo" /> : <canvas ref={hoja} width={ANCHO} height={ALTO} role="img" aria-label="Ruleta del sorteo de cumpleaños" />}
      <p className="solo-lector" role="status">{ultimo && `${ultimo.nombre} recibe el ${fechaCorta(ultimo.fecha)}`}</p>
      {error && <p className="error" role="alert">{error}</p>}
      {!fin ? <p className="nota">Se está grabando. No cierres ni cambies de app hasta que termine.</p> : <>
        {primera.ensayo && <p className="alerta">Fue un ensayo: no se guardó nada y el video lo dice.</p>}
        <p className="nota">{!archivo ? 'No se pudo grabar el video en este navegador. Prueba desde Chrome o Safari actualizado.' : puede ? <>Toca «Compartir video», elige WhatsApp y luego <strong>{primera.reglas.grupo?.nombre || 'el grupo'}</strong>.</> : <>Descárgalo y adjúntalo en <strong>{primera.reglas.grupo?.nombre || 'el grupo'}</strong>.</>}</p>
        {archivo && !primera.ensayo && <p className="nota">WhatsApp a veces manda el video sin el mensaje. Si pasa, toca «Enviar el mensaje».</p>}
        <div className="acciones">
          {puede && <button type="button" className="boton" onClick={() => void compartir()}>Compartir video</button>}
          {!primera.ensayo && <a className="boton secundario" target="_blank" rel="noreferrer" href={enlaceSorteo(primera.reglas, turnos)}>Enviar el mensaje</a>}
          {archivo && <a className={`boton ${puede ? 'secundario' : ''}`} href={fin.url} download={archivo.name}>Descargar</a>}
          <button type="button" className="boton secundario" onClick={cerrar}>{primera.ensayo ? 'Volver' : 'Listo'}</button>
        </div>
      </>}
    </div>
  )
}
