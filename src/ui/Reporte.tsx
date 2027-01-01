import { useEffect, useMemo, useState } from 'react'
import { soles } from '../dominio/dinero'
import { mesesDe } from '../dominio/fondos'
import { mesPorEnviar, reporteMes, type Reporte as Datos } from '../dominio/reporte'
import type { Deposito, Persona, Reglas, Salida } from '../dominio/tipos'
import { Campo, Hoja, mensajeError } from './comunes'
import { dibujarReporte, mesTexto } from './dibujo'

const llave = (mes: string) => `reporte-enviado-${mes}`
/** El mes que toca enviar, si en este equipo todavía no se envió. */
export function reportePendiente(r: Reglas, hoy: string): string | undefined {
  const mes = mesPorEnviar(r, hoy)
  try { return mes && !localStorage.getItem(llave(mes)) ? mes : undefined } catch { return mes }
}

const mensajeDe = (r: Reglas, d: Datos) => {
  const t = Object.fromEntries(d.totales.map((x) => [x.que, x.total]))
  return `${r.nombre} ESYSVA, ${mesTexto(d.mes).toLowerCase()}. Van ${soles(t.aportes)} en aportes, ${soles(t.moras)} en moras y ${soles(t.intereses)} en intereses.`
}

/** Las imágenes del mes para el grupo. WhatsApp pide elegir el chat: ninguna página puede enviar sola a un grupo. */
export function ReporteMes({ reglas, personas, depositos, salidas, hoy, mes: inicial, cerrar }: {
  reglas: Reglas; personas: Persona[]; depositos: Deposito[]; salidas: Salida[]; hoy: string; mes: string; cerrar: () => void
}) {
  const [mes, setMes] = useState(inicial)
  const d = useMemo(() => reporteMes(reglas, personas, depositos, salidas, mes, hoy), [reglas, personas, depositos, salidas, mes, hoy])
  const [listo, setListo] = useState<{ de: Datos; archivos: File[]; urls: string[] }>()
  const [error, setError] = useState('')
  useEffect(() => {
    let vigente = true
    let urls: string[] = []
    // Se dibujan antes de tocar el botón: el celular solo deja compartir justo después del toque.
    dibujarReporte(reglas, d).then((archivos) => {
      if (!vigente) return
      urls = archivos.map((a) => URL.createObjectURL(a))
      setListo({ de: d, archivos, urls })
    }, (e) => vigente && setError(mensajeError(e)))
    return () => { vigente = false; urls.forEach((u) => URL.revokeObjectURL(u)) }
  }, [reglas, d])
  const imagenes = listo?.de === d ? listo : undefined
  const puede = !!imagenes && !!navigator.canShare?.({ files: imagenes.archivos })
  const enviado = () => { try { localStorage.setItem(llave(mes), '1') } catch { /* sin almacenamiento vuelve a avisar */ } }

  async function compartir() {
    try {
      await navigator.share({ files: imagenes!.archivos, text: mensajeDe(reglas, d) })
      enviado()
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('No se pudo abrir el menú de compartir. Descarga las imágenes y envíalas.')
    }
  }
  function descargar() {
    imagenes!.archivos.forEach((a, i) => setTimeout(() => {
      const enlace = document.createElement('a')
      enlace.href = imagenes!.urls[i]
      enlace.download = a.name
      enlace.click()
    }, i * 400))
    enviado()
  }
  return (
    <Hoja titulo="Reporte del mes" cerrar={cerrar}>
      <Campo etiqueta="Mes">
        <select value={mes} onChange={(e) => setMes(e.target.value)}>{mesesDe(reglas).filter((m) => m <= hoy.slice(0, 7) || m === inicial).map((m) => <option key={m} value={m}>{mesTexto(m)} {m.slice(0, 4)}</option>)}</select>
      </Campo>
      {d.sinRevisar > 0 && <p className="alerta">{d.sinRevisar === 1 ? 'Falta revisar 1 comprobante' : `Faltan revisar ${d.sinRevisar} comprobantes`} de este mes. Revísalos antes: si no, esas personas salen como si no hubieran pagado.</p>}
      {!d.terminado && <p className="nota">El mes todavía no termina: sale lo que va hasta hoy.</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="reporte-imagenes" aria-busy={!imagenes}>
        {imagenes ? imagenes.urls.map((u, i) => <a key={u} href={u} target="_blank" rel="noreferrer"><img src={u} alt={i === 0 ? 'Resumen del mes con cada persona' : 'Aportes día por día'} /></a>) : <p role="status">Armando las imágenes…</p>}
      </div>
      <p className="nota">{puede ? 'Se abre el menú de tu equipo: elige WhatsApp y luego ' : 'Descárgalas y adjúntalas en '}<strong>{reglas.grupo?.nombre || 'el grupo'}</strong>. Muestra a todos quién debe; los préstamos no aparecen.</p>
      <div className="acciones">
        {puede && <button type="button" className="boton" onClick={() => void compartir()}>Compartir</button>}
        <button type="button" className={`boton ${puede ? 'secundario' : ''}`} disabled={!imagenes} onClick={descargar}>Descargar</button>
      </div>
      {reglas.grupo?.enlace && <p className="nota">En computadora: descarga, <a href={reglas.grupo.enlace} target="_blank" rel="noreferrer">abre el grupo</a> y arrastra las imágenes.</p>}
    </Hoja>
  )
}
