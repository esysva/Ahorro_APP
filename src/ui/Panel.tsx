import { BASE, ENLACE } from '../rutas'
import { useContext, useEffect, useMemo, useState } from 'react'
import { MOTIVO_REPETIDO, aCentimos, buscarRepetido, cuotaEn, diasDe, diasTotales, estadoCuenta, soles, type EstadoCuenta } from '../dominio/dinero'
import { ahora, diasEntre, fechaCorta, hoyLima, nombrarDias } from '../dominio/fechas'
import { CUOTAS_CORTAS, balance, canastaDe, codigosTarde, cumplesDe, cumplesPorPoner, deTemporada, errorCanasta, errorCumples, esNivelar, esPara, festejadosDe, ganancia, grupoDe, mesesDe, nombreCodigo, ordenarCodigos, prestaDesde, prestamosDe, reglasDe, unMesDespues } from '../dominio/fondos'
import { NIVELAR, type Acceso, type Deposito, type Grupo, type Persona, type Registro, type Reglas, type Salida, type Sesion, type Solicitud } from '../dominio/tipos'
import { soloVer } from '../datos/soloVer'
import { destino, recordatorio } from '../datos/textos'
import { Fotos, Icono, Inicial, Lados, Pestanas, type Lado } from './Adornos'
import { Anios, type DatosAnio } from './Anios'
import { Cartilla } from './Cartilla'
import { Cuenta } from './Cuenta'
import { Cumples } from './Cumples'
import { LogoPago, nombrePago } from './Pagos'
import { Cabecera, ContextoDatos, SalirMenu, Miniatura, Campo, Comprobante, ElegirDestino, FilaDeposito, QueCubre, Formulario, Hoja, Marca, mensajeError, useDatos, CamposCumple, leerCelular, leerCumple } from './comunes'
import { BarrasMes, Cifra, Sello, Tacometro } from './Tablero'
import { Anular, Cuentas, FilaPrestamo, FormRetiro, nombreMes } from './Cuentas'
import { Guia, pasosPanel, useGuia } from './Guia'
import { Reglamento } from './Reglas'
import { Ganancia } from './Ganancia'
import { FormPagos } from './DondePagar'
import { ReporteMes, reportePendiente } from './Reporte'
import { nuevaClave } from './imagen'
import { CambiarFoto, Vacio } from './Persona'
import { FilaSolicitud, ResponderSolicitud } from './Solicitudes'
import { DarUsuario, sugerirUsuario } from './Usuarios'

type Vista = 'resumen' | 'depositos' | 'personas' | 'cumple' | 'cuentas' | 'control'
export interface Fila { p: Persona; c: EstadoCuenta; prestamos: ReturnType<typeof prestamosDe> }
const DESTINOS = ['ahorro', 'prestamo', 'canasta', 'cumple'] as const

export const filasDe = (reglas: Reglas, personas: Persona[], depositos: Deposito[], salidas: Salida[], hoy: string): Fila[] =>
  personas
    .map((p) => {
      const suyos = depositos.filter((d) => d.clave === p.clave)
      return { p, c: estadoCuenta(reglasDe(reglas, p), suyos, hoy), prestamos: prestamosDe(salidas.filter((s) => s.clave === p.clave), suyos, hoy) }
    })
    .sort((a, b) => a.p.nombre.localeCompare(b.p.nombre, 'es'))

