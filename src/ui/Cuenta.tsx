import { BASE } from '../rutas'
import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { cuotaEn, diasDe, diasTotales, estadoCuenta, porCorregir, sobra, soles } from '../dominio/dinero'
import { ahora, diasEntre, fechaCorta, hoyLima } from '../dominio/fechas'
import { anticipo, canastaDe, codigosTarde, deTemporada, esNivelar, esPara, festejadosDe, mesesCompletos, mesesDe, nombreCodigo, pagadoCumple, prestamosDe, recargoDe, reglasDe, retiroDe, tieneCanasta, topePrestamo } from '../dominio/fondos'
import { NIVELAR, type Deposito, type Grupo, type Persona, type Reglas, type Salida, type Solicitud } from '../dominio/tipos'
import { SalirMenu, FilaDeposito, Hoja, mensajeError, useDatos } from './comunes'
import { TarjetaFestejo, Torta, type DatosFestejo } from './Festejo'
import { Nivelar } from './Nivelar'
import { DESTINO, Recibo, SubirYape, type Pago } from './Subir'
import { Avance, Icono, Inicial, Titulo, type Pestana } from './Adornos'
import { Cartilla } from './Cartilla'
import { Avisos, Boleto, type Aviso } from './MiGanancia'
import { FilaPrestamo, nombreMes } from './Cuentas'
import { Cifra, Sello, Tacometro } from './Tablero'
import { CambiarFoto, Celebracion, CompletarDatos, Vacio, faltaDe, useLogro } from './Persona'
import { Guia, pasosCuenta, useGuia } from './Guia'
import { Reglamento } from './Reglas'
import { PedirPrestamo } from './Solicitudes'

/** La torta se abre sola una vez el día del cumpleaños; después, tocando la tarjeta. */
const vistaTorta = (clave: string, hoy: string, demo: boolean) => {
  try { return !demo && localStorage.getItem(`torta-${clave}`) === hoy } catch { return true }
}
const recordarTorta = (clave: string, hoy: string) => { try { localStorage.setItem(`torta-${clave}`, hoy) } catch { /* sin almacenamiento vuelve a abrirse */ } }

/** Se pide una vez por visita, no cada vez que se cambia de lado. */
const pedidos = new Set<string>()

