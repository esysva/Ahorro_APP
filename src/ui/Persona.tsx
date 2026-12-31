import { useEffect, useState, type CSSProperties, type ReactNode } from 'react'
import { cuentasDePago } from '../dominio/fondos'
import type { Persona, Reglas } from '../dominio/tipos'
import { Icono, Inicial, type NombreIcono } from './Adornos'
import { Campo, CamposCumple, Formulario, Hoja, leerCelular, leerCumple, mensajeError, useDatos } from './comunes'
import { prepararFoto } from './imagen'

/** Foto grande con su botón para cambiarla. La usa la misma persona y el coordinador. */
export function CambiarFoto({ clave, nombre, foto }: { clave: string; nombre: string; foto?: string }) {
  const datos = useDatos()
  const [estado, setEstado] = useState('')
  const guardar = async (hacer: () => Promise<string>) => {
    setEstado('Guardando…')
    try {
      await datos.guardarFoto(clave, await hacer())
      setEstado('')
    } catch (e) {
      setEstado(mensajeError(e))
    }
  }
  return (
    <div className="cambiar-foto">
      <Inicial nombre={nombre} foto={foto} />
      <div>
        <label className="boton secundario chico">
          {foto ? 'Cambiar foto' : 'Poner una foto'}
          <input className="oculto" type="file" accept="image/*" onChange={(e) => {
            const archivo = e.target.files?.[0]
            e.target.value = ''
            if (archivo) void guardar(() => prepararFoto(archivo))
          }} />
        </label>
        {foto && <button type="button" className="enlace" onClick={() => void guardar(async () => '')}>Quitar</button>}
        {estado && <p role="status">{estado}</p>}
      </div>
    </div>
  )
}

export const faltaDe = (p: Persona, foto: string) =>
  [!foto && 'tu foto', !p.celular && 'tu celular', !p.cumple && 'tu cumpleaños'].filter((x): x is string => !!x)

/** Se abre al entrar mientras falte algo. No obliga: se puede dejar para después. */
export function CompletarDatos({ persona, foto, abierto, cerrar }: { persona: Persona; foto: string; abierto: () => void; cerrar: () => void }) {
  const datos = useDatos()
  useEffect(abierto, [])
  // Lo que faltaba al abrir: los campos no desaparecen mientras se llenan.
  const [falta] = useState(() => ({ lista: faltaDe(persona, foto), celular: !persona.celular, cumple: !persona.cumple }))
  const [celular, setCelular] = useState('')
  const [dia, setDia] = useState('')
  const [mes, setMes] = useState('')
  const escribe = falta.celular || falta.cumple
  const texto = falta.lista.length > 1 ? `${falta.lista.slice(0, -1).join(', ')} y ${falta.lista.at(-1)}` : falta.lista[0]
  return (
    <Hoja titulo={`${persona.nombre.split(' ')[0]}, completa tus datos`} cerrar={cerrar}>
      <div className="completar">
      <p>Falta {texto}. Te toma menos de un minuto.</p>
      <CambiarFoto clave={persona.clave} nombre={persona.nombre} foto={foto} />
      {escribe && (
        <Formulario boton="Guardar mis datos" enviando="Guardando…" enviar={async () => {
          const cel = falta.celular ? leerCelular(celular) : persona.celular
          const cumple = falta.cumple ? leerCumple(dia, mes) : persona.cumple
          if (cel === persona.celular && cumple === persona.cumple) throw new Error('Escribe al menos uno de los datos.')
          await datos.completarDatos(persona.clave, { celular: cel, cumple })
          cerrar()
        }}>
          {falta.celular && <Campo etiqueta="Tu celular" ayuda="Por aquí te escribe el coordinador por WhatsApp."><input type="tel" autoComplete="tel-national" value={celular} onChange={(e) => setCelular(e.target.value)} /></Campo>}
          {falta.cumple && <><CamposCumple dia={dia} mes={mes} setDia={setDia} setMes={setMes} /><p className="nota">Revísalo bien: después solo lo cambia el coordinador.</p></>}
        </Formulario>
      )}
      <button type="button" className={escribe || !foto ? 'boton secundario' : 'boton'} onClick={cerrar}>{!escribe && foto ? 'Listo' : 'Ahora no'}</button>
      </div>
    </Hoja>
  )
}