export function Tablero({ sesion }: { sesion: Sesion }) {
  const datos = useDatos()
  const [vista, setVista] = useState<Vista>('resumen')
  const [reglas, setReglas] = useState<Reglas>()
  const [personas, setPersonas] = useState<Persona[]>()
  const [depositosTodos, setDepositos] = useState<Deposito[]>()
  const [salidasTodas, setSalidas] = useState<Salida[]>()
  const [solicitudesTodas, setSolicitudes] = useState<Solicitud[]>()
  const [fotos, setFotos] = useState<Record<string, string>>({})
  // Cada año ve solo lo suyo; lo anterior se consulta en Control > Años.
  const desde = reglas?.desde
  const depositos = useMemo(() => desde === undefined ? undefined : depositosTodos && deTemporada(depositosTodos, desde), [depositosTodos, desde])
  const salidas = useMemo(() => desde === undefined ? undefined : salidasTodas && deTemporada(salidasTodas, desde), [salidasTodas, desde])
  const solicitudes = useMemo(() => desde === undefined ? undefined : solicitudesTodas && deTemporada(solicitudesTodas, desde), [solicitudesTodas, desde])
  const [pedido, setPedido] = useState<string>()
  const [error, setError] = useState('')
  const [abierto, setAbierto] = useState<string>()
  const [elegida, setElegida] = useState<string>()
  const [viendo, setViendo] = useState<Persona>()
  const [nueva, setNueva] = useState(false)
  const [hecho, setHecho] = useState('')
  const [verReglas, setVerReglas] = useState(false)
  const guia = useGuia(`panel-${sesion.uid}`, !datos.viendo)
  useEffect(() => {
    if (!hecho) return
    const id = setTimeout(() => setHecho(''), 3500)
    return () => clearTimeout(id)
  }, [hecho])

  useEffect(() => {
    const falla = (e: Error) => setError(mensajeError(e))
    const bajas = [
      datos.observarReglas(setReglas, falla),
      datos.observarPersonas(setPersonas, falla),
      datos.observarDepositos(setDepositos, falla),
      datos.observarSalidas(setSalidas, falla),
      datos.observarSolicitudes(setSolicitudes, falla),
      datos.observarFotos(setFotos),
    ]
    return () => bajas.forEach((b) => b())
  }, [datos])

  const hoy = hoyLima()
  const filas = useMemo<Fila[]>(() => {
    if (!reglas || !personas || !depositos || !salidas) return []
    return filasDe(reglas, personas, depositos, salidas, hoy)
  }, [reglas, personas, depositos, salidas, hoy])
  const activas = filas.filter((f) => f.p.activo)
  const cumples = reglas && personas && depositos && salidas ? cumplesDe(reglas, personas) : []
  const publico = useMemo(() => reglas && personas && depositos && salidas ? JSON.stringify([personas.filter((p) => p.activo).map((p) => p.clave), grupoDe(reglas, personas, depositos, salidas, hoy)]) : '', [reglas, personas, depositos, salidas, hoy])

  // El participante no puede leer las cuentas ajenas; solo ve este total y los cumpleaños.
  useEffect(() => {
    if (!publico) return
    const [claves, grupo] = JSON.parse(publico) as [string[], Grupo]
    datos.publicarGrupo(claves, grupo).catch(() => {})
  }, [datos, publico])

  if (error) return <main className="aviso"><h1>No se pudo cargar el panel</h1><p>{error}</p><button className="boton" onClick={() => void datos.salir()}>Cerrar sesión</button></main>
  if (!reglas || !personas || !depositos || !salidas || !solicitudes) return <main className="aviso"><p>Cargando el panel…</p></main>

  if (viendo && sesion.rol === 'super') return <VerComo key={viendo.clave} sesion={sesion} p={viendo} volver={() => setViendo(undefined)} />

  const nombreDe = (d: Deposito) => personas.find((p) => p.clave === d.clave)?.nombre ?? 'Sin nombre'
  const porRevisar = depositos.filter((d) => d.estado === 'revision').sort((a, b) => a.creado - b.creado)
  const pedidos = solicitudes.filter((s) => s.estado === 'pendiente').sort((a, b) => a.creado - b.creado)
  const solicitud = pedidos.find((s) => s.id === pedido)
  const pide = filas.find((f) => f.p.clave === solicitud?.clave)
  const b = balance(reglas, personas, depositos, salidas, hoy)
  const deposito = depositos.find((d) => d.id === abierto)
  const fila = filas.find((f) => f.p.clave === elegida)
  const vistas: [Vista, string][] = [['resumen', 'Resumen'], ['depositos', 'Depósitos'], ['personas', 'Personas'], ['cumple', 'Cumpleaños'], ['cuentas', 'Cuentas']]
  if (sesion.rol === 'super') vistas.push(['control', 'Control'])

  return (
    <Fotos value={fotos}>
    <div className="panel">
      <nav className="menu" aria-label="Secciones">
        <img className="logo" src={`${BASE}logo.webp`} width="150" height="150" alt="Ahorro ESYSVA Perú" />
        {vistas.map(([v, n]) => (
          <button key={v} data-ir={v} aria-current={vista === v ? 'page' : undefined} onClick={() => setVista(v)}>
            <Icono de={v} /><span>{v === 'cumple' ? <>Cumple<span className="largo">años</span></> : n}</span>{v === 'depositos' && porRevisar.length > 0 && <b aria-label={`${porRevisar.length} por revisar`}>{porRevisar.length}</b>}{v === 'cuentas' && pedidos.length > 0 && <b aria-label={`${pedidos.length} préstamos pedidos`}>{pedidos.length}</b>}
          </button>
        ))}
        <p className="perfil"><Inicial nombre={sesion.nombre} /><span><strong>{sesion.nombre}</strong><small>{reglas.nombre}</small></span></p>
        <SalirMenu />
      </nav>
      <main className="contenido">
        <div className={`vista en-${vista === 'cumple' ? 'cuentas' : vista}`} key={vista}>
        {vista === 'resumen' && <Resumen nombre={sesion.nombre} propia={sesion.rol === 'encargado'} depositos={depositos} salidas={salidas} filas={filas} b={b} reglas={reglas} porRevisar={porRevisar} pedidos={pedidos} abrirPedido={setPedido} nombreDe={nombreDe} hoy={hoy} abrir={setAbierto} elegir={setElegida} guia={guia.abrir} verReglas={() => setVerReglas(true)} />}
        {vista === 'depositos' && <Depositos depositos={depositos} porRevisar={porRevisar} nombreDe={nombreDe} abrir={setAbierto} />}
        {vista === 'personas' && (
          <>
            <Cabecera titulo="Personas" texto={`${activas.length} en el grupo, ${activas.reduce((t, f) => t + f.p.codigos.length, 0)} códigos`}><button className="boton chico" onClick={() => setNueva(true)}>Agregar persona</button></Cabecera>
            {filas.length === 0 ? <p className="tarjeta">Aún no hay participantes. Agrega al primero y luego crea su usuario.</p> : (
              <ul className="lista fichas">{filas.map((f) => <FilaPersona key={f.p.clave} f={f} amplia abrir={() => setElegida(f.p.clave)} />)}</ul>
            )}
          </>
        )}
        {vista === 'cumple' && <Cumples sesion={sesion} reglas={reglas} filas={filas} depositos={depositos} salidas={salidas} hoy={hoy} />}
        {vista === 'cuentas' && <Cuentas sesion={sesion} reglas={reglas} filas={filas} depositos={depositos} salidas={salidas} hoy={hoy} elegir={setElegida} pedidos={pedidos} abrirPedido={setPedido} />}
        {vista === 'control' && sesion.rol === 'super' && <Control sesion={sesion} reglas={reglas} anio={{ reglas, filas, personas, hoy, depositos: depositosTodos!, salidas: salidasTodas!, porRevisar: porRevisar.length, pedidos: pedidos.length }} conDepositos={depositos.length > 0} hecho={setHecho} />}
        </div>
      </main>
      {guia.abierta && <Guia pasos={pasosPanel({ nombre: sesion.nombre.split(' ')[0], r: reglas, propia: sesion.rol === 'encargado', control: sesion.rol === 'super', ahorra: !!sesion.clave })} cerrar={() => { guia.cerrar(); setVista('resumen') }} />}
      {verReglas && <Hoja titulo={`Reglas del ${reglas.nombre}`} cerrar={() => setVerReglas(false)}><Reglamento r={reglas} canastas={1} participantes={activas.length} /></Hoja>}
      {hecho && <div className="aviso-hecho"><Sello>{hecho}</Sello></div>}

      {solicitud && pide && <ResponderSolicitud key={solicitud.id} s={solicitud} f={pide} sesion={sesion} reglas={reglas} disponible={b.disponible} cumples={cumples} depositos={depositos} hecho={setHecho} cerrar={() => setPedido(undefined)} />}
      {nueva && (
        <Hoja titulo="Agregar persona" cerrar={() => setNueva(false)}>
          <FormPersona sesion={sesion} inicio={reglas.inicio} fin={reglas.fin} cuotaDia={reglas.cuotaDia} personas={personas} listo={(clave) => { setNueva(false); setElegida(clave) }} />
        </Hoja>
      )}
      {fila && !deposito && <Ficha key={fila.p.clave} f={fila} sesion={sesion} reglas={reglas} personas={personas} salidas={salidas} cumples={cumples} hoy={hoy} depositos={depositos} abrir={setAbierto} verComo={sesion.rol === 'super' ? () => setViendo(fila.p) : undefined} cerrar={() => setElegida(undefined)} />}
      {deposito && (
        <Revisar key={deposito.id} d={deposito} todos={depositos} persona={personas.find((p) => p.clave === deposito.clave)}
          abrir={setAbierto} reglas={reglas} sesion={sesion} cumples={cumples} canastaMes={reglas.canastaMes} cada={reglas.cumple} nombreDe={nombreDe} aprobado={setHecho} cerrar={() => setAbierto(undefined)} />
      )}
    </div>
    </Fotos>
  )
}

/** Soporte: la cuenta como la ve la persona, sin su contraseña; lo único que se puede hacer es subir sus comprobantes. De quien coordina se ven sus dos lados. Al volver, su ficha sigue abierta. */
function VerComo({ sesion, p, volver }: { sesion: Sesion; p: Persona; volver: () => void }) {
  const datos = useDatos()
  const primero = p.nombre.split(' ')[0]
  const [suyos] = useState(() => soloVer(datos, sesion, p, volver))
  // null mientras se averigua si coordina
  const [coordina, setCoordina] = useState<Acceso | undefined | null>(null)
  const [lado, setLado] = useState<Lado>('panel')
  useEffect(() => datos.observarAccesos(
    (xs) => setCoordina(xs.find((a) => a.clave === p.clave && a.rol === 'encargado' && a.activo)), () => setCoordina(undefined)), [datos, p.clave])
  return (
    <>
      <div className="viendo" role="status">
        <Icono de="personas" /><p><strong>Viendo como {primero}</strong><small>{coordina && lado === 'panel' ? 'Solo lectura' : 'Puedes subir sus comprobantes'}</small></p>
        <button type="button" onClick={volver}>Volver al panel</button>
      </div>
      {coordina && <Lados panel="Coordinador" lado={lado} cambiar={setLado} />}
      <ContextoDatos value={suyos}>{coordina === null ? <main className="aviso"><p>Cargando su cuenta…</p></main> : coordina && lado === 'panel' ? <Tablero sesion={coordina} /> : <Cuenta clave={p.clave} />}</ContextoDatos>
    </>
  )
}

const enlaceAviso = ({ p, c, prestamos }: Fila, r: Reglas) =>
  `https://wa.me/${p.celular ? '51' + p.celular : ''}?text=${encodeURIComponent(recordatorio(p, c, prestamos.lista, r, ENLACE))}`

