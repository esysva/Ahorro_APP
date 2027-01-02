import { useState } from 'react'
import { BASE } from '../rutas'
import { Icono } from './Adornos'
import { mensajeError } from './comunes'

interface Video { id: string; titulo: string; para: string; mensaje: string }
const VIDEOS: { grupo: string; videos: Video[] }[] = [
  { grupo: 'Para los participantes', videos: [
    { id: 'participante-celular', titulo: 'Desde el celular', para: 'Entrar, enviar un pago, cartilla, préstamos, canasta y cumpleaños', mensaje: 'Cómo usar la app del ahorro desde tu celular' },
    { id: 'participante-web', titulo: 'Desde la computadora', para: 'Lo mismo, en la pantalla de una computadora', mensaje: 'Cómo usar la app del ahorro desde tu computadora' },
  ] },
  { grupo: 'Para el coordinador', videos: [
    { id: 'coordinador-celular', titulo: 'Desde el celular', para: 'Aprobar pagos, avisar a quien debe, personas, préstamos y cuentas', mensaje: 'Guía del coordinador del ahorro, desde el celular' },
    { id: 'coordinador-web', titulo: 'Desde la computadora', para: 'Lo mismo, en la pantalla de una computadora', mensaje: 'Guía del coordinador del ahorro, desde la computadora' },
  ] },
]
const ruta = (v: Video) => `${BASE}instructivos/${v.id}.mp4`

/** Los videos que enseñan a usar la app, listos para mandarlos por WhatsApp. */
export function Instructivos() {
  return (
    <>{VIDEOS.map(({ grupo, videos }) => (
      <section key={grupo} className="instructivos">
        <h3>{grupo}</h3>
        <ul className="ajustes">{videos.map((v) => <Ficha key={v.id} v={v} />)}</ul>
      </section>
    ))}</>
  )
}

function Ficha({ v }: { v: Video }) {
  const [archivo, setArchivo] = useState<File>()
  const [avance, setAvance] = useState<number>()
  const [error, setError] = useState('')
  // Se baja al pedirlo: son varios megas y no siempre hay wifi
  async function preparar() {
    setError('')
    setAvance(0)
    try {
      const r = await fetch(ruta(v))
      if (!r.ok || !r.body) throw new Error('No se pudo bajar el video. Revisa tu conexión e inténtalo otra vez.')
      const total = Number(r.headers.get('content-length')) || 0
      const partes: BlobPart[] = []
      let van = 0
      for (const lector = r.body.getReader(); ;) {
        const { done, value } = await lector.read()
        if (done) break
        partes.push(value)
        van += value.length
        if (total) setAvance(Math.min(99, Math.round((van / total) * 100)))
      }
      setArchivo(new File(partes, `${v.id}.mp4`, { type: 'video/mp4' }))
    } catch (e) {
      setError(mensajeError(e))
    }
    setAvance(undefined)
  }
  async function compartir() {
    try {
      await navigator.share({ files: [archivo!], text: v.mensaje })
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('No se pudo abrir el menú de compartir. Descárgalo y envíalo desde WhatsApp.')
    }
  }
  const puede = !!navigator.canShare?.({ files: [new File([''], 'v.mp4', { type: 'video/mp4' })] })
  const enlace = `https://wa.me/?text=${encodeURIComponent(`${v.mensaje}:\n${location.origin}${ruta(v)}`)}`
  return (
    <li className="tarjeta instructivo">
      <video className={v.id.endsWith('web') ? 'ancho-web' : ''} src={ruta(v)} poster={`${BASE}instructivos/${v.id}.webp`} controls playsInline preload="none" aria-label={v.titulo} />
      <div>
        <h4>{v.titulo}</h4>
        <p className="nota">{v.para}</p>
        {error && <p className="error" role="alert">{error}</p>}
        <div className="acciones">
          {puede && (archivo
            ? <button type="button" className="boton" onClick={() => void compartir()}><Icono de="mensaje" />Compartir video</button>
            : <button type="button" className="boton" disabled={avance !== undefined} onClick={() => void preparar()}>{avance === undefined ? 'Preparar para WhatsApp' : `Preparando… ${avance}%`}</button>)}
          <a className={`boton ${puede ? 'secundario' : ''}`} target="_blank" rel="noreferrer" href={enlace}>Enviar el enlace</a>
          <a className="boton secundario" href={ruta(v)} download={`${v.id}.mp4`}>Descargar</a>
        </div>
      </div>
    </li>
  )
}
