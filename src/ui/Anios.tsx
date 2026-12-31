import { useEffect, useMemo, useState } from 'react'
import { diasTotales, soles } from '../dominio/dinero'
import { fechaCorta, hoyLima } from '../dominio/fechas'
import { balance, cierre, deTemporada, nombreCodigo } from '../dominio/fondos'
import type { Deposito, Persona, Reglas, Salida, Sesion, Temporada } from '../dominio/tipos'
import { Campo, Formulario, mensajeError, useDatos } from './comunes'
import { filasDe, type Fila } from './Panel'

export interface DatosAnio {
  reglas: Reglas; filas: Fila[]; personas: Persona[]; hoy: string
  /** De todos los años. */
  depositos: Deposito[]; salidas: Salida[]
  porRevisar: number; pedidos: number
}
const otroAnio = (f: string) => `${Number(f.slice(0, 4)) + 1}${f.slice(4)}`

/** Cerrar el año, empezar otro en cero y volver a consultar los anteriores. */
export function Anios({ sesion, d, listo }: { sesion: Sesion; d: DatosAnio; listo: (texto: string) => void }) {
  const datos = useDatos()
  const [anteriores, setAnteriores] = useState<Temporada[]>([])
  const [error, setError] = useState('')
  const [abrir, setAbrir] = useState(false)
  useEffect(() => datos.observarTemporadas(setAnteriores, (e) => setError(mensajeError(e))), [datos])
  const { reglas, filas } = d
  const debe = filas.reduce((t, f) => t + f.prestamos.debe, 0)
  const atrasados = filas.filter((f) => f.p.activo && f.c.deuda > 0)
  const pasos: [boolean, string][] = [
    [d.hoy > reglas.fin, `Que termine el ahorro, el ${fechaCorta(reglas.fin)}`],
    [d.porRevisar === 0, d.porRevisar ? `Revisar ${d.porRevisar} ${d.porRevisar === 1 ? 'comprobante pendiente' : 'comprobantes pendientes'}` : 'Comprobantes revisados'],
    [d.pedidos === 0, d.pedidos ? `Responder ${d.pedidos} ${d.pedidos === 1 ? 'pedido de préstamo' : 'pedidos de préstamo'}` : 'Pedidos de préstamo respondidos'],
    [debe === 0, debe ? `Cobrar ${soles(debe)} de préstamos` : 'Préstamos cobrados'],
  ]
  return (
    <>
      {error && <p className="error" role="alert">{error}</p>}
      {abrir ? <AbrirAnio sesion={sesion} d={d} listo={(nombre) => { setAbrir(false); listo(`Empezó ${nombre}`) }} volver={() => setAbrir(false)} /> : (
        <>
          <p>Para cerrar <strong>{reglas.nombre}</strong> y empezar el siguiente en cero:</p>
          <ul className="pasos">{pasos.map(([ok, texto]) => <li key={texto} className={ok ? 'hecho' : ''}>{texto}<span className="oculto">{ok ? ', listo' : ', pendiente'}</span></li>)}</ul>
          {atrasados.length > 0 && <p className="nota">Aún deben aportes: {atrasados.map((f) => f.p.nombre).join(', ')}.</p>}
          <button className="boton ancho" disabled={pasos.some(([ok]) => !ok)} onClick={() => setAbrir(true)}>Cerrar el año</button>
        </>
      )}
      {anteriores.length > 0 && <>
        <h3>Años anteriores</h3>
        <ul className="lista">{[...anteriores].sort((a, b) => b.hasta - a.hasta).map((t) => <Anterior key={t.id} t={t} d={d} sesion={sesion} />)}</ul>
      </>}
    </>
  )
}