const FilaPersona = ({ f, abrir, avisar, amplia }: { f: Fila; abrir: () => void; avisar?: Reglas; amplia?: boolean }) => {
  const { p, c, prestamos } = f
  const vencido = prestamos.lista.some((x) => x.estado === 'vencido')
  return (
  <li className={avisar && 'con-aviso'}>
    <button className="fila" onClick={abrir}>
      <Inicial nombre={p.nombre} clave={p.clave} avance={c.dias.length / c.semanas.reduce((t, s) => t + s.dias, 0)} />
      <span className="fila-texto">
        <strong>{p.nombre}</strong>
        <small>{p.activo ? avisar || amplia ? `Código ${nombreCodigo(p)}` : `Código ${nombreCodigo(p)}. Aportó ${soles(c.aportado)}` : p.soloCanasta ? 'Solo canasta' : 'Fuera del grupo'}</small>
      </span>
      <span className="fila-fin">
        {p.activo && (c.deuda > 0
          ? <><strong className="debe">{soles(c.deuda)}</strong><small>{c.diasVencidos} {c.diasVencidos === 1 ? 'día' : 'días'}{c.diasVencidos >= 30 && !avisar && !amplia ? ', más de un mes' : ''}</small></>
          : p.plazo >= hoyLima() && c.faltaSemana > 0
            ? <><strong>{soles(c.faltaSemana)}</strong><small>plazo al {fechaCorta(p.plazo)}</small></>
            : vencido
              ? <><strong className="debe">{soles(prestamos.atrasado)}</strong><small>préstamo vencido</small></>
              : c.nivelar.toca && c.nivelar.falta > 0
              ? <><strong>{soles(c.nivelar.falta)}</strong><small>por nivelar</small></>
              : <span className="marca aprobado">Al día</span>)}
      </span>
      {amplia && <span className="persona-mas">
        <span className="progreso"><i style={{ width: `${(c.dias.length / c.semanas.reduce((t, s) => t + s.dias, 0)) * 100}%` }} /></span>
        <span><small>Aportó</small><b>{soles(c.aportado)}</b></span>
        <span><small>Pagado hasta</small><b>{c.pagadoHasta ? fechaCorta(c.pagadoHasta) : 'Ningún día'}</b></span>
        <span><small>Préstamo</small><b>{prestamos.debe > 0 ? soles(prestamos.debe) : 'No debe'}</b></span>
      </span>}
    </button>
    {avisar && <a className="avisar" target="_blank" rel="noreferrer" href={enlaceAviso(f, avisar)} aria-label={`Recordar a ${p.nombre} por WhatsApp`}><Icono de="mensaje" />Avisar</a>}
  </li>
  )
}

function Resumen(p: {
  propia: boolean
  nombre: string
  depositos: Deposito[]; salidas: Salida[]
  filas: Fila[]; b: ReturnType<typeof balance>; reglas: Reglas; porRevisar: Deposito[]; nombreDe: (d: Deposito) => string; hoy: string
  pedidos: Solicitud[]; abrirPedido: (id: string) => void
  abrir: (id: string) => void; elegir: (clave: string) => void
  guia: () => void; verReglas: () => void
}) {
  const [reporte, setReporte] = useState<string>()
  const porEnviar = reportePendiente(p.reglas, p.hoy)
  const activos = p.filas.filter((f) => f.p.activo)
  const deudores = activos.filter((f) => f.c.deuda > 0).sort((a, b) => b.c.deuda - a.c.deuda)
  const pagaron = activos.filter((f) => (f.c.pagadoHasta ?? '') >= (p.hoy < p.reglas.fin ? p.hoy : p.reglas.fin)).length
  const cumples = cumplesDe(p.reglas, p.filas.map((f) => f.p))
    .map((c) => ({ ...c, faltan: diasEntre(p.hoy, c.fecha) }))
    .filter((c) => c.faltan >= 0)
    .slice(0, 6)
  const pasados = activos.filter((f) => f.prestamos.lista.some((x) => x.pasoLimite))
  const vencidos = activos.filter((f) => !pasados.includes(f) && f.prestamos.lista.some((x) => x.estado === 'vencido'))
  const porAvisar = [...deudores, ...vencidos.filter((f) => !deudores.includes(f)), ...pasados.filter((f) => !deudores.includes(f))]
  const alDia = activos.filter((f) => !porAvisar.includes(f))
  const dobles = vencidos.filter((f) => deudores.includes(f))
  const g = ganancia(p.reglas, p.b, p.hoy, p.filas)
  const mesHoy = p.hoy.slice(0, 7)
  const meses = [...new Set([...mesesDe(p.reglas), ...p.b.meses.map((m) => m.mes)])].sort()
  const mesVisto = Math.max(0, meses.filter((m) => m <= mesHoy).length - 1)
  const entro = (mes: string) => p.b.meses.find((m) => m.mes === mes)?.aportes ?? 0
  // De quién es lo que hay en caja
  const deCumples = p.b.caja - p.b.disponible - p.b.canastas
  const partes = ([['Para prestar', p.b.disponible, 'c-ahorro'], ['Canastas', p.b.canastas, 'c-canasta'], ['Cumpleaños', deCumples, 'c-cumple']] as const)
  const hora = Number(new Date(ahora()).toLocaleString('en-GB', { timeZone: 'America/Lima', hour: '2-digit', hour12: false }))
  const dia = diasEntre(p.reglas.inicio, p.hoy) + 1
  const fecha = new Date(`${p.hoy}T00:00:00Z`).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })
  return (
    <>
      <Cabecera titulo={`${hora < 12 ? 'Buenos días' : hora < 19 ? 'Buenas tardes' : 'Buenas noches'}${p.propia ? `, ${p.nombre.split(' ')[0]}` : ''}`}
        texto={`${fecha[0].toUpperCase()}${fecha.slice(1)}${dia >= 1 && p.hoy <= p.reglas.fin ? `, día ${dia} de ${diasTotales(p.reglas)}` : ''}`}>
        <button type="button" className="boton secundario chico boton-icono" onClick={p.verReglas}><Icono de="libro" /><span>Reglas</span></button>
        <button type="button" className="boton secundario chico boton-icono" onClick={p.guia}><Icono de="ayuda" /><span>Guía</span></button>
      </Cabecera>
      {porEnviar && <button type="button" className="por-enviar" onClick={() => setReporte(porEnviar)}><Icono de="mensaje" /><span><strong>El reporte de {nombreMes(porEnviar).toLowerCase()} está listo</strong><small>Envíalo al grupo{p.reglas.grupo?.nombre && ` ${p.reglas.grupo.nombre}`}</small></span></button>}
      {reporte && <ReporteMes reglas={p.reglas} personas={p.filas.map((f) => f.p)} depositos={p.depositos} salidas={p.salidas} hoy={p.hoy} mes={reporte} cerrar={() => setReporte(undefined)} />}
      <section className="caja portada">
        <div className="caja-datos">
        <p>Debe haber en caja</p>
        <h1><Cifra monto={p.b.caja} /></h1>
        <div className="reparto" aria-hidden="true">{partes.map(([n, m, c]) => m > 0 && <i key={n} className={c} style={{ flexGrow: m }} />)}</div>
        <dl className="datos">
          {partes.map(([n, m, c]) => <div key={n}><dt className={c}>{n}</dt><dd>{soles(m)}</dd></div>)}
          <div><dt>Préstamos</dt><dd>{soles(p.b.porCobrarPrestamos)}</dd></div>
          <div><dt>Atrasado</dt><dd>{soles(deudores.reduce((t, f) => t + f.c.deuda, 0))}</dd></div>
        </dl>
        </div>
        {p.hoy >= p.reglas.inicio && activos.length > 0 && (
          <Tacometro valor={pagaron / activos.length} cortes={activos.map((_, i) => i / activos.length).concat(1)}
            marcas={activos.map((_, i) => ({ en: (i + 1) / activos.length, texto: String(i + 1) }))}
            texto={`${pagaron} de ${activos.length} ya pagaron hasta hoy`}>
            <strong>{pagaron} de {activos.length}</strong>
            <span>pagaron hasta hoy</span>
          </Tacometro>
        )}
      </section>
      <Ganancia g={g} r={p.reglas} mes={nombreMes(mesHoy).toLowerCase()} propia={p.propia} />
      <Pestanas lista={[
        {
          id: 'revisar', de: 'depositos', nombre: 'Por revisar', corto: 'Revisar', aviso: p.porRevisar.length + p.pedidos.length,
          cuerpo: p.porRevisar.length + p.pedidos.length === 0 ? <Vacio de="control" titulo="Todo revisado"><p>No hay comprobantes ni préstamos pendientes.</p></Vacio>
            : <ul className="lista">{p.pedidos.map((s) => <FilaSolicitud key={s.id} s={s} nombre={p.filas.find((f) => f.p.clave === s.clave)?.p.nombre ?? 'Sin nombre'} abrir={() => p.abrirPedido(s.id)} />)}{p.porRevisar.map((d) => <FilaDeposito key={d.id} d={d} nombre={p.nombreDe(d)} abrir={() => p.abrir(d.id)} />)}</ul>,
        },
        {
          id: 'deben', de: 'alerta', nombre: 'Quién debe', corto: 'Deben', aviso: porAvisar.length,
          cuerpo: <>
            {porAvisar.length === 0 ? <Vacio de="control" titulo="Todos están al día"><p>Cuando alguien se atrase, aquí podrás avisarle por WhatsApp.</p></Vacio>
              : <ul className="lista">{porAvisar.map((f) => <FilaPersona key={f.p.clave} f={f} avisar={p.reglas} abrir={() => p.elegir(f.p.clave)} />)}</ul>}
            {pasados.length > 0 && <p className="alerta">Pasaron más de un mes del vencimiento sin pagar su préstamo, toca retirarlos: {pasados.map((f) => `${f.p.nombre} (${soles(f.prestamos.debe)})`).join(', ')}.</p>}
            {dobles.length > 0 && <p className="alerta">También tienen un préstamo vencido: {dobles.map((f) => `${f.p.nombre} (${soles(f.prestamos.atrasado)})`).join(', ')}.</p>}
            {porAvisar.length > 0 && alDia.length > 0 && <div className="al-dia">
              <h3>Al día</h3>
              <ul>{alDia.map((f) => <li key={f.p.clave}><button type="button" onClick={() => p.elegir(f.p.clave)}><Inicial nombre={f.p.nombre} clave={f.p.clave} /><span>{f.p.nombre.split(' ')[0]}</span></button></li>)}</ul>
            </div>}
          </>,
        },
        {
          id: 'meses', de: 'resumen', nombre: 'Aportes por mes', corto: 'Por mes',
          cuerpo: p.b.aportes > 0
            ? <BarrasMes actual={mesVisto} meses={meses.map((m) => ({ nombre: nombreMes(m).toLowerCase(), monto: entro(m), futuro: m > mesHoy }))} />
            : <p className="nota">Aquí verás cuánto entra cada mes.</p>,
        },
        {
          id: 'cumples', de: 'cumple', nombre: 'Cumpleaños', corto: 'Cumples',
          cuerpo: cumples.length === 0 ? <p className="nota">No quedan cumpleaños este año.</p>
            : <ul className="simple cumples">{cumples.map((c) => <li key={c.codigo} className={c.faltan <= 15 ? 'cerca' : ''}><Inicial nombre={c.nombre} clave={p.filas.find((f) => f.p.codigos[0] === c.codigo)?.p.clave} /><span>{c.nombre}<small>{c.faltan === 0 ? 'Es hoy' : c.faltan === 1 ? 'Mañana' : `En ${c.faltan} días`}</small></span><strong>{fechaCorta(c.fecha)}</strong></li>)}</ul>,
        },
      ]} />
    </>
  )
}

