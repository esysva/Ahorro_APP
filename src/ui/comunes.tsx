import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { soles } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import type { Deposito, EstadoDeposito, Grupo } from '../dominio/tipos'
import type { Datos } from '../datos/puerto'
import { destino } from '../datos/textos'
import { Icono, Inicial } from './Adornos'
import { LogoPago, nombrePago } from './Pagos'

export const ContextoDatos = createContext<Datos>(null!)
export const useDatos = () => useContext(ContextoDatos)

export function mensajeError(e: unknown): string {
  const codigo = (e as { code?: string })?.code ?? ''
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(codigo)) return 'Usuario o contraseña incorrectos.'
  if (codigo.includes('too-many-requests')) return 'Demasiados intentos. Espera unos minutos y vuelve a probar.'
  if (codigo.includes('email-already-in-use')) return 'Esa cuenta ya existe. Vuelve a probar.'
  if (codigo.includes('permission-denied')) return 'No tienes permiso para hacer esto.'
  if (/unavailable|network/.test(codigo)) return 'Sin conexión. Revisa tu internet y vuelve a probar.'
  if (codigo) return `No se pudo completar (${codigo}).`
  return e instanceof Error ? e.message : 'No se pudo completar.'
}

/** Formulario que bloquea el doble envío y muestra el error junto al botón. */
export function Formulario(p: {
  enviar: () => Promise<void>
  boton: ReactNode
  enviando: string
  children: ReactNode
  bloqueado?: boolean
  clase?: string
}) {
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  async function alEnviar(e: FormEvent) {
    e.preventDefault()
    if (ocupado) return
    setOcupado(true)
    setError('')
    try {
      await p.enviar()
    } catch (x) {
      setError(mensajeError(x))
    }
    setOcupado(false)
  }
  return (
    <form onSubmit={alEnviar}>
      {p.children}
      {error && <p className="error" role="alert">{error}</p>}
      <button className={p.clase ?? 'boton'} disabled={ocupado || p.bloqueado}>
        {ocupado ? p.enviando : p.boton}
      </button>
    </form>
  )
}

export function Hoja({ titulo, cerrar, children }: { titulo: string; cerrar: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
  }, [])
  return (
    <dialog ref={ref} className="hoja" onClose={cerrar} aria-label={titulo}
      onClick={(e) => e.target === ref.current && ref.current.close()}>
      <div className="hoja-cuerpo">
        <header>
          <h2>{titulo}</h2>
          <button type="button" className="cerrar" onClick={() => ref.current?.close()} aria-label="Cerrar">×</button>
        </header>
        {children}
      </div>
    </dialog>
  )
}

export function Campo({ etiqueta, ayuda, children }: { etiqueta: string; ayuda?: string; children: ReactNode }) {
  return (
    <label className="campo">
      <span>{etiqueta}</span>
      {children}
      {ayuda && <small>{ayuda}</small>}
    </label>
  )
}

const NOMBRES: Record<EstadoDeposito, string> = {
  revision: 'En revisión',
  aprobado: 'Aprobado',
  rechazado: 'Rechazado',
  anulado: 'Anulado',
}
export const Marca = ({ estado }: { estado: EstadoDeposito }) => (
  <span className={`marca ${estado}`}>{NOMBRES[estado]}</span>
)

export function FilaDeposito({ d, nombre, titulo, abrir }: { d: Deposito; nombre?: string; titulo?: string; abrir: () => void }) {
  return (
    <li>
      <button type="button" className="fila" onClick={abrir}>
        {nombre ? <Inicial nombre={nombre} clave={d.clave} /> : <LogoPago d={d} />}
        <span className="fila-texto">
          <strong>{nombre ?? titulo ?? mayuscula(destino(d))}</strong>
          <small>{fechaCorta(d.fecha)}, {nombrePago(d)}{nombre && `, ${destino(d)}`}</small>
        </span>
        <span className="fila-fin">
          <strong className={d.estado === 'rechazado' || d.estado === 'anulado' ? 'tachado' : ''}>{soles(d.monto)}</strong>
          <Marca estado={d.estado} />
        </span>
      </button>
    </li>
  )
}
const mayuscula = (t: string) => t[0].toUpperCase() + t.slice(1)