function Anterior({ t, d, sesion }: { t: Temporada; d: DatosAnio; sesion: Sesion }) {
  const [estado, setEstado] = useState('')
  const todo = useMemo(() => {
    const depositos = deTemporada(d.depositos, t.desde, t.hasta)
    const salidas = deTemporada(d.salidas, t.desde, t.hasta)
    const hoy = hoyLima(new Date(t.hasta))
    return { sesion, reglas: t.reglas, filas: filasDe(t.reglas, t.personas, depositos, salidas, hoy), depositos, salidas, hoy }
  }, [t, d.depositos, d.salidas, sesion])
  const b = balance(t.reglas, t.personas, todo.depositos, todo.salidas, todo.hoy)
  const z = cierre(b, t.reglas.comisionPct, t.personas.filter((p) => p.activo).reduce((s, p) => s + p.codigos.length, 0))
  return (
    <li className="fila">
      <span className="fila-texto"><strong>{t.reglas.nombre}</strong><small>Se juntó {soles(b.aportes)}. A cada código le tocó {soles(z.porCodigo)}</small>{estado && <small role="status">{estado}</small>}</span>
      <button className="enlace" onClick={() => {
        setEstado('Preparando…')
        import('./excel').then((x) => x.descargarExcel(todo)).then(() => setEstado(''), (e) => setEstado(mensajeError(e)))
      }}>Descargar Excel</button>
    </li>
  )
}

function AbrirAnio({ sesion, d, listo, volver }: { sesion: Sesion; d: DatosAnio; listo: (nombre: string) => void; volver: () => void }) {
  const datos = useDatos()
  const { reglas, personas } = d
  const viejo = reglas.inicio.slice(0, 4)
  const [nombre, setNombre] = useState(reglas.nombre.includes(viejo) ? reglas.nombre.replace(viejo, String(Number(viejo) + 1)) : `Ahorro ${Number(viejo) + 1}`)
  const [inicio, setInicio] = useState(otroAnio(reglas.inicio))
  const [fin, setFin] = useState(otroAnio(reglas.fin))
  const [siguen, setSiguen] = useState(() => new Set(personas.filter((p) => p.activo).map((p) => p.clave)))
  const [seguro, setSeguro] = useState(false)
  return (
    <Formulario boton={`Cerrar ${reglas.nombre} y empezar`} enviando="Cerrando…" bloqueado={!seguro} enviar={async () => {
      if (!nombre.trim()) throw new Error('Escribe el nombre del ahorro.')
      if (!inicio || !fin || fin <= inicio) throw new Error('La fecha de término debe ser posterior al inicio.')
      if (inicio <= reglas.fin) throw new Error('El año nuevo debe empezar después de que termine el actual.')
      if (diasTotales({ ...reglas, inicio, fin }) > 400) throw new Error('El ahorro no puede durar más de 400 días.')
      const { desde: _, sinMoraHasta: __, ...iguales } = reglas
      await datos.abrirAnio(sesion, { reglas, personas }, { reglas: { ...iguales, nombre: nombre.trim(), inicio, fin }, siguen: [...siguen] })
      listo(nombre.trim())
    }}>
      <Campo etiqueta="Nombre del ahorro nuevo"><input value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} required /></Campo>
      <div className="par">
        <Campo etiqueta="Empieza"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} required /></Campo>
        <Campo etiqueta="Termina"><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} required /></Campo>
      </div>
      <p className="etiqueta">¿Quiénes siguen?</p>
      {personas.map((p) => (
        <label className="casilla junta" key={p.clave}><input type="checkbox" checked={siguen.has(p.clave)} onChange={(e) => {
          const s = new Set(siguen)
          if (e.target.checked) s.add(p.clave)
          else s.delete(p.clave)
          setSiguen(s)
        }} /> {p.nombre}, código {nombreCodigo(p)}</label>
      ))}
      <p className="nota">Todos empiezan en cero con su mismo usuario y código. Los montos y porcentajes se mantienen; puedes cambiarlos en Reglas. Las cuentas de {reglas.nombre} quedan guardadas.</p>
      <label className="casilla"><input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} /> Ya se repartió el dinero, las canastas y los cumpleaños. Esto no se puede deshacer</label>
      <button type="button" className="enlace" onClick={volver}>Volver</button>
    </Formulario>
  )
}