function Depositos(p: { depositos: Deposito[]; porRevisar: Deposito[]; nombreDe: (d: Deposito) => string; abrir: (id: string) => void }) {
  const mes = hoyLima().slice(0, 7)
  const suma = (ds: Deposito[]) => ds.reduce((t, d) => t + d.monto, 0)
  const aprobados = p.depositos.filter((d) => d.estado === 'aprobado')
  const deEsteMes = aprobados.filter((d) => d.fecha.startsWith(mes))
  const historial = p.depositos.filter((d) => d.estado !== 'revision').sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)
  const meses = [...new Set(historial.map((d) => d.fecha.slice(0, 7)))]
  return (
    <>
      <Cabecera titulo="Depósitos" texto={p.porRevisar.length === 0 ? 'No queda nada por revisar' : `${p.porRevisar.length} ${p.porRevisar.length === 1 ? 'comprobante espera' : 'comprobantes esperan'} tu revisión`} />
      <dl className="datos tiles">
        <div><dt>Por revisar</dt><dd>{soles(suma(p.porRevisar))}</dd></div>
        <div><dt>Aprobado en {nombreMes(mes).toLowerCase()}</dt><dd>{soles(suma(deEsteMes))}</dd></div>
        <div><dt>Aprobado en el año</dt><dd>{soles(suma(aprobados))}</dd></div>
      </dl>
      <Pestanas lista={[
        {
          id: 'revisar', de: 'depositos', nombre: 'Por revisar', aviso: p.porRevisar.length,
          cuerpo: p.porRevisar.length === 0 ? <Vacio de="control" titulo="Todo revisado"><p>Cuando alguien suba un comprobante, aparecerá aquí con su foto.</p></Vacio>
            : <ul className="recibos">{p.porRevisar.map((d) => (
              <li key={d.id}><button type="button" className="recibo" onClick={() => p.abrir(d.id)}>
                <Miniatura d={d} />
                <span className="recibo-texto">
                  <small>{fechaCorta(d.fecha)}, {destino(d)}</small>
                  <strong>{soles(d.monto)}</strong>
                  <span>{p.nombreDe(d)}</span>
                  <span className="por-donde"><LogoPago d={d} />{nombrePago(d)}</span>
                  {buscarRepetido(d, p.depositos) && <em className="posible">Posible repetido</em>}
                  <b>Revisar</b>
                </span>
              </button></li>
            ))}</ul>,
        },
        {
          id: 'historial', de: 'cuentas', nombre: 'Historial',
          cuerpo: historial.length === 0 ? <Vacio de="depositos" titulo="Aún no hay depósitos"><p>Aquí quedará cada pago aprobado, rechazado o anulado.</p></Vacio>
            : meses.map((m) => {
              const suyos = historial.filter((d) => d.fecha.startsWith(m))
              return <section className="mes-historial" key={m}>
                <h3>{nombreMes(m)}<small>{soles(suma(suyos.filter((d) => d.estado === 'aprobado')))}</small></h3>
                <ul className="lista">{suyos.map((d) => <FilaDeposito key={d.id} d={d} nombre={p.nombreDe(d)} abrir={() => p.abrir(d.id)} />)}</ul>
              </section>
            }),
        },
      ]} />
    </>
  )
}

/** Primer pago de canasta de alguien que no estaba anotado. */
const InscribirCanasta = (p: { nombre: string; canastas: number; cambiar: (n: number) => void; cada: number }) => (
  <Campo etiqueta="¿Con cuántas canastas participa?" ayuda={`${p.nombre.split(' ')[0]} todavía no estaba en la canasta. Aporta desde ${soles(p.cada * p.canastas)} al mes, lo que quiera y sin mora.`}>
    <select value={p.canastas} onChange={(e) => p.cambiar(Number(e.target.value))}>{[1, 2, 3, 4].map((x) => <option key={x}>{x}</option>)}</select>
  </Campo>
)

