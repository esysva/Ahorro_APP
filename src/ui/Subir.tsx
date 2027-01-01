import { useRef, useState, type ReactNode } from 'react'
import { aCentimos, estadoCuenta, soles } from '../dominio/dinero'
import { fechaCorta, hoyLima, sumarDias } from '../dominio/fechas'
import { errorCumples, festejadosDe } from '../dominio/fondos'
import { NIVELAR, type AppPago, type Deposito, type Grupo, type Reglas } from '../dominio/tipos'
import { Icono, type NombreIcono } from './Adornos'
import { Campo, Comprobante, ElegirCumples, Formulario, Hoja, Marca, mensajeError, useDatos } from './comunes'
import { prepararImagen } from './imagen'
import { ElegirApp, LogoPago, nombrePago } from './Pagos'
import { DondePagar } from './DondePagar'

/** Con qué se abre el formulario: vacío, lo más urgente del ahorro. */
export interface Pago { para?: Deposito['para']; monto?: number; referencia?: string }

export const DESTINO: Record<Deposito['para'], { nombre: string; de: NombreIcono }> = {
  ahorro: { nombre: 'Mi ahorro', de: 'cartilla' },
  prestamo: { nombre: 'Mi préstamo', de: 'prestamo' },
  canasta: { nombre: 'Mi canasta', de: 'canasta' },
  cumple: { nombre: 'Cumpleaños', de: 'cumple' },
}

const Paso = ({ n, titulo, children }: { n: number; titulo: string; children: ReactNode }) => (
  <section className="paso"><h3><b>{n}</b>{titulo}</h3>{children}</section>
)

