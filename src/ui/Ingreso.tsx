import { BASE } from '../rutas'
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { Sesion } from '../dominio/tipos'
import { CerrarSesion, Campo, Formulario, mensajeError, useDatos } from './comunes'
import { Icono } from './Adornos'
import { Autopista, type Marcha } from './Autopista'
import { Cuenta } from './Cuenta'
import { Tablero } from './Panel'

/** Un solo ingreso: según quién entra, abre el panel del coordinador o la cuenta de la persona. */
export function Entrada({ puerta }: { puerta: 'super' | 'todos' }) {
  const datos = useDatos()
  const [sesion, setSesion] = useState<Sesion | null>()
  const [arranca, setArranca] = useState(false)
  const [llega, setLlega] = useState(false)
  const [lado, setLado] = useState<Lado>('panel')
  const previa = useRef<Sesion | null>(undefined)
  // Al entrar, los faros se encienden un instante antes de mostrar la cuenta.
  useEffect(() => {
    let reloj = 0
    const baja = datos.observarSesion((s) => {
      if (s && previa.current === null && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        setArranca(true)
        reloj = window.setTimeout(() => { setArranca(false); setLlega(true) }, 1250)
      }
      if (!s) setLado('panel')
      previa.current = s
      setSesion(s)
    })
    return () => { baja(); clearTimeout(reloj) }
  }, [datos])
  if (sesion === undefined) return <main className="aviso"><p>Cargando…</p></main>
  // El super administrador entra por cualquiera de los dos links; por /super, nadie más.
  const ajena = !!sesion && puerta === 'super' && sesion.rol !== 'super'
  if (!sesion || ajena || arranca) return <Ingreso esSuper={puerta === 'super'} otraCuenta={ajena} arranca={arranca && !ajena} />
  const dosLados = sesion.rol !== 'participante' && !!sesion.clave && !sesion.temporal
  return (
    <>
      {dosLados && <Lados panel={sesion.rol === 'super' ? 'Super admin' : 'Coordinador'} lado={lado} cambiar={setLado} />}
      {sesion.temporal ? <CrearContrasena sesion={sesion} />
        : sesion.rol === 'participante' || (dosLados && lado === 'ahorro') ? <Cuenta key={sesion.clave} clave={sesion.clave!} /> : <Tablero sesion={sesion} />}
      {llega && <div className="llegada" aria-hidden="true" onAnimationEnd={() => setLlega(false)} />}
    </>
  )
}

type Lado = 'panel' | 'ahorro'
/** Quien administra o coordina y también ahorra pasa de un lado al otro sin cerrar sesión. */
function Lados({ panel, lado, cambiar }: { panel: string; lado: Lado; cambiar: (l: Lado) => void }) {
  return (
    <nav className="lados" aria-label="Llevar el grupo o ver mi ahorro">
      <button type="button" aria-pressed={lado === 'panel'} onClick={() => cambiar('panel')}><Icono de="personas" />{panel}</button>
      <button type="button" aria-pressed={lado === 'ahorro'} onClick={() => cambiar('ahorro')}><Icono de="ganancia" />Mi ahorro</button>
    </nav>
  )
}

/** La presentación completa se ve una vez por visita; al cerrar sesión, el ingreso aparece ya encendido. */
let presentada = false

/** El año gira como un cuentakilómetros hasta llegar al del ahorro. */
function Nombre({ nombre }: { nombre: string }) {
  const partes = nombre.split(/(\d{4})/)
  return (
    <h1>
      <span className="oculto">{nombre}</span>
      <span aria-hidden="true">{partes.map((x, i) => i % 2 === 0 ? x : (
        <span className="odometro" key={i}>{[...x].map((d, n) => (
          <span key={n}><i style={{ '--d': Number(d), '--n': n } as CSSProperties}>{[...'01234567890123456789'].map((c, j) => <b key={j}>{c}</b>)}</i></span>
        ))}</span>
      ))}</span>
    </h1>
  )
}