export function Cuenta({ clave }: { clave: string }) {
  const datos = useDatos()
  const [persona, setPersona] = useState<Persona | null>()
  const [base, setReglas] = useState<Reglas>()
  const [depositosTodos, setDepositos] = useState<Deposito[]>()
  const [salidasTodas, setSalidas] = useState<Salida[]>()
  const [solicitudesTodas, setSolicitudes] = useState<Solicitud[]>([])
  // Sin definir mientras carga, para no pedir una foto que ya está
  const [foto, setFoto] = useState<string>()
  const [completando, setCompletando] = useState(false)
  const [completar, setCompletar] = useState(!datos.viendo && !pedidos.has(clave))
  const [torta, setTorta] = useState<boolean>()
  const [hoja, setHoja] = useState<'perfil' | 'reglas' | 'grupo' | 'nivelar'>()
  const [grupo, setGrupo] = useState<Grupo | null>(null)
  const [error, setError] = useState('')
  const [subir, setSubir] = useState<Pago>()
  const [vista, setVista] = useState('inicio')
  const [enviado, setEnviado] = useState(false)
  const [abierto, setAbierto] = useState<string>()
  const guia = useGuia(`cuenta-${clave}`, !datos.viendo)

  useEffect(() => {
    const falla = (e: Error) => setError(mensajeError(e))
    const bajas = [
      datos.observarPersona(clave, setPersona, falla),
      datos.observarReglas(setReglas, falla),
      datos.observarDepositosDe(clave, setDepositos, falla),
      datos.observarSalidasDe(clave, setSalidas, falla),
      datos.observarSolicitudesDe(clave, setSolicitudes, falla),
      datos.observarFotoDe(clave, setFoto),
      datos.observarGrupo(clave, setGrupo, () => {}),
    ]
    return () => bajas.forEach((b) => b())
  }, [datos, clave])

  const hoy = hoyLima()
  const desde = base?.desde
  const depositos = useMemo(() => desde === undefined ? undefined : depositosTodos && deTemporada(depositosTodos, desde), [depositosTodos, desde])
  const salidas = useMemo(() => desde === undefined ? undefined : salidasTodas && deTemporada(salidasTodas, desde), [salidasTodas, desde])
  const solicitudes = useMemo(() => deTemporada(solicitudesTodas, desde ?? 0), [solicitudesTodas, desde])
  const reglas = useMemo(() => base && persona ? reglasDe(base, persona) : undefined, [base, persona])
  const cuenta = useMemo(() => reglas && depositos && estadoCuenta(reglas, depositos, hoy), [reglas, depositos, hoy])

  const completos = useMemo(() => reglas && cuenta ? mesesCompletos(reglas, cuenta.pagadoHasta) : [], [reglas, cuenta])
  const [logro, cerrarLogro] = useLogro(`${clave}-${base?.inicio.slice(0, 4)}`, !datos.viendo && !!cuenta && !!persona?.activo, completos, (cuenta?.deuda ?? 0) > 0, nombreMes, datos.demo)

  if (error) return <main className="aviso"><h1>No se pudo abrir tu cuenta</h1><p>{error}</p><button className="boton" onClick={() => void datos.salir()}>{datos.viendo ? 'Volver al panel' : 'Cerrar sesión'}</button></main>
  if (persona === null)
    return <main className="aviso"><h1>No encontramos tu cuenta</h1><p>Habla con el coordinador.</p><button className="boton" onClick={() => void datos.salir()}>{datos.viendo ? 'Volver al panel' : 'Cerrar sesión'}</button></main>
  if (!persona || !base || !reglas || !depositos || !salidas || !cuenta) return <main className="aviso"><p>Cargando tu cuenta…</p></main>

  const enRevision = depositos.filter((d) => d.estado === 'revision').reduce((t, d) => t + d.monto, 0)
  const prestamos = prestamosDe(salidas, depositos, hoy)
  const canasta = canastaDe(base, persona, depositos, salidas, hoy)
  const cumples = (persona.activo ? grupo?.cumples ?? [] : []).filter((c) => !persona.codigos.includes(c.codigo))
  const puesto = (codigo: string) => depositos.some((d) => esPara(d, codigo) && (d.estado === 'aprobado' || d.estado === 'revision'))
  const pendientes = cumples.filter((c) => !puesto(c.codigo))
  const deposito = depositos.find((d) => d.id === abierto)
  const orden = depositos.filter((d) => !sobra(d, depositos)).sort((a, b) => b.creado - a.creado)
  const meta = reglas.cuotaDia * diasTotales(reglas)
  const deHoy = cuotaEn(reglas, hoy)
  const nivelar = persona.activo && cuenta.nivelar.toca ? cuenta.nivelar.falta : 0
  const paraNivelar = depositos.filter((d) => esNivelar(d) && (d.estado === 'aprobado' || d.estado === 'revision')).sort((a, b) => b.fecha.localeCompare(a.fecha))
  const dias = diasTotales(reglas)
  const lugar = (f: string) => Math.min(1, Math.max(0, diasEntre(reglas.inicio, f) / dias))
  const cortes = mesesDe(reglas).map((m, i) => (i === 0 ? 0 : lugar(`${m}-01`)))
  const marcas = cortes.map((c, i) => ({
    en: (c + (cortes[i + 1] ?? 1)) / 2,
    texto: new Date(`${mesesDe(reglas)[i]}-01T00:00:00Z`).toLocaleDateString('es-PE', { month: 'narrow', timeZone: 'UTC' }).toUpperCase(),
  }))
  const logrado = cuenta.dias.length / dias
  const enPlazo = persona.plazo >= hoy && hoy >= reglas.inicio && cuenta.faltaSemana > 0 && (cuenta.pagadoHasta ?? '') < hoy
  const debeHoy = !enPlazo && reglas.corte === 'diario' && hoy >= reglas.inicio && hoy <= reglas.fin && (cuenta.pagadoHasta ?? '') < hoy

  const vencido = prestamos.lista.find((x) => x.estado === 'vencido')

  const pagar = (x: Pago) => { setEnviado(false); setSubir(x) }
  const puede = (d: Deposito) => d.para === 'prestamo' ? prestamos.debe > 0 : d.para === 'canasta' ? persona.activo || persona.soloCanasta : persona.activo
  const corregibles = orden.filter((d) => puede(d) && porCorregir(d, depositos))
  const corregir = (d: Deposito) => { setAbierto(undefined); pagar({ para: d.para, monto: d.monto, referencia: d.referencia, corrige: d }) }
  const revisando = (para: Deposito['para']) => depositos.filter((d) => d.para === para && d.estado === 'revision').reduce((t, d) => t + d.monto, 0)
  const tituloDe = (d: Deposito) => d.para === 'cumple' ? `Cumpleaños de ${festejadosDe(d.referencia).map((x) => grupo?.cumples.find((c) => c.codigo === x)?.nombre.split(' ')[0] ?? `código ${x}`).join(', ')}` : esNivelar(d) ? 'Para nivelarme' : DESTINO[d.para].nombre
  const porMes = [...new Set(orden.map((d) => d.fecha.slice(0, 7)))].sort().reverse()
  const tope = topePrestamo(cuenta, base, prestamos.debe)
  const respuesta = [...solicitudes].sort((a, b) => b.creado - a.creado)[0]
  const pedido = solicitudes.find((s) => s.estado === 'pendiente')
  const enDias = (f: string) => { const n = diasEntre(hoy, f); return n === 0 ? 'hoy' : n === 1 ? 'mañana' : `en ${n} días` }

  const corta = (f: string) => fechaCorta(f).replace(/\.$/, '')

  const mio = persona.activo ? grupo?.cumples.find((c) => persona.codigos.includes(c.codigo)) : undefined
  const recibido = salidas.filter((s) => s.tipo === 'cumple' && s.estado === 'vigente').reduce((t, s) => t + s.monto, 0)
  const reunido = mio?.reunido ?? 0
  const recibira = mio && grupo ? Math.max(reunido, base.cumple * (grupo.participantes - 1)) : 0
  const faltan = mio ? diasEntre(hoy, mio.fecha) : NaN

  const festejo: DatosFestejo | undefined = mio && grupo && recibira > 0 && faltan <= 30 && (faltan >= -7 || recibido === 0)
    ? { nombre: persona.nombre.split(' ')[0], faltan, recibira, recibido, reunido, sorteo: !!mio.sorteo, pusieron: mio.pusieron ?? 0, de: grupo.participantes - 1 } : undefined
  // Quien ya recibió su cumpleaños y se retira, paga lo que le falta poner en los demás
  const porPoner = recibido > 0 ? cumples.map((c) => ({ codigo: c.codigo, monto: Math.max(0, base.cumple - pagadoCumple(depositos, c.codigo)) })).filter((c) => c.monto > 0) : []
  const esMiDia = festejo?.faltan === 0 && !festejo.sorteo

  const avisos: Aviso[] = []
  if (mio?.sorteo && persona.cumple === hoy.slice(5)) avisos.push({
    id: 'mi-dia', de: 'cumple', tono: 'calma', titulo: `¡Feliz cumpleaños, ${persona.nombre.split(' ')[0]}!`,
    detalle: recibido > 0 ? 'Ya recibiste el regalo del grupo.' : `El regalo del grupo te toca el ${corta(mio.fecha)}, por sorteo.`, boton: 'Ver', hacer: () => setVista('cumples'),
  })
  for (const d of corregibles) avisos.push({
    id: d.id, de: 'depositos', tono: 'rojo', titulo: `No se aprobó tu pago de ${soles(d.monto)}`,
    detalle: d.motivo || 'Revisa el comprobante y vuelve a enviarlo.', boton: 'Corregir', hacer: () => corregir(d),
  })
  if (nivelar > 0) {
    const enviado = paraNivelar.filter((d) => d.estado === 'revision').reduce((t, d) => t + d.monto, 0)
    const delMes = paraNivelar.filter((d) => d.estado === 'aprobado' && d.fecha.startsWith(hoy.slice(0, 7))).reduce((t, d) => t + d.monto, 0)
    avisos.push({
      id: 'nivelar', de: 'ganancia', tono: delMes > 0 || enviado > 0 ? 'calma' : 'ambar', titulo: `Nivela tu código ${nombreCodigo({ codigos: codigosTarde(persona) })}`,
      detalle: enviado > 0 ? `Tu pago de ${soles(enviado)} está en revisión.` : delMes > 0 ? `Este mes ya pusiste ${soles(delMes)}. Te faltan ${soles(nivelar)}.` : `Te faltan ${soles(nivelar)}, sin mora. Por mes o de una vez.`,
      ...(enviado < nivelar && { boton: 'Elegir', hacer: () => setHoja('nivelar') }),
    })
  }
  const enviadoPrestamo = revisando('prestamo')
  for (const x of prestamos.lista.filter((y) => y.debe > 0)) {
    const mal = x.estado === 'vencido'
    avisos.push({
      id: x.s.id, de: 'prestamo', tono: mal ? 'rojo' : 'ambar',
      titulo: mal ? 'Préstamo vencido' : 'Debes un préstamo', monto: x.debe,
      detalle: enviadoPrestamo > 0 ? `Tu pago de ${soles(enviadoPrestamo)} está en revisión.`
        : x.pasoLimite ? 'Se terminó el plazo de dos meses. Habla hoy con el coordinador.'
        : !mal ? `Vence el ${corta(x.s.vence)}, ${enDias(x.s.vence)}.`
        : x.recargo > 0 ? `Con recargo de ${soles(x.recargo)}. Hasta el ${corta(x.limite)}.`
        : `Paga hasta el ${corta(x.tolerancia)} o suben ${soles(recargoDe(x.s, x.debe))}.`,
      ...(persona.activo && enviadoPrestamo < prestamos.debe && { boton: 'Pagar', hacer: () => pagar({ para: 'prestamo', monto: x.debe }) }),
    })
  }
  if (tieneCanasta(persona) && canasta.debe > 0) {
    const enviada = revisando('canasta')
    avisos.push({
      id: 'canasta', de: 'canasta', tono: 'ambar', titulo: 'Te falta tu canasta', monto: canasta.debe,
      detalle: enviada > 0 ? `Tu pago de ${soles(enviada)} está en revisión.` : `Lo que va hasta ${nombreMes(hoy.slice(0, 7)).toLowerCase()}.`,
      ...(enviada < canasta.debe && { boton: 'Pagar', hacer: () => pagar({ para: 'canasta', monto: canasta.debe }) }),
    })
  }
  const cerca = pendientes.filter((c) => diasEntre(hoy, c.fecha) <= 15).sort((a, b) => a.fecha.localeCompare(b.fecha))
  if (cerca.length === 1) avisos.push({
    id: 'cumple', de: 'cumple', tono: 'ambar', titulo: `${cerca[0].sorteo ? 'Regalo para' : 'Cumpleaños de'} ${cerca[0].nombre.split(' ')[0]}`, monto: base.cumple,
    detalle: cerca[0].fecha < hoy ? `Fue el ${corta(cerca[0].fecha)}.` : `${cerca[0].sorteo ? 'Le toca' : 'Es'} el ${corta(cerca[0].fecha)}, ${enDias(cerca[0].fecha)}.`,
    boton: 'Pagar', hacer: () => pagar({ para: 'cumple', monto: base.cumple, referencia: cerca[0].codigo }),
  })
  else if (cerca.length > 1) avisos.push({
    id: 'cumple', de: 'cumple', tono: 'ambar', titulo: `${cerca.length} cumpleaños por poner`, monto: base.cumple * cerca.length,
    detalle: cerca.map((c) => c.nombre.split(' ')[0]).join(', '), boton: 'Pagar', hacer: () => pagar({ para: 'cumple', monto: base.cumple * cerca.length, referencia: cerca.map((c) => c.codigo).join(',') }),
  })
  if (persona.activo && prestamos.debe === 0) {
    if (pedido) avisos.push({ id: 'pedido', de: 'prestamo', tono: 'calma', titulo: `Pediste ${soles(pedido.monto)}`, detalle: 'El coordinador todavía no responde.', boton: 'Ver', hacer: () => setVista('prestamos') })
    else if (respuesta?.estado === 'rechazada' && ahora() - respuesta.creado < 15 * 86400000) avisos.push({ id: 'respuesta', de: 'mensaje', tono: 'calma', titulo: 'No se aprobó tu préstamo', detalle: respuesta.respuesta || 'Habla con el coordinador.', boton: 'Ver', hacer: () => setVista('prestamos') })
    else if (tope >= 1000) avisos.push({ id: 'pedir', de: 'prestamo', tono: 'calma', titulo: 'No debes préstamos', detalle: `Puedes pedir hasta ${soles(tope)}.`, boton: 'Pedir', hacer: () => setVista('prestamos') })
  }

  const vistas: (Omit<Pestana, 'cuerpo'> & { cuerpo?: ReactNode })[] = [
    { id: 'inicio', de: 'resumen', nombre: 'Inicio', corto: 'Inicio' },
    { id: 'cartilla', de: 'cartilla', nombre: 'Mi cartilla', corto: 'Cartilla' },
    {
      id: 'depositos', de: 'depositos', nombre: 'Mis pagos', corto: 'Pagos',
      cuerpo: orden.length === 0
        ? <Vacio de="depositos" titulo="Aquí verás tus pagos"><p>Cada comprobante que subas aparecerá con su estado: en revisión o aprobado.</p>{persona.activo && <button className="boton" onClick={() => pagar({})}>Subir mi primer comprobante</button>}</Vacio>
        : <>
          <button type="button" className="boton enviar-pago" onClick={() => pagar({})}><Icono de="foto" />Enviar otro comprobante</button>
          {porMes.map((m) => {
            const suyos = orden.filter((d) => d.fecha.startsWith(m)).sort((a, b) => b.fecha.localeCompare(a.fecha) || b.creado - a.creado)
            return (
              <section key={m} className="mes-pagos">
                <h3>{nombreMes(m)}<span>{soles(suyos.filter((d) => d.estado === 'aprobado').reduce((t, d) => t + d.monto, 0))} aprobados</span></h3>
                <ul className="lista pagos">{suyos.map((d) => <FilaDeposito key={d.id} d={d} titulo={tituloDe(d)} abrir={() => setAbierto(d.id)} />)}</ul>
              </section>
            )
          })}
        </>,
    },
  ]
  if (persona.activo || prestamos.lista.length > 0) vistas.push({
    id: 'prestamos', de: 'prestamo', nombre: 'Mis préstamos', corto: 'Préstamos',
    cuerpo: <>
      {prestamos.debe > 0 && <div className="debo">
        <p>Debes, con el interés incluido<strong>{soles(prestamos.debe)}</strong></p>
        {persona.activo && <button className="boton" onClick={() => pagar({ para: 'prestamo', monto: prestamos.debe })}>Pagar</button>}
      </div>}
      {persona.activo && vencido && <p className="alerta">{vencido.pasoLimite ? 'Se terminó el plazo de dos meses. Habla hoy con el coordinador.' : vencido.recargo > 0 ? `Pasó el mes y la semana de tolerancia: se sumaron ${soles(vencido.recargo)}. Paga hasta el ${fechaCorta(vencido.limite)}; después sales del grupo.`
        : `Ya pasó el mes. Paga hasta el ${fechaCorta(vencido.tolerancia)} o se sumarán ${soles(recargoDe(vencido.s, vencido.debe))}.`}</p>}
      {prestamos.lista.length > 0 && <ul className="lista">{prestamos.lista.map((x) => <FilaPrestamo key={x.s.id} x={x} />)}</ul>}
      <PedirPrestamo persona={persona} tope={tope} reglas={base} solicitudes={solicitudes} />
    </>,
  })
  if (tieneCanasta(persona)) vistas.push({
    id: 'canasta', de: 'canasta', nombre: 'Mi canasta', corto: 'Canasta',
    cuerpo: <>
      <Avance valor={canasta.pagado} total={canasta.meta} texto={`${soles(canasta.pagado)} de ${soles(canasta.meta)}${persona.canastas > 1 ? `, para ${persona.canastas} canastas` : ''}`} />
      <ol className="canastas">{canasta.meses.map((m, i) => (
        <li key={m} className={i < canasta.cubiertos ? 'pagada' : m <= hoy.slice(0, 7) ? 'falta' : ''}>{nombreMes(m).slice(0, 3)}<span className="oculto">{i < canasta.cubiertos ? 'pagado' : m <= hoy.slice(0, 7) ? 'falta' : 'por venir'}</span></li>
      ))}</ol>
      <div className="debo">
        <p>{canasta.debe > 0 ? 'Te falta hasta este mes' : 'Estás al día. Cada mes son'}<strong>{soles(canasta.debe || canasta.cuota)}</strong></p>
        {canasta.pagado < canasta.meta && <button className="boton" onClick={() => pagar({ para: 'canasta', monto: canasta.debe || canasta.cuota })}>{canasta.debe > 0 ? 'Pagar' : 'Adelantar'}</button>}
      </div>
    </>,
  })
  if (cumples.length > 0) vistas.push({
    id: 'cumples', de: 'cumple', nombre: 'Cumpleaños', corto: 'Cumples',
    cuerpo: <>
      {mio && <div className="debo festejo"><p>{mio.sorteo ? 'Por sorteo te toca' : 'El tuyo es'} el {corta(mio.fecha)}. {recibido > 0 ? 'Recibiste' : 'Vas a recibir, si todos ponen'}<strong>{soles(recibido || recibira)}</strong></p>{recibido === 0 && <p className="junto">Ya hay<b>{soles(reunido)}</b></p>}</div>}
      {pendientes.length > 1 && <div className="debo">
        <p>Te faltan {pendientes.length} cumpleaños<small>Paga varios con un solo comprobante.</small></p>
        <button type="button" className="boton" onClick={() => pagar({ para: 'cumple', monto: base.cumple * pendientes.length, referencia: pendientes.map((c) => c.codigo).join(',') })}>Elegir y pagar</button>
      </div>}
      <ul className="simple cumples">{[...cumples.filter((c) => c.fecha < hoy && !puesto(c.codigo)), ...cumples.filter((c) => c.fecha >= hoy)].map((c) => (
      <li key={c.codigo}><Inicial nombre={c.nombre} /><span>{c.nombre}<small>{fechaCorta(c.fecha)}{c.fecha >= hoy && `, ${enDias(c.fecha)}`}{c.sorteo && ' (sorteo)'}</small></span>
        {puesto(c.codigo) ? <span className="marca">Enviado</span> : <button type="button" className={`boton chico ${diasEntre(hoy, c.fecha) > 15 ? 'secundario' : ''}`} onClick={() => pagar({ para: 'cumple', monto: base.cumple, referencia: c.codigo })}>Pagar {soles(base.cumple)}</button>}</li>
    ))}</ul>
    </>,
  })

  return (
    <main className={`cuenta ${esMiDia ? 'mi-dia' : ''}`} data-vista={vista}>
      <header className="saludo portada">
        <div className="saludo-marca">
        <img className="marca-logo" src={`${BASE}logo.webp`} width="92" height="92" alt="ESYSVA Perú" />
        <button className="mi-foto" onClick={() => setHoja('perfil')} aria-label={foto ? 'Mi foto' : 'Poner mi foto'}><Inicial nombre={persona.nombre} foto={foto} /><span aria-hidden="true">+</span></button>
        <p><strong>{esMiDia ? '¡Feliz día' : 'Hola'}, {persona.nombre.split(' ')[0]}{esMiDia && '!'}</strong>{persona.codigos.length > 1 ? 'Códigos' : 'Código'} {nombreCodigo(persona)}{grupo && (grupo.lista ? <button type="button" className="somos" onClick={() => setHoja('grupo')}><span className="ver-los">Ver los </span>{grupo.participantes} participantes</button> : <span className="somos">{grupo.participantes} participantes</span>)}</p>
        <button type="button" className="salir ayuda" onClick={guia.abrir} aria-label="Ver la guía"><Icono de="ayuda" /><span>Guía</span></button>
        <SalirMenu clase="salir" />
        </div>
        <Tacometro valor={logrado} esperado={lugar(hoy)} cortes={[...cortes, 1]} marcas={marcas}
          texto={`Llevas ${soles(cuenta.aportado)} de ${soles(meta)}, el ${Math.round(logrado * 100)}% del año`}>
          <strong><Cifra monto={cuenta.aportado} /></strong>
          <span>de {soles(meta)}</span>
        </Tacometro>
        <div className="saludo-texto">
        <h1>{!persona.activo ? (persona.soloCanasta ? 'Sigues con tu canasta' : 'Ya no estás en el ahorro') : cuenta.deuda > 0 ? `Tienes ${soles(cuenta.deuda)} atrasados` : hoy < reglas.inicio ? `Empezamos el ${fechaCorta(reglas.inicio)}` : enPlazo ? `Te faltan ${soles(cuenta.faltaSemana)} para igualarte` : prestamos.debe > 0 || canasta.debe > 0 ? 'Aportes al día' : 'Estás al día'}</h1>
        <p>
          {!persona.activo
            ? !persona.soloCanasta ? 'Si tienes alguna duda, habla con el coordinador.'
              : canasta.debe > 0 ? `Te falta ${soles(canasta.debe)} hasta este mes.` : 'Estás al día con tu canasta.'
            : cuenta.deuda > 0
            ? `${cuenta.diasVencidos} ${cuenta.diasVencidos === 1 ? 'día' : 'días'} sin aportar. El monto ya incluye la mora.${debeHoy ? ` Falta además el aporte de hoy, ${soles(deHoy.cuotaDia)}.` : ''}`
            : enPlazo
              ? `Tienes hasta el ${fechaCorta(persona.plazo)} para pagarlos sin mora. Incluye esta semana.`
            : debeHoy
              ? `Falta tu aporte de hoy: ${soles(deHoy.cuotaDia)} hasta la medianoche, después ${soles(deHoy.cuotaDia + deHoy.moraDia)}.`
            : cuenta.faltaSemana > 0
              ? reglas.corte === 'diario' ? `Ya pagaste hoy. Si quieres adelantar, con ${soles(cuenta.faltaSemana)} completas la semana.` : `Te falta ${soles(cuenta.faltaSemana)} para completar esta semana.`
              : hoy < reglas.inicio
                ? `El aporte es de ${soles(deHoy.cuotaDia)} por día. Puedes adelantar.`
                : 'Ya pagaste todos los días hasta hoy.'}
        </p>
        {enRevision > 0 && !enviado && <p className="enviado">{soles(enRevision)} en revisión, todavía sin sumar.</p>}
        <div className="dos-botones">
          {(persona.activo || persona.soloCanasta) && <button className="boton claro" onClick={() => pagar({})}>Subir mi comprobante</button>}
          <button className="boton secundario" onClick={() => setHoja('reglas')}>Reglas</button>
        </div>
        {enviado && (
          <Sello>Enviado. Sumará a tu ahorro cuando el coordinador lo apruebe.</Sello>
        )}
        </div>
        {festejo && <TarjetaFestejo f={festejo} abrir={() => setTorta(true)} />}
        {persona.activo && <Boleto retiro={retiroDe(cuenta, base, prestamos.debe, porPoner)} a={anticipo(base, persona, cuenta, prestamos.debe, grupo?.ganancia)} r={reglas} c={cuenta} prestamos={prestamos.lista} canasta={tieneCanasta(persona) ? canasta.pagado : 0} />}
        <Avisos avisos={[...avisos.filter((a) => a.tono === 'rojo'), ...avisos.filter((a) => a.tono !== 'rojo')]} />
        <dl className="datos">
          {enRevision > 0 && <div className="solo-ancho"><dt>En revisión</dt><dd>{soles(enRevision)}</dd></div>}
          {cuenta.pagadoHasta && <div><dt>Pagado hasta</dt><dd>{fechaCorta(cuenta.pagadoHasta)}</dd></div>}
          <div><dt>Mora pagada</dt><dd>{soles(cuenta.mora)}</dd></div>
          {cuenta.saldoAFavor > 0 && <div><dt>Saldo a favor</dt><dd>{soles(cuenta.saldoAFavor)}</dd></div>}
          {persona.activo && reglas.antes && !cuenta.nivelar.toca && <div><dt>Código {nombreCodigo({ codigos: codigosTarde(persona) })} desde</dt><dd>{fechaCorta(reglas.antes.desde)}</dd></div>}
          <div className="solo-ancho"><dt>Termina</dt><dd>{fechaCorta(reglas.fin)}</dd></div>
          {grupo && <div className="solo-ancho"><dt>Participan</dt><dd>{grupo.participantes} personas</dd></div>}
          {grupo?.codigos && <div className="solo-ancho"><dt>Códigos</dt><dd>{grupo.codigos}</dd></div>}
          {grupo && <div><dt>Todo el grupo</dt><dd>{soles(grupo.total)}</dd></div>}
        </dl>
      </header>

      <section className="tarjeta zona-cartilla">
        <div className="titulo-fila con-salir"><Titulo de="cartilla">Mi cartilla</Titulo><SalirMenu clase="salir" /></div>
        <Cartilla c={cuenta} reglas={reglas} activo={persona.activo} hoy={hoy} />
      </section>

      <nav className="menu" aria-label="Secciones">
        {vistas.map((x) => (
          <button key={x.id} className={`ir-${x.id}`} aria-current={x.id === vista ? 'page' : undefined} onClick={() => setVista(x.id)}>
            <Icono de={x.de} /><span>{x.corto}</span>
          </button>
        ))}
      </nav>
      {vistas.filter((x) => x.cuerpo).map((x) => (
        <section key={x.id} className={`tarjeta detalle v-${x.id}`}>
          <div className="titulo-fila con-salir"><Titulo de={x.de}>{x.nombre}</Titulo><SalirMenu clase="salir" /></div>
          <div className="rueda">{x.cuerpo}</div>
        </section>
      ))}

      {subir && (
        <SubirYape inicial={subir} clave={clave} soloCanasta={!persona.activo} reglas={reglas} nivelar={nivelar} previos={depositosTodos!} temporada={depositos}
          prestamo={prestamos.debe} canasta={tieneCanasta(persona) ? canasta.debe || canasta.cuota : base.canastaMes} sinCanasta={!tieneCanasta(persona)} cumple={base.cumple} cumples={pendientes}
          cerrar={() => setSubir(undefined)} listo={() => { setSubir(undefined); setEnviado(true) }} />
      )}
      {hoja === 'nivelar' && nivelar > 0 && <Nivelar persona={persona} reglas={base} nivelar={cuenta.nivelar} ultimo={paraNivelar[0]?.monto} hoy={hoy} cerrar={() => setHoja(undefined)}
        pagar={(monto) => { setHoja(undefined); pagar({ para: 'ahorro', monto, referencia: NIVELAR }) }} />}
      {hoja === 'reglas' && <Hoja titulo={`Reglas del ${base.nombre}`} cerrar={() => setHoja(undefined)}><Reglamento r={base} codigos={persona.codigos.length} tope={persona.activo ? tope : undefined} canastas={1} participantes={grupo?.participantes} guia={persona.activo ? () => { setHoja(undefined); guia.abrir() } : undefined} /></Hoja>}
      {hoja === 'grupo' && grupo?.lista && (
        <Hoja titulo="Quiénes participan" cerrar={() => setHoja(undefined)}>
          <p className="nota">{grupo.participantes} personas y {grupo.codigos} códigos. Cada código pone {soles(base.cuotaDia)} al día.</p>
          <ul className="simple directorio">{grupo.lista.map((x) => {
            const yo = x.codigos[0] === persona.codigos[0]
            return <li key={x.codigos[0]} className={yo ? 'yo' : ''}><Inicial nombre={x.nombre} foto={yo ? foto : undefined} /><span>{x.nombre}{yo && <small>Eres tú</small>}</span>
              <span className="placas" aria-label={`${x.codigos.length > 1 ? 'Códigos' : 'Código'} ${nombreCodigo(x)}`}>{[...x.codigos].sort().map((c) => <b key={c}>{c}</b>)}</span></li>
          })}</ul>
        </Hoja>
      )}
      {hoja === 'perfil' && (
        <Hoja titulo={persona.nombre} cerrar={() => setHoja(undefined)}>
          <CambiarFoto clave={clave} nombre={persona.nombre} foto={foto} />
          <p className="nota">Tu foto la ven solo tú y el coordinador.</p>
          <dl className="datos">
            <div><dt>{persona.codigos.length > 1 ? 'Códigos' : 'Código'}</dt><dd>{nombreCodigo(persona)}</dd></div>
            <div><dt>Usuario</dt><dd>{persona.usuario}</dd></div>
            <div><dt>Celular</dt><dd>{persona.celular || 'Falta'}</dd></div>
            <div><dt>Cumpleaños</dt><dd>{persona.cumple ? `${Number(persona.cumple.slice(3))} de ${nombreMes(`2027-${persona.cumple.slice(0, 2)}`).toLowerCase()}` : 'Falta'}</dd></div>
            <div><dt>Meses completos</dt><dd>{completos.length}</dd></div>
          </dl>
          {(!persona.celular || !persona.cumple) && <button type="button" className="boton" onClick={() => { setHoja(undefined); setCompletar(true) }}>Completar mis datos</button>}
        </Hoja>
      )}
      {guia.abierta && persona.activo ? <Guia pasos={pasosCuenta({ nombre: persona.nombre.split(' ')[0], r: base, cuota: deHoy.cuotaDia, canasta: tieneCanasta(persona), cumples: cumples.length > 0 })} cerrar={() => { guia.cerrar(); setVista('inicio') }} />
        : festejo && (torta ?? (esMiDia && !datos.viendo && !vistaTorta(clave, hoy, datos.demo))) ? <Torta f={festejo} cerrar={() => { if (!datos.viendo) recordarTorta(clave, hoy); setTorta(false) }} />
        : completar && persona.activo && foto !== undefined && (completando || faltaDe(persona, foto).length > 0) ? <CompletarDatos persona={persona} foto={foto} abierto={() => setCompletando(true)} cerrar={() => { pedidos.add(clave); setCompletar(false); setCompletando(false) }} />
        : logro && <Celebracion logro={logro} cerrar={cerrarLogro} />}
      {deposito && (
        <Hoja titulo="Tu pago" cerrar={() => setAbierto(undefined)}>
          <Recibo d={deposito} titulo={tituloDe(deposito)} dias={deposito.para === 'ahorro' && !esNivelar(deposito) && (deposito.estado === 'revision' || deposito.estado === 'aprobado') ? diasDe(reglas, depositos, deposito, hoy) : undefined} corregir={corregibles.includes(deposito) ? () => corregir(deposito) : undefined} otro={persona.activo || persona.soloCanasta ? () => { setAbierto(undefined); pagar({}) } : undefined} />
        </Hoja>
      )}
    </main>
  )
}
