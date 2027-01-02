import { useEffect, useState, type ReactNode } from 'react'
import { aCentimos, diasTotales, soles } from '../dominio/dinero'
import { fechaCorta, hoyLima } from '../dominio/fechas'
import { CUOTAS_CORTAS, prestaDesde } from '../dominio/fondos'
import type { Acceso, Persona, Registro, Reglas, Sesion } from '../dominio/tipos'
import { Icono, Inicial, Pestanas, type NombreIcono } from './Adornos'
import { Anios, type DatosAnio } from './Anios'
import { Cabecera, Campo, Formulario, Hoja, mensajeError, useDatos } from './comunes'
import { FormPagos, nombreBanco, type PartePagos } from './DondePagar'
import { Instructivos } from './Instructivos'
import { Vacio } from './Persona'
import { DarUsuario, sugerirUsuario } from './Usuarios'

type ParteReglas = 'ahorro' | 'aportes' | 'prestamos' | 'otros'
const REGLAS: Record<ParteReglas, string> = { ahorro: 'El ahorro', aportes: 'Aportes y mora', prestamos: 'Préstamos', otros: 'Otros montos' }
const PAGOS: Record<PartePagos, string> = { yape: 'Yape o Plin', qr: 'Código QR', bancos: 'Cuentas bancarias', grupo: 'Grupo de WhatsApp' }

interface Datos { sesion: Sesion; reglas: Reglas; conDepositos: boolean; anio: DatosAnio; hecho: (texto: string) => void }

/** Solo del super administrador: cada tema en su pestaña, se ve cómo está y se cambia por partes. */
export function Control({ sesion, reglas, conDepositos, anio, hecho }: Datos) {
  const datos = useDatos()
  const [registros, setRegistros] = useState<Registro[]>([])
  const [accesos, setAccesos] = useState<Acceso[]>([])
  const [error, setError] = useState('')
  useEffect(() => {
    const falla = (e: Error) => setError(mensajeError(e))
    const bajas = [datos.observarRegistros(setRegistros, falla), datos.observarAccesos(setAccesos, falla)]
    return () => bajas.forEach((b) => b())
  }, [datos])
  return (
    <>
      <Cabecera titulo="Control" texto="Solo tú lo ves: cómo funciona el ahorro y quién lo maneja" />
      {error && <p className="error" role="alert">{error}</p>}
      <Pestanas fijas lista={[
        { id: 'reglas', de: 'control', nombre: 'Reglas', cuerpo: <PanelReglas sesion={sesion} reglas={reglas} conDepositos={conDepositos} hecho={hecho} /> },
        { id: 'pagos', de: 'banco', nombre: 'Pagos', cuerpo: <PanelPagos sesion={sesion} reglas={reglas} hecho={hecho} /> },
        { id: 'accesos', de: 'personas', nombre: 'Accesos', cuerpo: <PanelAccesos sesion={sesion} accesos={accesos} personas={anio.personas} falla={(e) => setError(mensajeError(e))} /> },
        { id: 'anios', de: 'cartilla', nombre: 'Años', cuerpo: <div className="tarjeta"><Anios key={reglas.desde} sesion={sesion} d={anio} listo={hecho} /></div> },
        { id: 'instructivos', de: 'libro', nombre: 'Instructivos', cuerpo: <Instructivos /> },
        { id: 'actividad', de: 'cuentas', nombre: 'Actividad', cuerpo: <PanelActividad registros={registros} /> },
      ]} />
    </>
  )
}