/** Para qué es el pago. En cumpleaños también se elige de quién. */
export function ElegirDestino(p: {
  para: Deposito['para']; referencia: string; opciones: Deposito['para'][]; cumples: Grupo['cumples']
  cambiar: (para: Deposito['para'], referencia: string) => void
}) {
  const NOMBRE = { ahorro: 'Mis aportes', prestamo: 'Préstamo', canasta: 'Canasta', cumple: 'Cumpleaños' }
  if (p.opciones.length < 2) return null
  return (
    <>
      <p className="etiqueta">Este pago es para</p>
      <div className="opciones">
        {p.opciones.map((o) => <button type="button" key={o} aria-pressed={p.para === o} onClick={() => p.cambiar(o, '')}>{NOMBRE[o]}</button>)}
      </div>
      {p.para === 'cumple' && (
        <Campo etiqueta="Cumpleaños de">
          <select required value={p.referencia} onChange={(e) => p.cambiar('cumple', e.target.value)}>
            <option value="">Sin elegir</option>
            {p.cumples.map((c) => <option key={c.codigo} value={c.codigo}>{c.nombre}, {fechaCorta(c.fecha)}</option>)}
          </select>
        </Campo>
      )}
    </>
  )
}

export function Comprobante({ d }: { d: Deposito }) {
  const datos = useDatos()
  const [img, setImg] = useState<string | null | undefined>()
  const [grande, setGrande] = useState(false)
  useEffect(() => {
    let vivo = true
    setImg(undefined)
    if (d.medio === 'yape') datos.verImagen(d).then((i) => vivo && setImg(i), () => vivo && setImg(null))
    return () => void (vivo = false)
  }, [datos, d.id, d.medio])
  if (d.medio === 'efectivo') return <p className="nota">Pago en efectivo registrado por el coordinador, sin comprobante.</p>
  if (img === undefined) return <div className="comprobante cargando">Cargando comprobante…</div>
  if (!img) return <p className="error">No se pudo cargar el comprobante. Revisa tu conexión y vuelve a abrirlo.</p>
  return (
    <button type="button" className={`comprobante ${grande ? 'grande' : ''}`} aria-expanded={grande} title={grande ? 'Reducir' : 'Ampliar'} onClick={() => setGrande(!grande)}>
      <img src={img} alt={`Comprobante de ${soles(d.monto)}`} />
    </button>
  )
}

/** Encabezado de cada sección: título, una línea de contexto y sus acciones. */
export function Cabecera({ titulo, texto, children }: { titulo: string; texto?: string; children?: ReactNode }) {
  return (
    <header className="cabecera titulo-fila">
      <div><h1>{titulo}</h1>{texto && <p>{texto}</p>}</div>
      {children && <div className="cabecera-fin">{children}</div>}
    </header>
  )
}

/** Última opción del menú. Pregunta antes, porque está al lado de las demás y es fácil tocarla sin querer. */
export function SalirMenu({ clase = '' }: { clase?: string }) {
  const datos = useDatos()
  const [ver, setVer] = useState(false)
  return (
    <>
      <button type="button" className={`ir-salir ${clase}`} onClick={() => setVer(true)}><Icono de="salir" /><span>Salir</span></button>
      {ver && createPortal(
        <Hoja titulo="¿Cerrar sesión?" cerrar={() => setVer(false)}>
          <p className="confirmar">Para volver a entrar necesitarás tu usuario y tu contraseña.</p>
          <div className="acciones">
            <button type="button" className="boton secundario" onClick={() => setVer(false)}>Quedarme</button>
            <button type="button" className="boton" onClick={() => void datos.salir()}>Cerrar sesión</button>
          </div>
        </Hoja>, document.body)}
    </>
  )
}

/** Vista chica del comprobante, para reconocerlo sin abrirlo. */
export function Miniatura({ d }: { d: Deposito }) {
  const datos = useDatos()
  const [img, setImg] = useState<string | null>()
  useEffect(() => {
    let vivo = true
    if (d.medio === 'yape') datos.verImagen(d).then((i) => vivo && setImg(i), () => {})
    return () => void (vivo = false)
  }, [datos, d.id, d.medio])
  return <span className="miniatura" aria-hidden="true">{img ? <img src={img} alt="" /> : <Icono de={d.medio === 'yape' ? 'depositos' : 'prestamo'} />}</span>
}

export function CerrarSesion({ clase = '', texto = 'Cerrar sesión' }: { clase?: string; texto?: string }) {
  const datos = useDatos()
  return <button type="button" className={`salir ${clase}`} onClick={() => void datos.salir()}><Icono de="salir" />{texto}</button>
}