function Revisar(p: {
  d: Deposito; todos: Deposito[]; persona?: Persona; abrir: (id: string) => void; reglas: Reglas; sesion: Sesion; cumples: Grupo['cumples']; canastaMes: number; cada: number; nombreDe: (d: Deposito) => string; aprobado: (texto: string) => void; cerrar: () => void
}) {
  const datos = useDatos()
  const { d, persona } = p
  const [monto, setMonto] = useState(String(d.monto / 100))
  const [fecha, setFecha] = useState(d.fecha)
  const [para, setPara] = useState(d.para)
  const [referencia, setReferencia] = useState(d.referencia)
  const [canastas, setCanastas] = useState(1)
  const inscribe = para === 'canasta' && !!persona?.activo && persona.canastas === 0
  const [motivo, setMotivo] = useState('')
  const [negar, setNegar] = useState(false)
  // Con lo que se corrija en el formulario, para ver el efecto antes de aprobar
  const visto = { ...d, monto: aCentimos(monto) ?? 0, fecha: fecha || d.fecha, para, referencia }
  const cubre = persona && para === 'ahorro' && !esNivelar(visto) && visto.monto > 0 && (d.estado === 'revision' || d.estado === 'aprobado')
    ? diasDe(reglasDe(p.reglas, persona), p.todos.filter((x) => x.clave === d.clave), visto, hoyLima()) : undefined
  const repetido = d.estado === 'revision' ? buscarRepetido(d, p.todos) : undefined
  const negativo = d.estado === 'aprobado' ? 'anulado' : 'rechazado'
  const verbo = d.estado === 'aprobado' ? 'Anular' : 'Rechazar'

  async function aprobar() {
    const centimos = aCentimos(monto)
    if (!centimos) throw new Error('Escribe un monto válido, por ejemplo 35 o 35.50.')
    const mal = para === 'cumple' && errorCumples(referencia, centimos, p.cada)
    if (mal) throw new Error(mal)
    if (inscribe) await datos.guardarPersona(p.sesion, { ...persona, canastas }, false)
    await datos.revisar(p.sesion, persona!, d, { estado: 'aprobado', fecha, monto: centimos, para, referencia })
    p.aprobado(`Aprobado: ${soles(centimos)} de ${persona!.nombre}`)
    p.cerrar()
  }
  async function rechazar() {
    if (!motivo.trim()) throw new Error('Escribe el motivo: el participante lo verá.')
    await datos.revisar(p.sesion, persona!, d, { estado: negativo, motivo: motivo.trim() })
    p.cerrar()
  }

  return (
    <Hoja titulo={`${p.nombreDe(d)}, ${soles(d.monto)}`} cerrar={p.cerrar}>
      <p className="por-donde"><LogoPago d={d} /><Marca estado={d.estado} /> {nombrePago(d)}, {fechaCorta(d.fecha)}{d.operacion && `, operación ${d.operacion}`}{d.soporte && '. Lo subió el administrador'}</p>
      {cubre && <QueCubre monto={visto.monto} fecha={visto.fecha} dias={cubre} pendiente={d.estado === 'revision'} />}
      {d.motivo && <p className="nota">Motivo: {d.motivo}</p>}
      {repetido && (
        <p className="alerta repetido" role="alert">
          <strong>{repetido.seguro ? 'Es el mismo comprobante' : 'Parece el mismo comprobante'}.</strong> {p.nombreDe(repetido.otro)} ya tiene {soles(repetido.otro.monto)} del {nombrarDias([repetido.otro.fecha])}{repetido.otro.operacion && `, operación ${repetido.otro.operacion}`}, {repetido.otro.estado === 'aprobado' ? 'ya aprobado' : 'también en revisión'}.
          <span className="repetido-botones">
            <button type="button" className="boton chico secundario" onClick={() => p.abrir(repetido.otro.id)}>Ver el otro</button>
            {!negar && <button type="button" className="boton chico peligro" onClick={() => { setMotivo(MOTIVO_REPETIDO); setNegar(true) }}>Quitar el repetido</button>}
          </span>
        </p>
      )}
      <Comprobante d={d} />
      {persona && d.estado === 'revision' && !negar && (
        <Formulario enviar={aprobar} boton="Aprobar depósito" enviando="Aprobando…">
          <p className="nota">Compara con el comprobante y corrige si hace falta. La fecha decide si hay mora.</p>
          <ElegirDestino para={para} referencia={referencia} opciones={[...DESTINOS]} cada={p.cada} cumples={p.cumples.filter((c) => !persona.codigos.includes(c.codigo))} nivelar={codigosTarde(persona).length}
            cambiar={(x, ref) => { setPara(x); setReferencia(ref) }} />
          {inscribe && <InscribirCanasta nombre={persona.nombre} canastas={canastas} cambiar={setCanastas} cada={p.canastaMes} />}
          <div className="par">
            <Campo etiqueta="Monto en soles"><input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></Campo>
            <Campo etiqueta="Fecha del pago"><input type="date" max={hoyLima()} value={fecha} onChange={(e) => setFecha(e.target.value)} required /></Campo>
          </div>
        </Formulario>
      )}
      {persona && (d.estado === 'revision' || d.estado === 'aprobado') && (negar ? (
        <Formulario enviar={rechazar} boton={motivo === MOTIVO_REPETIDO ? 'Quitar el repetido' : `${verbo} depósito`} enviando="Guardando…" clase="boton peligro">
          {d.estado === 'revision' && <p className="nota">{motivo === MOTIVO_REPETIDO ? 'Sale de su cuenta y de lo que falta revisar. El otro pago queda igual.' : 'Le llegará este motivo con un botón para corregir su comprobante. Si lo envía otro día, se respeta la fecha en que pagó, sin mora.'}</p>}
          <Campo etiqueta="Motivo"><input autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
        </Formulario>
      ) : !d.dePrestamo && <button className="enlace rojo" onClick={() => setNegar(true)}>{verbo} depósito</button>)}
    </Hoja>
  )
}