function Portada({ texto, marcha }: { texto: string; marcha: Marcha }) {
  const datos = useDatos()
  const [nombre, setNombre] = useState('')
  const [estreno] = useState(!presentada)
  const auto = useRef<HTMLDivElement>(null)
  useEffect(() => { presentada = true }, [])
  useEffect(() => datos.observarNombre((n) => { setNombre(n); document.title = `${n} ESYSVA` }), [datos])
  // Con mouse, el emblema se inclina hacia donde se apunta.
  useEffect(() => {
    if (!matchMedia('(hover: hover) and (prefers-reduced-motion: no-preference)').matches) return
    const mover = (e: PointerEvent) => {
      auto.current?.style.setProperty('--ix', String(e.clientX / innerWidth - .5))
      auto.current?.style.setProperty('--iy', String(e.clientY / innerHeight - .5))
    }
    addEventListener('pointermove', mover)
    return () => removeEventListener('pointermove', mover)
  }, [])
  return (
    <>
      <Autopista marcha={marcha} encendida={estreno} />
      <div className={estreno ? 'portada estreno' : 'portada'}>
        <div className="auto" ref={auto}>
          <div className="emblema">
            <img className="e-auto" src={`${BASE}logo-luz.webp`} width="640" height="640" alt="ESYSVA Perú" />
            <img className="e-aro" src={`${BASE}logo-luz.webp`} width="640" height="640" alt="" />
            <img className="e-letras" src={`${BASE}logo-luz.webp`} width="640" height="640" alt="" />
            <i className="brillo" />
            <i className="faro izquierdo" /><i className="faro derecho" />
          </div>
        </div>
        {nombre ? <Nombre nombre={nombre} /> : <h1>{'\u00a0'}</h1>}
        <p>{texto}</p>
      </div>
    </>
  )
}

const RADIO = 278
const enAro = (k: number, r: number) => {
  const a = ((120 + 300 * k) * Math.PI) / 180
  return [300 + r * Math.cos(a), 300 + r * Math.sin(a)] as const
}
const ARCO = `M${enAro(0, RADIO).join(' ')}A${RADIO} ${RADIO} 0 1 1 ${enAro(1, RADIO).join(' ')}`

/** Reloj de tablero: el aro se enciende con cada letra y abajo va el botón de encendido. */
function Reloj({ carga, titulo, children }: { carga: number; titulo: string; children: ReactNode }) {
  return (
    <div className="reloj" style={{ '--carga': `${carga * 100}%` } as CSSProperties}>
      <svg viewBox="0 0 600 600" aria-hidden="true">
        <defs>
          <linearGradient id="aro-luz" x1="0" y1="1" x2="1" y2="1"><stop offset="0" stopColor="#0086d6" /><stop offset=".6" stopColor="#5fd4ff" /><stop offset=".82" stopColor="#ff4a50" /><stop offset="1" stopColor="#f01018" /></linearGradient>
          <radialGradient id="aro-cara" cy=".38"><stop offset="0" stopColor="#12304a" /><stop offset=".55" stopColor="#070f19" /><stop offset="1" stopColor="#020408" /></radialGradient>
          <linearGradient id="aro-metal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#dbe8f5" /><stop offset=".25" stopColor="#4c5c70" /><stop offset=".55" stopColor="#141b26" /><stop offset="1" stopColor="#6f8299" /></linearGradient>
        </defs>
        <circle cx="300" cy="300" r="294" fill="url(#aro-cara)" fillOpacity=".93" stroke="url(#aro-metal)" strokeWidth="5" />
        <path className="r-fondo" d={ARCO} />
        <path className="r-luz" opacity={carga > 0 ? 1 : 0} d={ARCO} pathLength="100" strokeDasharray={`${carga * 100} 200`} />
        {Array.from({ length: 61 }, (_, i) => {
          const k = i / 60
          const [x1, y1] = enAro(k, 262)
          const [x2, y2] = enAro(k, i % 10 === 0 ? 238 : 250)
          return <line key={i} x1={x1} y1={y1} x2={x2} y2={y2} className={`${k <= carga && carga > 0 ? 'viva' : ''} ${k > .82 ? 'roja' : ''}`} strokeWidth={i % 10 === 0 ? 5 : 2.5} />
        })}
      </svg>
      <div className="reloj-cara">
        <h2>{titulo}</h2>
        {children}
      </div>
    </div>
  )
}
const llenado = (a: string, minimo: number) => Math.min(1, a.trim().length / minimo) / 2

function CampoContrasena({ etiqueta, valor, cambiar, nueva }: { etiqueta: string; valor: string; cambiar: (v: string) => void; nueva?: boolean }) {
  const [ver, setVer] = useState(false)
  return (
    <div className="con-ver">
      <Campo etiqueta={etiqueta}>
        <span className="con-icono"><Icono de="candado" /><input type={ver ? 'text' : 'password'} autoComplete={nueva ? 'new-password' : 'current-password'} autoCapitalize="none" value={valor} onChange={(e) => cambiar(e.target.value)} required /></span>
      </Campo>
      <button type="button" className="ojo" aria-pressed={ver} aria-label={ver ? 'Ocultar contraseña' : 'Ver contraseña'} onClick={() => setVer(!ver)}><Icono de={ver ? 'oculto' : 'ver'} /></button>
    </div>
  )
}

