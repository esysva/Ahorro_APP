import { useRef, useState, type ReactNode } from 'react'
import { aCentimos, buscarRepetido, costoDias, diasTotales, estadoCuenta, soles, type DiaPagado } from '../dominio/dinero'
import { ahora, diasEntre, fechaCorta, hoyLima, nombrarDias, sumarDias } from '../dominio/fechas'
import { errorCanasta, errorCumples, festejadosDe, finDeMes } from '../dominio/fondos'
import { NIVELAR, type AppPago, type Deposito, type Grupo, type Reglas } from '../dominio/tipos'
import { Icono, type NombreIcono } from './Adornos'
import { Campo, Comprobante, DiasPagados, ElegirCumples, QueCubre, Formulario, Hoja, Marca, mensajeError, useDatos } from './comunes'
import { prepararImagen } from './imagen'
import { ElegirApp, LogoPago, nombrePago } from './Pagos'
import { DondePagar } from './DondePagar'

/** Con qué se abre el formulario: vacío, lo más urgente del ahorro. */
export interface Pago { para?: Deposito['para']; monto?: number; referencia?: string; /** El pago rechazado que se vuelve a enviar. */ corrige?: Deposito }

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
  inicial: Pago; clave: string; soloCanasta: boolean; reglas: Reglas; nivelar: number
  previos: Deposito[]; temporada: Deposito[]
  /** Lo que toca ahora y todo lo que debe. */
  prestamo: number; prestamoTotal: number; canasta: number; sinCanasta: boolean; cumple: number; cumples: Grupo['cumples']; cerrar: () => void; listo: () => void
}) {
  const datos = useDatos()
  const hoy = hoyLima()
  // Los días que cubre un pago en revisión ya están tomados: el siguiente sigue desde ahí
  const tomados = p.temporada.map((d) => d.estado === 'revision' ? { ...d, estado: 'aprobado' as const } : d)
  const base = estadoCuenta(p.reglas, tomados, hoy)
  const libre = sumarDias(p.reglas.inicio, base.dias.length)
  const quedan = diasTotales(p.reglas) - base.dias.length
  const esperando = p.temporada.some((d) => d.estado === 'revision' && d.para === 'ahorro')
  const [para, setPara] = useState<Deposito['para']>(p.inicial.para ?? (p.soloCanasta ? 'canasta' : 'ahorro'))
  const [referencia, setReferencia] = useState(p.inicial.referencia ?? '')
  const opciones = (['ahorro', 'prestamo', 'canasta', 'cumple'] as const).filter((o) =>
    p.soloCanasta ? o === 'canasta' : o === 'ahorro' || (o === 'prestamo' ? p.prestamo > 0 : o === 'canasta' ? true : p.cumples.length > 0))
  const montos = { ahorro: [], prestamo: [p.prestamo, p.prestamoTotal], canasta: [p.canasta, p.canasta * 4 / 3, p.canasta * 2].map((m) => Math.round(m / 100) * 100), cumple: [p.cumple] }
  const nivela = para === 'ahorro' && referencia === NIVELAR
  const sugeridos = nivela ? [] : [...new Set(montos[para])].filter((m) => m > 0).sort((a, b) => a - b)
  const hastaHoy = Math.min(quedan, Math.max(0, diasEntre(libre, hoy) + 1))
  // Con mora o con plazo por igualar, se proponen todos los días pendientes
  const propuesta = base.diasVencidos || hastaHoy || Math.min(1, quedan)
  const primero = (d: Deposito['para']) => d === 'ahorro' ? 0 : montos[d][0]
  const [escrito, setEscrito] = useState(String((p.inicial.monto ?? primero(para)) / 100))
  // Mientras elija por días, el monto se calcula solo; si escribe un monto, manda ese
  const [dias, setDias] = useState<number | undefined>(p.inicial.monto === undefined ? propuesta : undefined)
  const setMonto = (m: string) => { setEscrito(m); setDias(undefined) }
  const [app, setApp] = useState<AppPago>()
  const [fecha, setFecha] = useState(p.inicial.corrige?.fecha ?? (datos.viendo ? '' : hoy))
  const [otroDia, setOtroDia] = useState(fecha !== '' && fecha !== hoy && fecha !== sumarDias(hoy, -1))
  const [operacion, setOperacion] = useState(p.inicial.corrige?.operacion ?? '')
  const [foto, setFoto] = useState<{ imagen: string; huella: string }>()
  const [error, setError] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  const turno = useRef(0)

  const porDias = para === 'ahorro' && !nivela
  const monto = porDias && dias !== undefined ? String(costoDias(p.reglas, base, dias, fecha || hoy).monto / 100) : escrito
  const centimos = aCentimos(monto)
  // Hasta qué día quedaría pagado cuando se apruebe
  const cubre = porDias && centimos && fecha
    ? estadoCuenta(p.reglas, [...tomados, { fecha, monto: centimos, estado: 'aprobado', para: 'ahorro', creado: ahora() }], hoy) : undefined
  const cuantos = dias ?? (cubre ? Math.max(0, cubre.dias.length - base.dias.length) : 0)
  const elegidos = porDias ? costoDias(p.reglas, base, cuantos, fecha || hoy).dias : []
  const atrasados = porDias ? costoDias(p.reglas, base, quedan, fecha || hoy).dias.filter((d) => d.mora > 0) : []
  const finDe = (m: string) => { const f = finDeMes(m); return f > p.reglas.fin ? p.reglas.fin : f }
  const esteMes = finDe(libre.slice(0, 7))
  const otroMes = esteMes < p.reglas.fin ? finDe(sumarDias(esteMes, 1).slice(0, 7)) : esteMes
  const rapidos = ([
    [atrasados.length, 'Lo atrasado'], [hastaHoy, 'Hasta hoy'], [7, '7 días'], [30, '30 días'],
    [diasEntre(libre, esteMes) + 1, `Hasta el ${fechaCorta(esteMes)}`], [diasEntre(libre, otroMes) + 1, `Hasta el ${fechaCorta(otroMes)}`],
  ] as [number, string][]).filter(([n], i, todos) => n > 1 && n <= quedan && todos.findIndex(([m]) => m === n) === i)
  const repetido = centimos ? buscarRepetido({ clave: p.clave, fecha, monto: centimos, para, referencia, operacion, huella: foto?.huella ?? '' }, p.previos) : undefined
  const [sinNumero, setSinNumero] = useState(false)
  // Lo que cuesta el primer día pendiente, con su mora si ya venció
  const primerDia = porDias && quedan > 0 && fecha ? costoDias(p.reglas, base, 1, fecha) : undefined
  const [fuera, setFuera] = useState(false)
  const yaEnviado = repetido && (repetido.seguro
    ? `Este comprobante ya lo enviaste: ${soles(repetido.otro.monto)} del ${nombrarDias([repetido.otro.fecha])}`
    : `Ya enviaste ${soles(repetido.otro.monto)} del ${nombrarDias([repetido.otro.fecha])}`) + (repetido.otro.estado === 'revision' ? '. Está en revisión; si lo rechazan, podrás corregirlo.' : '. Ya está aprobado.')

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
    if (!fecha) throw new Error('Elige el día en que se hizo el pago.')
    const mal = para === 'cumple' ? errorCumples(referencia, centimos, p.cumple) : para === 'canasta' && errorCanasta(p.reglas, p.temporada, fecha, centimos)
    if (mal) throw new Error(mal)
    if (porDias && quedan === 0) throw new Error('Ya pagaste todos los días del ahorro.')
    if (yaEnviado) throw new Error(yaEnviado)
    if (primerDia && centimos < primerDia.monto) {
      if (primerDia.dias[0].mora > 0) return setFuera(true)
      throw new Error(`No alcanza para un día. Son ${soles(primerDia.monto)}.`)
    }
    if (!app) throw new Error('Elige por dónde pagaste.')
    if (!foto) throw new Error('Elige la imagen de tu comprobante.')
    if (!sinNumero && operacion.replace(/[^a-z0-9]/gi, '').length < 4) throw new Error('Escribe el número de operación que sale en tu comprobante.')
    await datos.subirYape(p.clave, { ...foto, app, monto: centimos, para, referencia, fecha, operacion: operacion.trim() })
    p.listo()
  }

  const ayer = sumarDias(hoy, -1)
  return (
    <Hoja titulo={datos.viendo ? `Comprobante de ${datos.viendo}` : p.inicial.corrige ? 'Corregir mi comprobante' : 'Subir mi comprobante'} cerrar={p.cerrar}>
      {datos.viendo ? <p className="enviado">Lo subes tú por {datos.viendo}. Elige bien el día en que pagó: con esa fecha se calcula la mora. Después hay que aprobarlo, como cualquier otro.</p> : <DondePagar r={p.reglas} />}
      <div className="pasos">
        <Formulario enviar={enviar} enviando="Enviando…" boton={centimos ? `Enviar ${soles(centimos)}` : 'Enviar comprobante'}>
          {p.inicial.corrige && <div className="que-cubre corrige"><p><strong>Corrige tu pago de {soles(p.inicial.corrige.monto)}</strong></p>{p.inicial.corrige.motivo && <p>Motivo del rechazo: {p.inicial.corrige.motivo}</p>}<small>Se mantiene la fecha en que pagaste, el {nombrarDias([p.inicial.corrige.fecha])}: no se cobra mora por la corrección.</small></div>}
          <Paso n={1} titulo="¿Qué pagaste?">
            <div className="que-pagas">
              {opciones.map((o) => (
                <button type="button" key={o} aria-pressed={para === o && !nivela} onClick={() => { if (o === para && !nivela) return; setPara(o); setReferencia(''); setEscrito(String(primero(o) / 100)); setDias(o === 'ahorro' ? propuesta : undefined) }}>
                  <Icono de={DESTINO[o].de} /><span>{DESTINO[o].nombre}</span>
                </button>
              ))}
              {p.nivelar > 0 && <button type="button" aria-pressed={nivela} onClick={() => { if (nivela) return; setPara('ahorro'); setReferencia(NIVELAR); setMonto(String(p.nivelar / 100)) }}><Icono de="ganancia" /><span>Nivelarme</span></button>}
            </div>
            {para === 'cumple' && (
              <ElegirCumples cumples={p.cumples} referencia={referencia} cada={p.cumple} cambiar={(ref) => { setReferencia(ref); setMonto(String(Math.max(1, festejadosDe(ref).length) * p.cumple / 100)) }} />
            )}
          </Paso>
          <Paso n={2} titulo={porDias ? '¿Cuántos días?' : '¿Cuánto?'}>
            {porDias && quedan === 0 && <p className="cubre">Ya pagaste todos los días del ahorro{esperando && ', contando lo que está en revisión'}.</p>}
            {porDias && quedan > 0 && <>
              {atrasados.length > 0 && <p className="alerta">Primero completa {atrasados.length === 1 ? 'el día atrasado' : `los ${atrasados.length} días atrasados`}: {nombrarDias(atrasados.map((d) => d.dia))}. Son {soles(costoDias(p.reglas, base, atrasados.length, fecha || hoy).monto)} con su mora. Lo demás adelanta los días que siguen.</p>}
              <div className="cuantos">
                <button type="button" aria-label="Un día menos" disabled={cuantos <= 1} onClick={() => setDias(cuantos - 1)}>−</button>
                <label><input aria-label="Cuántos días" inputMode="numeric" value={cuantos || ''} onChange={(e) => setDias(Math.min(quedan, Number(e.target.value.replace(/\D/g, '').slice(0, 3))))} />{cuantos === 1 ? 'día' : 'días'}</label>
                <button type="button" aria-label="Un día más" disabled={cuantos >= quedan} onClick={() => setDias(cuantos + 1)}>+</button>
              </div>
              <div className="opciones rapidos">{rapidos.map(([n, t]) => <button type="button" key={t} aria-pressed={cuantos === n} onClick={() => setDias(n)}>{t}<small>{soles(costoDias(p.reglas, base, n, fecha || hoy).monto)}</small></button>)}</div>
            </>}
            <label className="monto"><span>S/</span><input aria-label="Monto en soles" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></label>
            {sugeridos.length > 1 && <div className="opciones montos">
              {sugeridos.map((m) => (
                <button type="button" key={m} aria-pressed={centimos === m} onClick={() => setMonto(String(m / 100))}>{soles(m)}</button>
              ))}
            </div>}
            {para === 'prestamo' && p.prestamoTotal > p.prestamo && <p className="cubre">Te toca {soles(p.prestamo)}. Si pagas más, adelantas tus siguientes cuotas; en total debes {soles(p.prestamoTotal)}.</p>}
            {para === 'canasta' && <p className="cubre">Desde {soles(p.reglas.canastaMes)} al mes por canasta; escribe el monto que quieras. No lleva mora.{p.sinCanasta && ' Con este pago pides entrar; el coordinador te anota al aprobarlo.'}</p>}
            {nivela && centimos && <p className="cubre">{centimos >= p.nivelar ? <>Con este pago quedas <strong>nivelado</strong>.</> : <>Te quedarían <strong>{soles(p.nivelar - centimos)}</strong> por nivelar.</>}</p>}
            {elegidos.length > 0 && <p className="cubre">Pagas <strong>{nombrarDias(elegidos.map((d) => d.dia))}</strong>{esperando && ', después de lo que tienes en revisión'}{cubre && cubre.deuda > 0 && `. Aún deberías ${soles(cubre.deuda)}`}.</p>}
            <DiasPagados dias={elegidos} />
            {porDias && centimos && fecha && cuantos === 0 && quedan > 0 && <p className="alerta">No alcanza para un día: quedaría como saldo a favor.</p>}
          </Paso>
          <Paso n={3} titulo="¿Por dónde pagaste?">
            <ElegirApp app={app} elegir={setApp} />
          </Paso>
          <Paso n={4} titulo="Tu comprobante">
            <label className={`subir ${foto ? 'con-foto' : ''}`}>
              <input type="file" accept="image/*" onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = '' }} />
              {foto ? <img src={foto.imagen} alt="Comprobante elegido" /> : <span className="subir-icono"><Icono de="foto" /></span>}
              <span className="subir-texto"><strong>{leyendo ? 'Preparando imagen…' : foto ? 'Listo, imagen cargada' : 'Toca para elegir la captura'}</strong>
                <span>{foto ? 'Toca para cambiarla' : 'Sin la imagen no se registra el pago.'}</span></span>
            </label>
            {error && <p className="error" role="alert">{error}</p>}
            <div className="campo cuando" role="group" aria-label="¿Qué día hiciste el pago?">
              <span>¿Qué día hiciste el pago?</span>
              <div className="opciones dias-pago">
                <button type="button" aria-pressed={!otroDia && fecha === hoy} onClick={() => { setOtroDia(false); setFecha(hoy) }}>Hoy<small>{fechaCorta(hoy)}</small></button>
                <button type="button" aria-pressed={!otroDia && fecha === ayer} onClick={() => { setOtroDia(false); setFecha(ayer) }}>Ayer<small>{fechaCorta(ayer)}</small></button>
                <button type="button" aria-pressed={otroDia} onClick={() => setOtroDia(true)}>Otro día<small>{otroDia && fecha ? fechaCorta(fecha) : 'Elegir'}</small></button>
              </div>
              {otroDia && <input type="date" aria-label="Fecha del pago" value={fecha} max={hoy} onChange={(e) => setFecha(e.target.value)} required />}
              <small>Es la fecha que sale en tu comprobante.</small>
            </div>
            {!sinNumero && <Campo etiqueta="N.º de operación" ayuda="Sale en tu comprobante. Sirve para no registrar dos veces el mismo pago.">
              <input maxLength={30} autoComplete="off" value={operacion} onChange={(e) => setOperacion(e.target.value)} />
            </Campo>}
            <label className="casilla junta"><input type="checkbox" checked={sinNumero} onChange={(e) => { setSinNumero(e.target.checked); setOperacion('') }} /><span>Mi comprobante no trae número</span></label>
            {yaEnviado && <p className="alerta ya-enviado">{yaEnviado}{!repetido!.seguro && !sinNumero && operacion.trim() === '' && ' Si este es otro pago, escribe su número de operación.'}</p>}
          </Paso>
        </Formulario>
      </div>
      {fuera && primerDia && centimos && <Hoja titulo="Este pago tiene mora" cerrar={() => setFuera(false)}>
        <p>Pusiste <strong>{soles(centimos)}</strong> pagados el {nombrarDias([fecha])}, pero el {nombrarDias([primerDia.dias[0].dia])} ya venció. Por cada día atrasado se suman {soles(primerDia.dias[0].mora)} de mora.</p>
        <p>Para cubrir ese día son <strong>{soles(primerDia.monto)}</strong>.</p>
        <p className="nota">¿Pagaste antes de que venciera? Elige el día que sale en tu comprobante. Si ya pagaste solo {soles(centimos)} fuera de tiempo, habla con el coordinador para que te dé una solución.</p>
        <button type="button" className="boton ancho" onClick={() => { setDias(1); setFuera(false) }}>Poner {soles(primerDia.monto)}</button>
        <button type="button" className="boton secundario ancho" onClick={() => setFuera(false)}>Cambiar el día del pago</button>
      </Hoja>}
    </Hoja>
  )
}

/** El pago como recibo: qué fue, por dónde, y en qué va. */
export function Recibo({ d, titulo, dias, otro, corregir }: { corregir?: () => void; d: Deposito; titulo: string; dias?: DiaPagado[]; otro?: () => void }) {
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
      {dias && <QueCubre monto={d.monto} fecha={d.fecha} dias={dias} pendiente={d.estado === 'revision'} />}
      {d.soporte && <p className="nota">Lo subió el administrador por ti.</p>}
      {d.motivo && <p className="alerta">Motivo: {d.motivo}</p>}
      {d.estado === 'revision' && <p className="nota">Sumará cuando el coordinador lo apruebe. Mientras tanto puedes enviar otros pagos.</p>}
      {corregir && <><p className="nota">Cambia la imagen o el dato que estaba mal. Se respeta la fecha en que pagaste, sin mora.</p><button type="button" className="boton" onClick={corregir}>Corregir y volver a enviar</button></>}
      {otro && !corregir && <button type="button" className="boton" onClick={otro}>Enviar otro comprobante</button>}
      <Comprobante d={d} />
    </div>
  )
}