/** A dónde pagar, con el número listo para copiar. */
export function DondePagar({ r }: { r: Reglas }) {
  const [copiado, setCopiado] = useState('')
  const cuentas = cuentasDePago(r)
  if (cuentas.length === 0) return null
  return (
    <div className="pagar-a">
      <small>{cuentas.length > 1 ? 'Paga por Yape o Plin a cualquiera de los dos' : 'Yape o Plin a'}</small>
      {cuentas.map(({ numero, titular }) => (
        <div key={numero}>
          <p><strong>{numero}</strong>{titular && <span>{titular}</span>}</p>
          <button type="button" className="boton secundario chico" aria-label={`Copiar ${numero}`} onClick={() => navigator.clipboard.writeText(numero.replace(/\s/g, '')).then(() => setCopiado(numero), () => {})}>
            <span role="status">{copiado === numero ? 'Copiado' : 'Copiar'}</span>
          </button>
        </div>
      ))}
    </div>
  )
}

/** Pantalla sin datos: qué va a haber aquí y qué hacer ahora. */
export const Vacio = ({ de, titulo, children }: { de: NombreIcono; titulo: string; children: ReactNode }) => (
  <div className="vacio"><span><Icono de={de} /></span><h3>{titulo}</h3>{children}</div>
)

export interface Logro { titulo: string; texto: string }

/** Recuerda en este equipo lo último que se vio, para celebrar cada logro una sola vez. */
export function useLogro(clave: string, listo: boolean, meses: string[], debe: boolean, nombreMes: (m: string) => string, demo: boolean) {
  const [logro, setLogro] = useState<Logro>()
  const cuantos = meses.length
  useEffect(() => {
    if (!listo) return
    const llave = `logros-${clave}`
    try {
      const antes = JSON.parse(localStorage.getItem(llave) ?? 'null') as { meses: number; debe: boolean } | null
      localStorage.setItem(llave, JSON.stringify({ meses: cuantos, debe }))
      // En la demostración se muestra desde la primera vez.
      const previo = antes ?? (demo ? { meses: cuantos - 1, debe } : { meses: cuantos, debe })
      if (cuantos > previo.meses && cuantos > 0)
        setLogro({ titulo: `¡Completaste ${nombreMes(meses[cuantos - 1]).toLowerCase()}!`, texto: cuantos === 1 ? 'Es tu primer mes completo. Sigue así.' : `Ya llevas ${cuantos} meses completos.` })
      else if (previo.debe && !debe) setLogro({ titulo: '¡Te pusiste al día!', texto: 'Ya no tienes días atrasados.' })
    } catch { /* sin almacenamiento no se celebra */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave, listo, cuantos, debe])
  return [logro, () => setLogro(undefined)] as const
}

const COLORES = ['#00b0f0', '#63d3ff', '#f01018', '#ffffff']
export function Celebracion({ logro, cerrar }: { logro: Logro; cerrar: () => void }) {
  useEffect(() => {
    navigator.vibrate?.([30, 60, 30])
    const id = setTimeout(cerrar, 5000)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <button type="button" className="celebracion" onClick={cerrar} aria-label="Cerrar">
      {Array.from({ length: 44 }, (_, i) => {
        const a = (i / 44) * Math.PI * 2 + (i % 3) * .2
        const lejos = 32 + ((i * 37) % 40)
        return <i key={i} style={{ '--x': `${Math.cos(a) * lejos}vmin`, '--y': `${Math.sin(a) * lejos}vmin`, '--r': `${(i * 83) % 720}deg`, '--t': `${(i % 5) * 45}ms`, background: COLORES[i % 4] } as CSSProperties} />
      })}
      <span className="medalla"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12.500 4.500 4.500L19 7.500" /></svg></span>
      <strong role="status">{logro.titulo}</strong>
      <span>{logro.texto}</span>
    </button>
  )
}