function Ingreso({ esSuper, otraCuenta, arranca }: { esSuper: boolean; otraCuenta: boolean; arranca: boolean }) {
  const datos = useDatos()
  const [usuario, setUsuario] = useState('')
  const [clave, setClave] = useState('')
  const [aviso, setAviso] = useState('')
  const [marcha, setMarcha] = useState<Marcha>('crucero')
  const probar = (u: string) => { setUsuario(u); setClave('demo1234'); setMarcha('crucero') }
  async function entrar() {
    setMarcha('acelera')
    navigator.vibrate?.([18, 50, 40])
    try {
      await datos.entrar(usuario.trim(), clave)
    } catch (e) {
      setMarcha('error')
      throw e
    }
  }
  return (
    <main className={arranca ? 'ingreso arranca' : 'ingreso'}>
      <Portada texto={esSuper ? 'Super administrador' : 'Esfuérzate y sé valiente'} marcha={arranca ? 'arranca' : marcha === 'crucero' && usuario.trim() && clave ? 'listo' : marcha} />
      <div className="entrada">
        {otraCuenta && <p className="error" role="alert">La cuenta abierta en este navegador no entra por aquí.</p>}
        {datos.demo && esSuper ? (
          <Reloj carga={1} titulo="Enciende el panel">
            <p>En la demostración entras sin contraseña. En la versión real se pedirá la tuya.</p>
            <Formulario enviar={() => datos.entrar('super', 'demo1234')} clase="encendido" boton={<><Icono de="encender" />Entrar</>} enviando="Entrando…">{null}</Formulario>
          </Reloj>
        ) : (
          <>
            <Reloj carga={llenado(usuario, 3) + llenado(clave, 8)} titulo={esSuper ? 'Enciende el panel' : 'Enciende tu ahorro'}>
              <Formulario enviar={entrar} clase="encendido" boton={<><Icono de="encender" />Entrar</>} enviando="Entrando…">
                <Campo etiqueta={esSuper ? 'Correo o usuario' : 'Usuario'}>
                  <span className="con-icono"><Icono de="usuario" /><input type="text" inputMode={esSuper ? 'email' : 'text'} autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} value={usuario} onChange={(e) => { setUsuario(e.target.value); setMarcha('crucero') }} required /></span>
                </Campo>
                <CampoContrasena etiqueta="Contraseña" valor={clave} cambiar={(v) => { setClave(v); setMarcha('crucero') }} />
              </Formulario>
            </Reloj>
            {datos.demo ? (
              <div className="prueba">
                <p className="nota">Cuentas de prueba</p>
                <div className="opciones">
                  <button type="button" aria-pressed={usuario === 'coordinador'} onClick={() => probar('coordinador')}>Coordinador</button>
                  <button type="button" aria-pressed={usuario === 'carmen'} onClick={() => probar('carmen')}>Carmen</button>
                  <button type="button" aria-pressed={usuario === 'luis'} onClick={() => probar('luis')}>Luis, super</button>
                  <button type="button" aria-pressed={usuario === 'jorge'} onClick={() => probar('jorge')}>Jorge, nuevo</button>
                  <button type="button" aria-pressed={usuario === 'sofia'} onClick={() => probar('sofia')}>Sofía, cumpleañera</button>
                </div>
              </div>
            ) : esSuper ? (
              <button className="enlace" onClick={() => {
                if (!usuario.includes('@')) return setAviso('Escribe tu correo arriba y vuelve a tocar aquí.')
                datos.recuperar(usuario.trim()).then(
                  () => setAviso('Si ese correo tiene cuenta, te llegará un mensaje para cambiar la contraseña.'),
                  (e) => setAviso(mensajeError(e)))
              }}>Olvidé mi contraseña</button>
            ) : <p className="nota">¿Olvidaste tu contraseña? Pídele una nueva al coordinador.</p>}
            {aviso && <p role="status">{aviso}</p>}
          </>
        )}
      </div>
    </main>
  )
}

function CrearContrasena({ sesion }: { sesion: Sesion }) {
  const datos = useDatos()
  const [una, setUna] = useState('')
  const [otra, setOtra] = useState('')
  return (
    <main className="ingreso">
      <Portada texto={`Hola, ${sesion.nombre.split(' ')[0]}`} marcha="crucero" />
      <div className="entrada">
        <Reloj carga={llenado(una, 8) + llenado(otra, 8)} titulo="Crea tu contraseña">
          <p>Es tu primera vez. Nadie más la va a conocer.</p>
          <Formulario clase="encendido" boton={<><Icono de="encender" />Guardar</>} enviando="Guardando…" enviar={async () => {
            if (una.length < 8) throw new Error('Usa al menos 8 letras o números.')
            if (una !== otra) throw new Error('Las dos contraseñas no son iguales.')
            await datos.cambiarContrasena(una)
          }}>
            <CampoContrasena nueva etiqueta="Tu contraseña nueva" valor={una} cambiar={setUna} />
            <CampoContrasena nueva etiqueta="Repítela" valor={otra} cambiar={setOtra} />
          </Formulario>
        </Reloj>
        <CerrarSesion />
      </div>
    </main>
  )
}