function Ficha({ f, sesion, reglas, personas, salidas, cumples, hoy, depositos, abrir, verComo, cerrar }: {
  f: Fila; sesion: Sesion; reglas: Reglas; personas: Persona[]; salidas: Salida[]; cumples: Grupo['cumples']; hoy: string; depositos: Deposito[]; abrir: (id: string) => void; verComo?: () => void; cerrar: () => void
}) {
  const { p, c, prestamos } = f
  const suyas = salidas.filter((s) => s.clave === p.clave && s.estado === 'vigente')
  const canasta = canastaDe(reglas, p, depositos.filter((d) => d.clave === p.clave), suyas).pagado
  const [modo, setModo] = useState<'ver' | 'editar' | 'efectivo' | 'retiro' | 'usuario'>('ver')
  const retiro = suyas.find((s) => s.tipo === 'retiro')
  const devuelta = suyas.find((s) => s.tipo === 'canasta')
  const datos = useDatos()
  const primero = p.nombre.split(' ')[0]
  const fotos = useContext(Fotos)
  // Si ya le pusieron para su cumpleaños, ese dinero está anotado con su primer código
  const conCumple = depositos.some((d) => esPara(d, p.codigos[0]) && (d.estado === 'aprobado' || d.estado === 'revision'))
    || salidas.some((s) => s.estado === 'vigente' && !!s.cumples?.[p.codigos[0]]) ? p.codigos[0] : undefined
  const propios = depositos.filter((d) => d.clave === p.clave).sort((a, b) => b.creado - a.creado)
  const titulo = { ver: p.nombre, editar: `Editar a ${primero}`, efectivo: `Efectivo de ${primero}`, retiro: `Retiro de ${primero}`, usuario: p.usuario ? `Contraseña de ${primero}` : `Usuario de ${primero}` }[modo]
  return (
    <Hoja titulo={titulo} cerrar={cerrar}>
      {modo === 'editar' && <FormPersona sesion={sesion} inicio={reglas.inicio} fin={reglas.fin} cuotaDia={reglas.cuotaDia} personas={personas} persona={p} fijo={conCumple} listo={() => setModo('ver')} />}
      {modo === 'efectivo' && <FormEfectivo reglas={reglas} depositos={propios} cada={reglas.cumple} sesion={sesion} persona={p} sugerido={!p.activo ? (p.soloCanasta ? reglas.canastaMes * p.canastas : prestamos.debe) : c.deuda || (p.plazo >= hoy && c.faltaSemana) || cuotaEn(reglasDe(reglas, p), hoy).cuotaDia} nivelar={c.nivelar.falta} cumples={cumples.filter((x) => !p.codigos.includes(x.codigo))} listo={() => setModo('ver')} />}
      {modo === 'retiro' && <FormRetiro f={f} sesion={sesion} reglas={reglas} canasta={canasta} porPoner={cumplesPorPoner(reglas, personas, p, propios, suyas)} hoy={hoy} listo={() => setModo('ver')} />}
      {modo === 'usuario' && <DarUsuario sesion={sesion} nombre={p.nombre} usuario={p.usuario} sugerido={sugerirUsuario(p.nombre, personas.map((x) => x.usuario))} persona={p} listo={() => setModo('ver')} />}
      {modo === 'ver' && (
        <Pestanas fijas lista={[
        { id: 'ficha', de: 'personas', nombre: 'Datos', cuerpo: <>
          <CambiarFoto clave={p.clave} nombre={p.nombre} foto={fotos[p.clave]} />
          <dl className="datos">
            <div><dt>{p.codigos.length > 1 ? 'Códigos' : 'Código'}</dt><dd>{nombreCodigo(p)}</dd></div>
            <div><dt>Aportado</dt><dd>{soles(c.aportado)}</dd></div>
            <div><dt>Mora pagada</dt><dd>{soles(c.mora)}</dd></div>
            <div><dt>Atrasado</dt><dd className={c.deuda ? 'debe' : ''}>{soles(c.deuda)}</dd></div>
            <div><dt>Pagado hasta</dt><dd>{c.pagadoHasta ? fechaCorta(c.pagadoHasta) : 'Ningún día'}</dd></div>
            <div><dt>Debe de préstamos</dt><dd>{soles(prestamos.debe)}</dd></div>
            <div><dt>Usuario</dt><dd>{p.usuario || 'Sin crear'}</dd></div>
            {p.turno && <div><dt>Recibe por sorteo</dt><dd>{fechaCorta(`${reglas.inicio.slice(0, 4)}-${p.turno}`)}</dd></div>}
            {codigosTarde(p).length > 0 && <div><dt>Código {nombreCodigo({ codigos: codigosTarde(p) })}</dt><dd>Desde el {fechaCorta(p.tarde!.desde)}</dd></div>}
            {c.nivelar.total > 0 && <div><dt>Por nivelar</dt><dd>{c.nivelar.falta > 0 ? `${soles(c.nivelar.falta)}${c.nivelar.pagado > 0 ? ` de ${soles(c.nivelar.total)}` : ''}` : 'Ya se niveló'}</dd></div>}
            {p.plazo && <div><dt>Plazo sin mora</dt><dd>{fechaCorta(p.plazo)}</dd></div>}
          </dl>
          <div className="acciones">
            {!p.usuario && <button className="boton" onClick={() => setModo('usuario')}>Crear su usuario</button>}
            <a className={p.usuario ? 'boton' : 'boton secundario'} target="_blank" rel="noreferrer" href={enlaceAviso(f, reglas)}>
              {c.deuda > 0 || (c.nivelar.toca && c.nivelar.falta > 0) ? 'Recordar por WhatsApp' : 'Escribir por WhatsApp'}
            </a>
            {(p.activo || p.soloCanasta || prestamos.debe > 0) && <button className="boton secundario" onClick={() => setModo('efectivo')}>Registrar efectivo</button>}
            <button className="boton secundario" onClick={() => setModo('editar')}>Editar datos</button>
            {p.usuario && <button className="boton secundario" onClick={() => setModo('usuario')}>Contraseña nueva</button>}
            {verComo && <button className="boton secundario" onClick={verComo}>Ver como {primero}</button>}
          </div>
          {retiro && <><p className="alerta">Salió del grupo el {fechaCorta(retiro.fecha)}. Se le devolvió {soles(retiro.monto)}{!!retiro.prestamo && `. Se le descontaron ${soles(retiro.prestamo)} de su préstamo`}{Object.keys(retiro.cumples ?? {}).length > 0 && `. Se le descontaron ${soles(Object.values(retiro.cumples!).reduce((t, m) => t + m, 0))} por los cumpleaños que le faltaba poner`}.</p><Anular sesion={sesion} p={p} x={retiro} listo={() => {}} /></>}
          {devuelta && <><p className="nota">Canasta devuelta el {fechaCorta(devuelta.fecha)}: {soles(devuelta.monto)}.</p><Anular sesion={sesion} p={p} x={devuelta} listo={() => {}} /></>}
          {p.soloCanasta && <>
            <p className="nota">Sigue pagando su canasta. Lleva {soles(canasta)}.</p>
            {canasta > 0 && <Formulario boton={`Devolverle ${soles(canasta)} de canasta`} enviando="Registrando…" clase="boton secundario" enviar={() => datos.registrarSalida(sesion, p, { tipo: 'canasta', fecha: hoy, monto: canasta, interes: 0, vence: hoy })}>{null}</Formulario>}
          </>}
          {!p.activo && !p.soloCanasta && !retiro && <Formulario boton="Volver a incluir en el grupo" enviando="Guardando…" enviar={() => datos.guardarPersona(sesion, { ...p, activo: true, plazo: hoy > reglas.inicio ? unMesDespues(hoy) : '' }, false)}>{null}</Formulario>}
          {p.activo && <button className="enlace rojo" onClick={() => setModo('retiro')}>Retirar del grupo</button>}
        </> },
        { id: 'cartilla', de: 'cartilla', nombre: 'Cartilla', cuerpo: <Cartilla c={c} reglas={reglasDe(reglas, p)} activo={p.activo} hoy={hoy} /> },
        { id: 'depositos', de: 'depositos', nombre: 'Depósitos', cuerpo: <>
          {propios.length === 0 ? <p className="nota">Aún no tiene depósitos.</p> : (
            <ul className="lista">{propios.map((d) => <FilaDeposito key={d.id} d={d} abrir={() => abrir(d.id)} />)}</ul>
          )}
        </> },
        { id: 'prestamos', de: 'prestamo', nombre: 'Préstamos', cuerpo: prestamos.lista.length === 0 ? <p className="nota">No tiene préstamos.</p>
          : <ul className="lista">{prestamos.lista.map((x) => <FilaPrestamo key={x.s.id} x={x} />)}</ul> },
        ]} />
      )}
    </Hoja>
  )
}