/** Una tarjeta con lo que vale hoy y su botón para cambiarlo. */
function Ajuste({ de, titulo, boton = 'Cambiar', cambiar, datos, children }: { de: NombreIcono; titulo: string; boton?: string; cambiar: () => void; datos?: [string, ReactNode][]; children?: ReactNode }) {
  return (
    <section className="tarjeta ajuste">
      <header><Icono de={de} /><h2>{titulo}</h2><button type="button" className="boton secundario chico" onClick={cambiar} aria-label={`${boton}: ${titulo}`}>{boton}</button></header>
      {datos && <dl>{datos.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
      {children}
    </section>
  )
}

function PanelReglas({ sesion, reglas: r, conDepositos, hecho }: Omit<Datos, 'anio'>) {
  const [parte, setParte] = useState<ParteReglas>()
  const fecha = (f: string) => `${fechaCorta(f)} ${f.slice(0, 4)}`
  return (
    <div className="ajustes">
      <Ajuste de="cartilla" titulo={REGLAS.ahorro} cambiar={() => setParte('ahorro')} datos={[['Nombre', r.nombre], ['Empieza', fecha(r.inicio)], ['Termina', fecha(r.fin)]]} />
      <Ajuste de="depositos" titulo={REGLAS.aportes} cambiar={() => setParte('aportes')} datos={[['Aporte por día', soles(r.cuotaDia)], ['Mora por día', soles(r.moraDia)], ['La mora corre', r.corte === 'diario' ? 'Desde el día siguiente' : 'Si termina el domingo sin pagar']]} />
      <Ajuste de="prestamo" titulo={REGLAS.prestamos} cambiar={() => setParte('prestamos')} datos={[['En 1 cuota', `${r.interesPct}%`], [`De 2 a ${CUOTAS_CORTAS} cuotas`, `${r.cuotasPct}%`], [`Desde ${CUOTAS_CORTAS + 1} cuotas`, `${r.cuotasLargasPct}%`], ['Extraordinario', `${r.extraPct}% mínimo`], ['Hasta', `${r.prestamoPct}% de lo aportado`]]} />
      <Ajuste de="canasta" titulo={REGLAS.otros} cambiar={() => setParte('otros')} datos={[['Canasta, mínimo por mes', soles(r.canastaMes)], ['Cada cumpleaños', soles(r.cumple)], ['Comisión del coordinador', `${r.comisionPct}%`]]} />
      {parte && <Hoja titulo={REGLAS[parte]} cerrar={() => setParte(undefined)}>
        <FormReglas sesion={sesion} reglas={r} conDepositos={conDepositos} parte={parte} listo={() => { setParte(undefined); hecho('Reglas guardadas') }} />
      </Hoja>}
    </div>
  )
}

function PanelPagos({ sesion, reglas: r, hecho }: Pick<Datos, 'sesion' | 'reglas' | 'hecho'>) {
  const [parte, setParte] = useState<PartePagos>()
  const numeros = [[r.pagoNumero, r.pagoTitular], [r.pagoNumero2, r.pagoTitular2]].filter(([n]) => n)
  const falta = (t: string) => <p className="nota">{t}</p>
  const boton = (hay: boolean) => (hay ? 'Cambiar' : 'Agregar')
  return (
    <div className="ajustes">
      <Ajuste de="depositos" titulo={PAGOS.yape} boton={boton(numeros.length > 0)} cambiar={() => setParte('yape')} datos={numeros.map(([n, t]) => [t || 'Sin nombre', n])}>{numeros.length === 0 && falta('Sin número todavía.')}</Ajuste>
      <Ajuste de="foto" titulo={PAGOS.qr} boton={boton(!!r.pagoQr?.imagen)} cambiar={() => setParte('qr')}>{r.pagoQr?.imagen ? <div className="ajuste-qr"><img src={r.pagoQr.imagen} alt="QR guardado" width="96" height="96" /><span><small>A nombre de</small><strong>{r.pagoQr.titular || 'Sin nombre'}</strong></span></div> : falta('Sin QR todavía.')}</Ajuste>
      <Ajuste de="banco" titulo={PAGOS.bancos} boton={boton(!!r.bancos?.length)} cambiar={() => setParte('bancos')} datos={r.bancos?.map((b) => [nombreBanco(b.banco), b.numero || b.cci])}>{!r.bancos?.length && falta('Sin cuentas todavía.')}</Ajuste>
      <Ajuste de="mensaje" titulo={PAGOS.grupo} boton={boton(!!r.grupo?.nombre)} cambiar={() => setParte('grupo')} datos={r.grupo?.nombre ? [['Nombre', r.grupo.nombre], ['Enlace', r.grupo.enlace ? 'Guardado' : 'Sin enlace']] : undefined}>{!r.grupo?.nombre && falta('Ahí se envían el reporte del mes y el sorteo.')}</Ajuste>
      {parte && <Hoja titulo={PAGOS[parte]} cerrar={() => setParte(undefined)}>
        <FormPagos sesion={sesion} reglas={r} parte={parte} listo={() => { setParte(undefined); hecho('Datos guardados') }} />
      </Hoja>}
    </div>
  )
}

function PanelAccesos({ sesion, accesos, personas, falla }: { sesion: Sesion; accesos: Acceso[]; personas: Persona[]; falla: (e: unknown) => void }) {
  const datos = useDatos()
  const [agregar, setAgregar] = useState(false)
  const [nombre, setNombre] = useState('')
  const [quien, setQuien] = useState('')
  const [dar, setDar] = useState<{ nombre: string; usuario: string; persona?: Persona }>()
  const delPanel = accesos.filter((a) => a.rol !== 'participante')
  const coordinan = delPanel.filter((a) => a.activo).map((a) => a.clave)
  const libres = personas.filter((p) => p.activo && !coordinan.includes(p.clave)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const elegido = libres.find((p) => p.clave === quien)
  const cerrar = () => { setDar(undefined); setAgregar(false); setNombre(''); setQuien('') }
  return (
    <>
      <div className="ajustes-alto"><p className="nota">Quiénes entran a este panel</p><button type="button" className="boton chico" onClick={() => setAgregar(true)}>Agregar coordinador</button></div>
      <ul className="ajustes">{delPanel.map((a) => (
        <li key={a.uid} className="tarjeta acceso">
          <Inicial nombre={a.nombre} clave={a.clave} />
          <div><strong>{a.nombre}</strong><small>{a.usuario ? `Usuario ${a.usuario}` : 'Sin usuario'}{a.clave && ', también ahorra'}</small></div>
          <span className={`rol ${a.rol === 'super' ? 'es-super' : a.activo ? '' : 'sin'}`}>{a.rol === 'super' ? 'Super admin' : a.activo ? 'Coordina' : 'Sin acceso'}</span>
          {a.rol !== 'super' && <div className="acceso-botones">
            {a.activo && a.usuario && <button type="button" className="boton secundario chico" onClick={() => setDar({ nombre: a.nombre, usuario: a.usuario!, persona: personas.find((p) => p.clave === a.clave) })}>Contraseña nueva</button>}
            <button type="button" className={`boton secundario chico ${a.activo ? 'quitar' : ''}`} onClick={() => datos.cambiarAcceso(sesion, a, !a.activo).catch(falla)}>{a.activo ? 'Quitar acceso' : 'Devolver acceso'}</button>
          </div>}
        </li>
      ))}</ul>
      {(agregar || dar) && (
        <Hoja titulo={dar?.usuario ? `Contraseña de ${dar.nombre}` : 'Agregar coordinador'} cerrar={cerrar}>
          {dar ? <DarUsuario sesion={sesion} nombre={dar.nombre} usuario={dar.usuario} sugerido={sugerirUsuario(dar.nombre, accesos.map((a) => a.usuario ?? ''))} persona={dar.persona} coordina listo={cerrar} /> : (
            <Formulario boton="Continuar" enviando="…" enviar={async () => {
              if (elegido) return setDar({ nombre: elegido.nombre, usuario: elegido.usuario, persona: elegido })
              if (!nombre.trim()) throw new Error('Escribe el nombre.')
              setDar({ nombre: nombre.trim(), usuario: '' })
            }}>
              <Campo etiqueta="¿Quién es?" ayuda={elegido ? 'Tendrá un solo usuario: coordina y ve su propio ahorro.' : undefined}>
                <select value={quien} onChange={(e) => setQuien(e.target.value)}>
                  <option value="">Alguien que no participa en el ahorro</option>
                  {libres.map((p) => <option key={p.clave} value={p.clave}>{p.nombre}</option>)}
                </select>
              </Campo>
              {!elegido && <Campo etiqueta="Nombre"><input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} required /></Campo>}
            </Formulario>
          )}
        </Hoja>
      )}
    </>
  )
}

/** Lo último arriba, separado por día. */
function PanelActividad({ registros }: { registros: Registro[] }) {
  if (registros.length === 0) return <div className="tarjeta"><Vacio de="cuentas" titulo="Todavía no hay movimientos"><p>Aquí verás cada aprobación, rechazo y cambio, con quién lo hizo.</p></Vacio></div>
  const dias = new Map<string, Registro[]>()
  for (const r of registros) {
    const dia = hoyLima(new Date(r.cuando))
    dias.set(dia, [...(dias.get(dia) ?? []), r])
  }
  const hoy = hoyLima(new Date())
  return (
    <div className="tarjeta bitacora">{[...dias].map(([dia, suyos]) => (
      <section key={dia}>
        <h3>{dia === hoy ? 'Hoy' : `${fechaCorta(dia)} ${dia.slice(0, 4)}`}</h3>
        <ul>{suyos.map((r) => (
          <li key={r.id}><Inicial nombre={r.nombre} /><span>{r.accion}<small>{r.nombre}</small></span><time>{new Date(r.cuando).toLocaleTimeString('es-PE', { timeZone: 'America/Lima', timeStyle: 'short' })}</time></li>
        ))}</ul>
      </section>
    ))}</div>
  )
}

/** Solo los campos de una tarjeta; lo demás se guarda como estaba. */
function FormReglas({ sesion, reglas, conDepositos, parte, listo }: { sesion: Sesion; reglas: Reglas; conDepositos: boolean; parte: ParteReglas; listo: () => void }) {
  const datos = useDatos()
  const [nombre, setNombre] = useState(reglas.nombre)
  const [inicio, setInicio] = useState(reglas.inicio)
  const [fin, setFin] = useState(reglas.fin)
  const [cuota, setCuota] = useState(String(reglas.cuotaDia / 100))
  const [mora, setMora] = useState(String(reglas.moraDia / 100))
  const [corte, setCorte] = useState(reglas.corte)
  const [interes, setInteres] = useState(String(reglas.interesPct))
  const [cuotas, setCuotas] = useState(String(reglas.cuotasPct))
  const [largas, setLargas] = useState(String(reglas.cuotasLargasPct))
  const [extraordinario, setExtraordinario] = useState(String(reglas.extraPct))
  const [comision, setComision] = useState(String(reglas.comisionPct))
  const [prestamo, setPrestamo] = useState(String(reglas.prestamoPct))
  const [canasta, setCanasta] = useState(String(reglas.canastaMes / 100))
  const [cumple, setCumple] = useState(String(reglas.cumple / 100))
  const [seguro, setSeguro] = useState(false)
  async function guardar() {
    const pct = (t: string) => (/^\d{1,2}(\.\d)?$/.test(t.trim()) ? Number(t) : null)
    const interesPct = pct(interes)
    const extraPct = pct(extraordinario)
    const cuotasPct = pct(cuotas)
    const cuotasLargasPct = pct(largas)
    const comisionPct = pct(comision)
    const prestamoPct = pct(prestamo)
    const canastaMes = aCentimos(canasta)
    const montoCumple = aCentimos(cumple)
    if (interesPct === null || extraPct === null || cuotasPct === null || cuotasLargasPct === null || comisionPct === null || prestamoPct === null) throw new Error('Los porcentajes van de 0 a 99.')
    if (!canastaMes || !montoCumple) throw new Error('Revisa los montos de canasta y cumpleaños.')
    if (!nombre.trim()) throw new Error('Escribe el nombre del ahorro.')
    // Los depósitos no guardan de qué año son: mover el calendario los sumaría al ahorro nuevo.
    if (conDepositos && inicio.slice(0, 4) !== reglas.inicio.slice(0, 4))
      throw new Error(`Ya hay depósitos de ${reglas.inicio.slice(0, 4)}. Para pasar a otro año, ve a Control > Años y cierra este ahorro.`)
    const cuotaDia = aCentimos(cuota)
    const moraDia = mora.trim() === '0' ? 0 : aCentimos(mora)
    if (!inicio || !fin || fin <= inicio) throw new Error('La fecha de término debe ser posterior al inicio.')
    if (diasTotales({ ...reglas, inicio, fin }) > 400) throw new Error('El ahorro no puede durar más de 400 días.')
    if (!cuotaDia || moraDia === null) throw new Error('Revisa los montos de aporte y mora.')
    const { desde: _, sinMoraHasta: __, ...iguales } = reglas
    await datos.guardarReglas(sesion, { ...iguales, nombre: nombre.trim(), inicio, fin, cuotaDia, moraDia, corte, interesPct, cuotasPct, cuotasLargasPct, extraPct, comisionPct, prestamoPct, canastaMes, cumple: montoCumple })
    listo()
  }
  return (
    <Formulario enviar={guardar} boton="Guardar reglas" enviando="Guardando…" bloqueado={!seguro}>
      {parte === 'ahorro' && <>
        <Campo etiqueta="Nombre del ahorro" ayuda="Se ve en el ingreso y en el panel."><input value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} required /></Campo>
        <div className="par">
          <Campo etiqueta="Empieza"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} required /></Campo>
          <Campo etiqueta="Termina"><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} required /></Campo>
        </div>
      </>}
      {parte === 'aportes' && <>
        <div className="par">
          <Campo etiqueta="Aporte por día (S/)"><input inputMode="decimal" value={cuota} onChange={(e) => setCuota(e.target.value)} required /></Campo>
          <Campo etiqueta="Mora por día (S/)"><input inputMode="decimal" value={mora} onChange={(e) => setMora(e.target.value)} required /></Campo>
        </div>
        <Campo etiqueta="La mora corre">
          <select value={corte} onChange={(e) => setCorte(e.target.value as Reglas['corte'])}>
            <option value="semanal">Si termina el domingo sin pagar</option>
            <option value="diario">Desde el día siguiente</option>
          </select>
        </Campo>
      </>}
      {parte === 'prestamos' && <>
        <div className="par">
          <Campo etiqueta="Interés en 1 cuota (%)"><input inputMode="decimal" value={interes} onChange={(e) => setInteres(e.target.value)} required /></Campo>
          <Campo etiqueta={`De 2 a ${CUOTAS_CORTAS} cuotas (%)`}><input inputMode="decimal" value={cuotas} onChange={(e) => setCuotas(e.target.value)} required /></Campo>
          <Campo etiqueta={`Desde ${CUOTAS_CORTAS + 1} cuotas (%)`}><input inputMode="decimal" value={largas} onChange={(e) => setLargas(e.target.value)} required /></Campo>
          <Campo etiqueta="Extraordinario, mínimo (%)"><input inputMode="decimal" value={extraordinario} onChange={(e) => setExtraordinario(e.target.value)} required /></Campo>
        </div>
        <Campo etiqueta="Prestar hasta (% de lo aportado)" ayuda={`Se presta desde el ${fechaCorta(prestaDesde(reglas))}; el extraordinario, desde el ${fechaCorta(prestaDesde(reglas, true))}`}><input inputMode="decimal" value={prestamo} onChange={(e) => setPrestamo(e.target.value)} required /></Campo>
      </>}
      {parte === 'otros' && <>
        <div className="par">
          <Campo etiqueta="Canasta, mínimo por mes (S/)"><input inputMode="decimal" value={canasta} onChange={(e) => setCanasta(e.target.value)} required /></Campo>
          <Campo etiqueta="Cada cumpleaños (S/)"><input inputMode="decimal" value={cumple} onChange={(e) => setCumple(e.target.value)} required /></Campo>
        </div>
        <Campo etiqueta="Comisión del coordinador (% de los aportes)"><input inputMode="decimal" value={comision} onChange={(e) => setComision(e.target.value)} required /></Campo>
      </>}
      <label className="casilla"><input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} /> Entiendo que esto recalcula las cuentas de todos, también lo ya pagado</label>
    </Formulario>
  )
}