export function SubirYape(p: {
  inicial: Pago; clave: string; soloCanasta: boolean; reglas: Reglas; dia: number; deuda: number; falta: number; nivelar: number
  previos: Deposito[]; temporada: Deposito[]
  prestamo: number; canasta: number; sinCanasta: boolean; cumple: number; cumples: Grupo['cumples']; cerrar: () => void; listo: () => void
}) {
  const datos = useDatos()
  const hoy = hoyLima()
  const dia = p.dia
  const semana = dia * 7
  const [para, setPara] = useState<Deposito['para']>(p.inicial.para ?? (p.soloCanasta ? 'canasta' : 'ahorro'))
  const [referencia, setReferencia] = useState(p.inicial.referencia ?? '')
  const opciones = (['ahorro', 'prestamo', 'canasta', 'cumple'] as const).filter((o) =>
    p.soloCanasta ? o === 'canasta' : o === 'ahorro' || (o === 'prestamo' ? p.prestamo > 0 : o === 'canasta' ? true : p.cumples.length > 0))
  const montos = { ahorro: [p.deuda, p.falta > semana ? p.falta : 0, dia, semana, dia * 30], prestamo: [p.prestamo], canasta: p.sinCanasta ? [1, 2, 3].map((n) => n * p.reglas.canastaMes) : [p.canasta], cumple: [p.cumple] }
  const nivela = para === 'ahorro' && referencia === NIVELAR
  const sugeridos = nivela ? [] : [...new Set(montos[para])].filter((m) => m > 0).sort((a, b) => a - b)
  const primero = (d: Deposito['para']) => d === 'ahorro' ? p.deuda || (p.falta > semana ? p.falta : dia) : montos[d][0]
  const [monto, setMonto] = useState(String((p.inicial.monto ?? primero(para)) / 100))
  const [app, setApp] = useState<AppPago>()
  const [fecha, setFecha] = useState(hoy)
  const [otroDia, setOtroDia] = useState(false)
  const [operacion, setOperacion] = useState('')
  const [foto, setFoto] = useState<{ imagen: string; huella: string }>()
  const [error, setError] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const turno = useRef(0)

  const centimos = aCentimos(monto)
  // Hasta qué día quedaría pagado cuando se apruebe
  const cubre = para === 'ahorro' && !nivela && centimos && fecha
    ? estadoCuenta(p.reglas, [...p.temporada, { fecha, monto: centimos, estado: 'aprobado', para: 'ahorro' }], hoy) : undefined

  async function elegir(archivo?: File) {
    if (!archivo) return
    const mio = ++turno.current
    setError('')
    setFoto(undefined)
    setLeyendo(true)
    try {
      const lista = await prepararImagen(archivo)
      if (mio !== turno.current) return
      if (p.previos.some((d) => d.huella === lista.huella && (d.estado === 'revision' || d.estado === 'aprobado')))
        throw new Error('Este comprobante ya lo enviaste antes. Elige el del pago nuevo.')
      setFoto(lista)
    } catch (e) {
      if (mio === turno.current) setError(mensajeError(e))
    }
    if (mio === turno.current) setLeyendo(false)
  }

  async function enviar() {
    if (!centimos) throw new Error('Escribe un monto válido, por ejemplo 35 o 35.50.')
    const mal = para === 'cumple' && errorCumples(referencia, centimos, p.cumple)
    if (mal) throw new Error(mal)
    if (!app) throw new Error('Elige por dónde pagaste.')
    if (!foto) throw new Error('Elige la imagen de tu comprobante.')
    await datos.subirYape(p.clave, { ...foto, app, monto: centimos, para, referencia, fecha, operacion: operacion.trim() })
    p.listo()
  }

  const ayer = sumarDias(hoy, -1)
  return (
    <Hoja titulo="Subir mi comprobante" cerrar={p.cerrar}>
      <DondePagar r={p.reglas} />
      <div className="pasos">
        <Formulario enviar={enviar} enviando="Enviando…" boton={centimos ? `Enviar ${soles(centimos)}` : 'Enviar comprobante'}>
          <Paso n={1} titulo="¿Qué pagaste?">
            <div className="que-pagas">
              {opciones.map((o) => (
                <button type="button" key={o} aria-pressed={para === o && !nivela} onClick={() => { if (o === para && !nivela) return; setPara(o); setReferencia(''); setMonto(String(primero(o) / 100)) }}>
                  <Icono de={DESTINO[o].de} /><span>{DESTINO[o].nombre}</span>
                </button>
              ))}
              {p.nivelar > 0 && <button type="button" aria-pressed={nivela} onClick={() => { if (nivela) return; setPara('ahorro'); setReferencia(NIVELAR); setMonto(String(p.nivelar / 100)) }}><Icono de="ganancia" /><span>Nivelarme</span></button>}
            </div>
            {para === 'cumple' && (
              <ElegirCumples cumples={p.cumples} referencia={referencia} cada={p.cumple} cambiar={(ref) => { setReferencia(ref); setMonto(String(Math.max(1, festejadosDe(ref).length) * p.cumple / 100)) }} />
            )}
          </Paso>
          <Paso n={2} titulo="¿Cuánto?">
            <label className="monto"><span>S/</span><input aria-label="Monto en soles" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></label>
            {sugeridos.length > 1 && <div className="opciones montos">
              {sugeridos.map((m) => (
                <button type="button" key={m} aria-pressed={centimos === m} onClick={() => setMonto(String(m / 100))}>{soles(m)}{para === 'canasta' && <small>{m / p.reglas.canastaMes === 1 ? '1 canasta' : `${m / p.reglas.canastaMes} canastas`}</small>}{para === 'ahorro' && <small>{m === p.deuda ? 'lo atrasado' : m === p.falta && m > semana ? 'igualarte' : m === dia ? '1 día' : m === semana ? '7 días' : '30 días'}</small>}</button>
              ))}
            </div>}
            {para === 'canasta' && p.sinCanasta && <p className="cubre">Son {soles(p.reglas.canastaMes)} al mes por canasta, aparte de tu ahorro. Con este pago pides entrar; el coordinador te anota al aprobarlo.</p>}
            {nivela && centimos && <p className="cubre">{centimos >= p.nivelar ? <>Con este pago quedas <strong>nivelado</strong>.</> : <>Te quedarían <strong>{soles(p.nivelar - centimos)}</strong> por nivelar.</>}</p>}
            {cubre?.pagadoHasta && <p className="cubre">Quedarás pagado hasta el <strong>{fechaCorta(cubre.pagadoHasta)}</strong>{cubre.deuda > 0 && ` Aún deberías ${soles(cubre.deuda)}.`}</p>}
          </Paso>
          <Paso n={3} titulo="¿Por dónde pagaste?">
            <ElegirApp app={app} elegir={setApp} />
          </Paso>
          <Paso n={4} titulo="¿Qué día?">
            <div className="opciones dias-pago">
              <button type="button" aria-pressed={!otroDia && fecha === hoy} onClick={() => { setOtroDia(false); setFecha(hoy) }}>Hoy</button>
              <button type="button" aria-pressed={!otroDia && fecha === ayer} onClick={() => { setOtroDia(false); setFecha(ayer) }}>Ayer</button>
              <button type="button" aria-pressed={otroDia} onClick={() => setOtroDia(true)}>Otro día</button>
            </div>
            {otroDia && <div className="campo"><input type="date" aria-label="Fecha del pago" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} required /></div>}
          </Paso>
          <Paso n={5} titulo="Tu comprobante">
            <label className={`subir ${foto ? 'con-foto' : ''}`}>
              <input type="file" accept="image/*" onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = '' }} />
              {foto ? <img src={foto.imagen} alt="Comprobante elegido" /> : <span className="subir-icono"><Icono de="foto" /></span>}
              <span className="subir-texto"><strong>{leyendo ? 'Preparando imagen…' : foto ? 'Listo, imagen cargada' : 'Toca para elegir la captura'}</strong>
                <span>{foto ? 'Toca para cambiarla' : 'Sin la imagen no se registra el pago.'}</span></span>
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <Campo etiqueta="N.º de operación (opcional)">
              <input inputMode="numeric" maxLength={30} value={operacion} onChange={(e) => setOperacion(e.target.value)} />
            </Campo>
          </Paso>
        </Formulario>
      </div>
    </Hoja>
  )
}

/** El pago como recibo: qué fue, por dónde, y en qué va. */
export function Recibo({ d, titulo }: { d: Deposito; titulo: string }) {
  const mal = d.estado === 'rechazado' || d.estado === 'anulado'
  const listo = d.estado !== 'revision'
  return (
    <div className="recibo-hoja">
      <div className={`papel ${d.estado}`}>
        <div className="papel-arriba"><LogoPago d={d} /><span>{nombrePago(d)}</span><Marca estado={d.estado} /></div>
        <strong className="papel-monto">{soles(d.monto)}</strong>
        <p>{titulo}</p>
        <dl>
          <div><dt>Fecha del pago</dt><dd>{fechaCorta(d.fecha)}</dd></div>
          {d.operacion && <div><dt>N.º de operación</dt><dd>{d.operacion}</dd></div>}
        </dl>
      </div>
      <ol className="ruta">
        <li className="hecho">Enviado</li>
        <li className={listo ? 'hecho' : 'ahora'}>En revisión</li>
        <li className={mal ? 'mal' : listo ? 'hecho' : ''}>{mal ? (d.estado === 'anulado' ? 'Anulado' : 'Rechazado') : 'Aprobado'}</li>
      </ol>
      {d.motivo && <p className="alerta">Motivo: {d.motivo}</p>}
      {d.estado === 'revision' && <p className="nota">Sumará cuando el coordinador lo apruebe.</p>}
      <Comprobante d={d} />
    </div>
  )
}