function FormEfectivo(p: { sesion: Sesion; persona: Persona; sugerido: number; nivelar: number; cumples: Grupo['cumples']; reglas: Reglas; depositos: Deposito[]; cada: number; listo: () => void }) {
  const datos = useDatos()
  const [canastas, setCanastas] = useState(1)
  const [monto, setMonto] = useState(p.sugerido ? String(p.sugerido / 100) : '')
  const [fecha, setFecha] = useState(hoyLima())
  const [para, setPara] = useState<Deposito['para']>(p.persona.activo ? 'ahorro' : p.persona.soloCanasta ? 'canasta' : 'prestamo')
  const [referencia, setReferencia] = useState('')
  const opciones = p.persona.activo ? [...DESTINOS] : p.persona.soloCanasta ? (['canasta', 'prestamo'] as const).slice() : (['prestamo'] as const).slice()
  const inscribe = para === 'canasta' && p.persona.activo && p.persona.canastas === 0
  return (
    <Formulario boton="Registrar efectivo" enviando="Registrando…" enviar={async () => {
      const centimos = aCentimos(monto)
      if (!centimos) throw new Error('Escribe un monto válido, por ejemplo 35 o 35.50.')
      const mal = para === 'cumple' && errorCumples(referencia, centimos, p.cada)
      if (mal) throw new Error(mal)
      const poco = para === 'canasta' && errorCanasta(p.reglas, p.depositos, fecha, centimos)
      if (poco) throw new Error(poco)
      if (inscribe) await datos.guardarPersona(p.sesion, { ...p.persona, canastas }, false)
      await datos.registrarEfectivo(p.sesion, p.persona, { fecha, monto: centimos, para, referencia })
      p.listo()
    }}>
      <p className="nota">Queda aprobado de inmediato, marcado como efectivo y anotado a tu nombre.</p>
      <ElegirDestino para={para} referencia={referencia} opciones={opciones} cada={p.cada} cumples={p.cumples} nivelar={p.nivelar} cambiar={(x, ref) => { setPara(x); setReferencia(ref); if (x === 'ahorro' && ref === NIVELAR) setMonto(String(p.nivelar / 100)); if (x === 'canasta') setMonto(String(p.reglas.canastaMes * Math.max(1, p.persona.canastas) / 100)); if (x === 'cumple') setMonto(String(Math.max(1, festejadosDe(ref).length) * p.cada / 100)) }} />
      {inscribe && <InscribirCanasta nombre={p.persona.nombre} canastas={canastas} cambiar={setCanastas} cada={p.reglas.canastaMes} />}
      <Campo etiqueta="Monto en soles"><input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></Campo>
      <Campo etiqueta="Fecha en que pagó"><input type="date" max={hoyLima()} value={fecha} onChange={(e) => setFecha(e.target.value)} required /></Campo>
    </Formulario>
  )
}

const dos = (n: string) => n.padStart(2, '0')

function FormPersona(p: { sesion: Sesion; inicio: string; fin: string; cuotaDia: number; personas: Persona[]; persona?: Persona; fijo?: string; listo: (clave: string) => void }) {
  const datos = useDatos()
  const [nombre, setNombre] = useState(p.persona?.nombre ?? '')
  const [celular, setCelular] = useState(p.persona?.celular ?? '')
  const [mes, setMes] = useState(p.persona?.cumple.slice(0, 2) ?? '')
  const [dia, setDia] = useState(p.persona?.cumple ? String(Number(p.persona.cumple.slice(3))) : '')
  // Los códigos no se reutilizan, aunque alguien salga del grupo
  const dueno = new Map(p.personas.filter((x) => x.clave !== p.persona?.clave).flatMap((x) => x.codigos.map((c) => [c, x.nombre] as const)))
  const mayor = Math.max(0, ...p.personas.flatMap((x) => x.codigos.map(Number)))
  const numeros = Array.from({ length: Math.max(12, mayor + 4) }, (_, i) => dos(String(i + 1)))
  const [codigos, setCodigos] = useState(() => p.persona?.codigos ?? [numeros.find((c) => !dueno.has(c))!])
  const cuantos = codigos.length
  const empezado = hoyLima() > p.inicio
  const [plazo, setPlazo] = useState(p.persona ? p.persona.plazo : empezado ? unMesDespues(hoyLima()) : '')
  const [canastas, setCanastas] = useState(p.persona?.canastas ?? 0)
  const [despues, setDespues] = useState<string[]>(p.persona?.tarde?.codigos ?? [])
  const [desde, setDesde] = useState(p.persona?.tarde?.desde ?? '')
  const tardios = cuantos > 1 ? codigos.filter((c) => despues.includes(c)).sort() : []
  const nivela = desde > p.inicio ? diasEntre(p.inicio, desde) * p.cuotaDia * tardios.length : 0

  async function guardar() {
    const cel = leerCelular(celular)
    const cumple = leerCumple(dia, mes)
    if (!nombre.trim()) throw new Error('Escribe el nombre.')
    if (cuantos === 0) throw new Error('Elige al menos un código.')
    if (tardios.length > 0) {
      if (tardios.length === cuantos) throw new Error('Al menos un código tiene que empezar con el grupo.')
      if (!(desde > p.inicio && desde <= p.fin)) throw new Error('Pon desde qué día se cobra el código que empieza después, dentro del ahorro.')
    }
    const clave = p.persona?.clave ?? nuevaClave()
    await datos.guardarPersona(p.sesion, { clave, nombre: nombre.trim(), celular: cel, cumple, activo: p.persona?.activo ?? true, soloCanasta: p.persona?.soloCanasta ?? false, usuario: p.persona?.usuario ?? '', codigos: ordenarCodigos(p.persona?.codigos ?? [], codigos), canastas, plazo, turno: p.persona?.turno ?? '', tarde: tardios.length > 0 ? { codigos: tardios, desde } : null }, !p.persona)
    p.listo(clave)
  }
  return (
    <Formulario enviar={guardar} boton={p.persona ? 'Guardar cambios' : 'Agregar persona'} enviando="Guardando…">
      <Campo etiqueta="Nombre y apellido"><input value={nombre} maxLength={80} onChange={(e) => setNombre(e.target.value)} required /></Campo>
      <Campo etiqueta="Celular" ayuda="Para abrir WhatsApp directo en su chat."><input type="tel" value={celular} onChange={(e) => setCelular(e.target.value)} /></Campo>
      <CamposCumple dia={dia} mes={mes} setDia={setDia} setMes={setMes} />
      <fieldset className="numeros">
        <legend>Códigos <span>{cuantos === 0 ? 'elige de 1 a 4' : `${nombreCodigo({ codigos })}, ${soles(p.cuotaDia * cuantos)} al día`}</span></legend>
        <div>{numeros.map((c) => {
          const suyo = codigos.includes(c)
          const de = dueno.get(c)
          return <button key={c} type="button" aria-pressed={suyo} disabled={!!de || (suyo ? c === p.fijo : cuantos >= 4)}
            aria-label={de ? `${c}, de ${de}` : c} onClick={() => setCodigos(suyo ? codigos.filter((x) => x !== c) : [...codigos, c])}>{c}{de && <small>{de.split(' ')[0]}</small>}</button>
        })}</div>
        {p.fijo && <p className="nota">El {p.fijo} no se puede quitar: ya le pusieron para su cumpleaños con ese código.</p>}
      </fieldset>
      {cuantos > 1 && <fieldset className="numeros empieza">
        <legend>¿Alguno empieza después?</legend>
        <div>{[...codigos].sort().map((c) => <button key={c} type="button" aria-pressed={tardios.includes(c)} aria-label={`El ${c} empieza después`} onClick={() => setDespues(tardios.includes(c) ? tardios.filter((x) => x !== c) : [...tardios, c])}>{c}</button>)}</div>
        {tardios.length > 0 && <Campo etiqueta="Se cobra desde" ayuda={nivela > 0 ? `Antes de ese día no se le cobra. Desde entonces nivela ${soles(nivela)}, sin mora, por mes o de una vez.` : undefined}>
          <input type="date" value={desde} min={p.inicio} max={p.fin} onChange={(e) => setDesde(e.target.value)} required />
        </Campo>}
      </fieldset>}
      <Campo etiqueta="Canastas"><select value={canastas} onChange={(e) => setCanastas(Number(e.target.value))}>{[0, 1, 2, 3, 4].map((x) => <option key={x}>{x}</option>)}</select></Campo>
      <Campo etiqueta="Sin mora hasta (opcional)" ayuda="Para quien entra tarde o tiene un permiso del coordinador: paga los días que debe a precio normal hasta esta fecha.">
        <input type="date" value={plazo} onChange={(e) => setPlazo(e.target.value)} />
      </Campo>
      <p className="nota">Cada código aporta {soles(p.cuotaDia)} al día y recibe una parte al final.{p.persona && cuantos !== p.persona.codigos.length && ' Al cambiarlo se recalcula todo desde el primer día: si aumenta, los días ya pasados le quedan como deuda con mora, salvo que marques que empieza después.'}</p>
    </Formulario>
  )
}

