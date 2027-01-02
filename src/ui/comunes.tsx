import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { soles, type DiaPagado } from '../dominio/dinero'
import { fechaCorta, nombrarDias } from '../dominio/fechas'
import { NIVELAR, type Deposito, type EstadoDeposito, type Grupo } from '../dominio/tipos'
import { esNivelar, festejadosDe } from '../dominio/fondos'
import type { Datos } from '../datos/puerto'
import { destino } from '../datos/textos'
import { Icono, Inicial } from './Adornos'
import { LogoPago, nombrePago } from './Pagos'

export const ContextoDatos = createContext<Datos>(null!)
export const useDatos = () => useContext(ContextoDatos)

export function mensajeError(e: unknown): string {
  const codigo = (e as { code?: string })?.code ?? ''
  if (/invalid-credential|wrong-password|user-not-found|invalid-email/.test(codigo)) return 'Usuario o contraseña incorrectos. Si ya creaste tu contraseña, usa esa y no la temporal.'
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

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export function CamposCumple(p: { dia: string; mes: string; setDia: (v: string) => void; setMes: (v: string) => void }) {
  return (
    <div className="par">
      <Campo etiqueta="Día de cumpleaños"><input inputMode="numeric" maxLength={2} value={p.dia} onChange={(e) => p.setDia(e.target.value)} /></Campo>
      <Campo etiqueta="Mes">
        <select value={p.mes} onChange={(e) => p.setMes(e.target.value)}>
          <option value="">Sin elegir</option>
          {MESES.map((m, i) => <option key={m} value={String(i + 1).padStart(2, '0')}>{m}</option>)}
        </select>
      </Campo>
    </div>
  )
}
export function leerCumple(dia: string, mes: string): string {
  if (!!mes !== !!dia) throw new Error('Completa el día y el mes del cumpleaños, o deja ambos vacíos.')
  if (mes && (!/^\d{1,2}$/.test(dia) || Number(dia) < 1 || Number(dia) > new Date(2028, Number(mes), 0).getDate()))
    throw new Error('Ese día no existe en el mes elegido.')
  return mes ? `${mes}-${dia.padStart(2, '0')}` : ''
}
export function leerCelular(texto: string): string {
  const cel = texto.replace(/\D/g, '').replace(/^51(?=9\d{8}$)/, '')
  if (cel && !/^9\d{8}$/.test(cel)) throw new Error('El celular debe tener 9 dígitos y empezar con 9.')
  return cel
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

/** Uno, varios o todos los cumpleaños, con un solo pago. */
export function ElegirCumples(p: { cumples: Grupo['cumples']; referencia: string; cada: number; cambiar: (referencia: string) => void }) {
  const elegidos = festejadosDe(p.referencia)
  const todos = p.cumples.every((c) => elegidos.includes(c.codigo))
  // Siempre en el orden de las fechas
  const poner = (codigos: string[]) => p.cambiar(p.cumples.map((c) => c.codigo).filter((c) => codigos.includes(c)).join(','))
  return (
    <fieldset className="elegir-cumples">
      <legend>¿De quién? <small>{elegidos.length === 0 ? 'Puedes marcar varios' : `${elegidos.length} ${elegidos.length === 1 ? 'persona' : 'personas'}, ${soles(elegidos.length * p.cada)}`}</small></legend>
      {p.cumples.length > 1 && <label className="todos"><input type="checkbox" checked={todos} onChange={() => poner(todos ? [] : p.cumples.map((c) => c.codigo))} /><span>Todos</span><b>{soles(p.cumples.length * p.cada)}</b></label>}
      {p.cumples.map((c) => (
        <label key={c.codigo}><input type="checkbox" checked={elegidos.includes(c.codigo)} onChange={(e) => poner(e.target.checked ? [...elegidos, c.codigo] : elegidos.filter((x) => x !== c.codigo))} />
          <span>{c.nombre}</span><small>{fechaCorta(c.fecha)}</small></label>
      ))}
    </fieldset>
  )
}

/** Los días que cubre un pago, uno por casilla; en rojo los que llevan mora. Si pasan de un mes, solo el texto. */
export function DiasPagados({ dias }: { dias: DiaPagado[] }) {
  if (dias.length === 0 || dias.length > 31) return null
  return <ol className="dias-elegidos" aria-label="Días que cubre">{dias.map((d, i) => <li key={d.dia} className={d.mora > 0 ? 'con-mora' : ''} title={d.mora > 0 ? 'Con mora' : undefined}>{Number(d.dia.slice(8))}{(i === 0 || d.dia.endsWith('-01')) && <small>{fechaCorta(d.dia).replace(/^\d+ /, '').replace('.', '')}</small>}</li>)}</ol>
}

/** «Aportó S/15 por 3 días: 1, 2 y 3 de enero. Pagó el 1 de enero.» */
export function QueCubre({ monto, fecha, dias, pendiente }: { monto: number; fecha: string; dias: DiaPagado[]; pendiente: boolean }) {
  const mora = dias.reduce((t, d) => t + d.mora, 0)
  return (
    <div className="que-cubre">
      {dias.length > 0
        ? <p>{pendiente ? 'Aporta' : 'Aportó'} <b>{soles(monto)}</b> por {dias.length} {dias.length === 1 ? 'día' : 'días'}: <strong>{nombrarDias(dias.map((d) => d.dia))}</strong>.</p>
        : <p>{pendiente ? 'Aporta' : 'Aportó'} <b>{soles(monto)}</b>. No completa ningún día más: queda como saldo a favor.</p>}
      <small>Pagó el {nombrarDias([fecha])}{mora > 0 && `. Incluye ${soles(mora)} de mora`}.</small>
      <DiasPagados dias={dias} />
    </div>
  )
}

/** Para qué es el pago. En cumpleaños también se elige de quién. */
export function ElegirDestino(p: {
  para: Deposito['para']; referencia: string; opciones: Deposito['para'][]; cumples: Grupo['cumples']; cada: number
  /** Lo que le falta nivelar, si un código suyo empezó después. */
  nivelar?: number
  cambiar: (para: Deposito['para'], referencia: string) => void
}) {
  const NOMBRE = { ahorro: 'Mis aportes', prestamo: 'Préstamo', canasta: 'Canasta', cumple: 'Cumpleaños' }
  if (p.opciones.length < 2) return null
  return (
    <>
      <p className="etiqueta">Este pago es para</p>
      <div className="opciones">
        {p.opciones.map((o) => <button type="button" key={o} aria-pressed={p.para === o && !esNivelar(p)} onClick={() => p.cambiar(o, '')}>{NOMBRE[o]}</button>)}
        {(!!p.nivelar || esNivelar(p)) && <button type="button" aria-pressed={esNivelar(p)} onClick={() => p.cambiar('ahorro', NIVELAR)}>Nivelarse</button>}
      </div>
      {p.para === 'cumple' && (
        <ElegirCumples cumples={p.cumples} referencia={p.referencia} cada={p.cada} cambiar={(ref) => p.cambiar('cumple', ref)} />
      )}
    </>
  )
}

export function Comprobante({ d }: { d: Deposito }) {
  if (d.dePrestamo) return <p className="nota">Se descontó de su préstamo especial, para cubrir su deuda. Si se anula el préstamo, también se anula este pago.</p>
  if (d.medio === 'efectivo') return <p className="nota">Pago en efectivo registrado por el coordinador, sin comprobante.</p>
  return <Captura de={d} />
}

/** La imagen de un pago o del voucher de un préstamo, que se amplía al tocarla. */
export function Captura({ de }: { de: { clave: string; id: string; monto: number } }) {
  const datos = useDatos()
  const [img, setImg] = useState<string | null | undefined>()
  const [grande, setGrande] = useState(false)
  useEffect(() => {
    let vivo = true
    setImg(undefined)
    datos.verImagen(de).then((i) => vivo && setImg(i), () => vivo && setImg(null))
    return () => void (vivo = false)
  }, [datos, de.clave, de.id])
  if (img === undefined) return <div className="comprobante cargando">Cargando comprobante…</div>
  if (!img) return <p className="error">No se pudo cargar el comprobante. Revisa tu conexión y vuelve a abrirlo.</p>
  return (
    <button type="button" className={`comprobante ${grande ? 'grande' : ''}`} aria-expanded={grande} title={grande ? 'Reducir' : 'Ampliar'} onClick={() => setGrande(!grande)}>
      <img src={img} alt={`Comprobante de ${soles(de.monto)}`} />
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
  if (datos.viendo) return null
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
