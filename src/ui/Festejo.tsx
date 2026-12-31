import { useEffect, type CSSProperties } from 'react'
import { soles } from '../dominio/dinero'

export interface DatosFestejo { nombre: string; faltan: number; recibira: number; recibido: number; reunido: number; pusieron: number; de: number }

const COLOR = ['#ffd66f', '#ff8fb1', '#6fd6ff', '#a5f0c5', '#c9a6ff']

/** Una vela por compañero: se enciende cuando ya puso. */
function Velas({ de, pusieron }: { de: number; pusieron: number }) {
  return (
    <span className="velas" aria-hidden="true">
      {Array.from({ length: Math.min(de, 20) }, (_, i) => (
        <i key={i} className={i < pusieron ? 'prendida' : ''} style={{ '--c': COLOR[i % 5], '--n': i } as CSSProperties} />
      ))}
    </span>
  )
}
const cuantos = (f: DatosFestejo) => f.pusieron >= f.de ? 'Ya pusieron todos' : `${f.pusieron} de ${f.de} ya pusieron`

/** El cumpleaños de la persona, en su inicio. Al tocarlo se abre la torta. */
export function TarjetaFestejo({ f, abrir }: { f: DatosFestejo; abrir: () => void }) {
  return (
    <button type="button" className={`festejo-tarjeta ${f.faltan === 0 ? 'es-hoy' : ''}`} onClick={abrir}>
      <span className="festejo-texto">
        <strong>{f.faltan === 0 ? `¡Feliz cumpleaños, ${f.nombre}!` : f.faltan === 1 ? 'Tu cumpleaños es mañana' : f.faltan > 1 ? `Tu cumpleaños es en ${f.faltan} días` : 'Tu regalo de cumpleaños'}</strong>
        <small>{f.recibido > 0 ? 'Ya recibiste tu regalo del grupo' : cuantos(f)}</small>
        <Velas de={f.de} pusieron={f.pusieron} />
      </span>
      <span className="festejo-monto"><small>{f.recibido > 0 ? 'Recibiste' : 'Vas a recibir'}</small><b>{soles(f.recibido || f.recibira)}</b></span>
    </button>
  )
}

/** Pantalla completa con la torta: las velas se prenden una por una. */
export function Torta({ f, cerrar }: { f: DatosFestejo; cerrar: () => void }) {
  useEffect(() => {
    if (f.faltan === 0) navigator.vibrate?.([30, 60, 30, 60, 60])
    const tecla = (e: KeyboardEvent) => e.key === 'Escape' && cerrar()
    addEventListener('keydown', tecla)
    return () => removeEventListener('keydown', tecla)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <div className="torta-pantalla" role="dialog" aria-modal="true" aria-label="Tu cumpleaños">
      {f.faltan === 0 && Array.from({ length: 46 }, (_, i) => (
        <i key={i} className="papelito" aria-hidden="true" style={{ left: `${(i * 37) % 100}%`, background: COLOR[i % 5], '--d': `${(i * 0.37) % 5}s`, '--v': `${4 + (i % 5) * 0.7}s`, '--g': `${(i * 83) % 720 + 360}deg` } as CSSProperties} />
      ))}
      <div className="torta-centro">
        <div className="torta" aria-hidden="true"><Velas de={f.de} pusieron={f.pusieron} /><span className="piso alto" /><span className="piso bajo" /><span className="plato" /></div>
        <h2>{f.faltan === 0 ? `¡Feliz cumpleaños, ${f.nombre}!` : f.faltan > 0 ? `Faltan ${f.faltan} ${f.faltan === 1 ? 'día' : 'días'} para tu cumpleaños` : 'Tu regalo de cumpleaños'}</h2>
        <p>{f.recibido > 0 ? 'Tu grupo ya te entregó' : 'Tu grupo te regala'}</p>
        <strong className="torta-monto">{soles(f.recibido || f.recibira)}</strong>
        {f.recibido === 0 && <p>{cuantos(f)}. {f.reunido > 0 ? `Ya hay ${soles(f.reunido)} juntos.` : 'Cada vela se prende cuando alguien pone.'}{f.pusieron < f.de && ' El monto es si todos ponen.'}</p>}
        <button type="button" className="boton" autoFocus onClick={cerrar}>{f.faltan === 0 ? '¡Gracias!' : 'Cerrar'}</button>
      </div>
    </div>
  )
}