function Control({ sesion, reglas, conDepositos, anio, hecho }: { sesion: Sesion; reglas: Reglas; conDepositos: boolean; anio: DatosAnio; hecho: (texto: string) => void }) {
  const datos = useDatos()
  const [registros, setRegistros] = useState<Registro[]>([])
  const [accesos, setAccesos] = useState<Acceso[]>([])
  const [error, setError] = useState('')
  const [nombre, setNombre] = useState('')
  const [quien, setQuien] = useState('')
  const [dar, setDar] = useState<{ nombre: string; usuario: string; persona?: Persona }>()
  const coordinan = accesos.filter((a) => a.rol !== 'participante' && a.activo).map((a) => a.clave)
  const libres = anio.personas.filter((p) => p.activo && !coordinan.includes(p.clave)).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'))
  const elegido = libres.find((p) => p.clave === quien)
  useEffect(() => {
    const falla = (e: Error) => setError(mensajeError(e))
    const bajas = [datos.observarRegistros(setRegistros, falla), datos.observarAccesos(setAccesos, falla)]
    return () => bajas.forEach((b) => b())
  }, [datos])
  return (
    <>
      <Cabecera titulo="Control" texto="Reglas, años, accesos y todo lo que se hizo en el panel" />
      {error && <p className="error" role="alert">{error}</p>}
      <Pestanas lista={[
        { id: 'actividad', de: 'cuentas', nombre: 'Actividad', cuerpo: <>
          {registros.length === 0 ? <Vacio de="cuentas" titulo="Todavía no hay movimientos"><p>Aquí verás cada aprobación, rechazo y cambio, con quién lo hizo.</p></Vacio> : (
            <ul className="actividad">{registros.map((r) => (
              <li key={r.id}><span>{r.accion}</span><small>{r.nombre}, {new Date(r.cuando).toLocaleString('es-PE', { timeZone: 'America/Lima', dateStyle: 'medium', timeStyle: 'short' })}</small></li>
            ))}</ul>
          )}
        </> },
        { id: 'reglas', de: 'control', nombre: 'Reglas del ahorro', corto: 'Reglas', cuerpo: <>
          <FormReglas key={JSON.stringify(reglas)} sesion={sesion} reglas={reglas} conDepositos={conDepositos} />
        </> },
        { id: 'pagos', de: 'banco', nombre: 'Pagos y grupo', corto: 'Pagos', cuerpo: <FormPagos key={JSON.stringify(reglas)} sesion={sesion} reglas={reglas} listo={() => hecho('Datos guardados')} /> },
        { id: 'anios', de: 'cartilla', nombre: 'Años', cuerpo: <Anios key={reglas.desde} sesion={sesion} d={anio} listo={hecho} /> },
        { id: 'accesos', de: 'personas', nombre: 'Accesos al panel', corto: 'Accesos', cuerpo: <>
          <ul className="simple">{accesos.filter((a) => a.rol !== 'participante').map((a) => (
            <li key={a.uid}>
              <span>{a.nombre}<small>{a.rol === 'super' ? `Super administrador${a.clave ? ' y ahorra' : ''}${a.usuario ? `, usuario ${a.usuario}` : ''}` : a.activo ? `${a.clave ? 'Coordina y ahorra' : 'Coordinador'}${a.usuario ? `, usuario ${a.usuario}` : ''}` : 'Sin acceso'}</small></span>
              {a.rol !== 'super' && a.activo && a.usuario && <button className="enlace" onClick={() => setDar({ nombre: a.nombre, usuario: a.usuario!, persona: anio.personas.find((p) => p.clave === a.clave) })}>Contraseña nueva</button>}
              {a.rol !== 'super' && <button className="enlace" onClick={() => datos.cambiarAcceso(sesion, a, !a.activo).catch((e) => setError(mensajeError(e)))}>{a.activo ? 'Quitar acceso' : 'Devolver acceso'}</button>}
            </li>
          ))}</ul>
          <h3>Agregar coordinador</h3>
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
          {dar && (
            <Hoja titulo={dar.usuario ? `Contraseña de ${dar.nombre}` : 'Agregar coordinador'} cerrar={() => setDar(undefined)}>
              <DarUsuario sesion={sesion} nombre={dar.nombre} usuario={dar.usuario} sugerido={sugerirUsuario(dar.nombre, accesos.map((a) => a.usuario ?? ''))} persona={dar.persona} coordina listo={() => { setDar(undefined); setNombre(''); setQuien('') }} />
            </Hoja>
          )}
        </> },
      ]} />
    </>
  )
}

function FormReglas({ sesion, reglas, conDepositos }: { sesion: Sesion; reglas: Reglas; conDepositos: boolean }) {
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
  }
  return (
    <Formulario enviar={guardar} boton="Guardar reglas" enviando="Guardando…" bloqueado={!seguro}>
      <Campo etiqueta="Nombre del ahorro" ayuda="Se ve en el ingreso y en el panel."><input value={nombre} maxLength={40} onChange={(e) => setNombre(e.target.value)} required /></Campo>
      <div className="par">
        <Campo etiqueta="Empieza"><input type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} required /></Campo>
        <Campo etiqueta="Termina"><input type="date" value={fin} onChange={(e) => setFin(e.target.value)} required /></Campo>
        <Campo etiqueta="Aporte por día (S/)"><input inputMode="decimal" value={cuota} onChange={(e) => setCuota(e.target.value)} required /></Campo>
        <Campo etiqueta="Mora por día (S/)"><input inputMode="decimal" value={mora} onChange={(e) => setMora(e.target.value)} required /></Campo>
      </div>
      <div className="par">
        <Campo etiqueta="Interés en 1 cuota (%)"><input inputMode="decimal" value={interes} onChange={(e) => setInteres(e.target.value)} required /></Campo>
        <Campo etiqueta={`Interés de 2 a ${CUOTAS_CORTAS} cuotas (%)`}><input inputMode="decimal" value={cuotas} onChange={(e) => setCuotas(e.target.value)} required /></Campo>
        <Campo etiqueta={`Interés desde ${CUOTAS_CORTAS + 1} cuotas (%)`}><input inputMode="decimal" value={largas} onChange={(e) => setLargas(e.target.value)} required /></Campo>
        <Campo etiqueta="Comisión sobre los aportes (%)"><input inputMode="decimal" value={comision} onChange={(e) => setComision(e.target.value)} required /></Campo>
        <Campo etiqueta="Canasta, mínimo por mes (S/)"><input inputMode="decimal" value={canasta} onChange={(e) => setCanasta(e.target.value)} required /></Campo>
        <Campo etiqueta="Cumpleaños (S/)"><input inputMode="decimal" value={cumple} onChange={(e) => setCumple(e.target.value)} required /></Campo>
      </div>
      <Campo etiqueta="Interés mínimo del extraordinario (%)" ayuda={`Se puede pedir desde el ${fechaCorta(prestaDesde(reglas, true))}`}><input inputMode="decimal" value={extraordinario} onChange={(e) => setExtraordinario(e.target.value)} required /></Campo>
      <Campo etiqueta="Prestar hasta (% de lo aportado)" ayuda={`Se presta desde el ${fechaCorta(prestaDesde(reglas))}`}><input inputMode="decimal" value={prestamo} onChange={(e) => setPrestamo(e.target.value)} required /></Campo>
      <Campo etiqueta="La mora corre">
        <select value={corte} onChange={(e) => setCorte(e.target.value as Reglas['corte'])}>
          <option value="semanal">Si termina el domingo sin pagar</option>
          <option value="diario">Desde el día siguiente</option>
        </select>
      </Campo>
      <label className="casilla"><input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} /> Entiendo que esto recalcula las cuentas de todos, también lo ya pagado</label>
    </Formulario>
  )
}
