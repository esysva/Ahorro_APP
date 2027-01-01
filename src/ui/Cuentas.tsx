import { Inicial, Pestanas } from './Adornos'
import { useMemo, useState } from 'react'
import { aCentimos, soles, type EstadoCuenta } from '../dominio/dinero'
import { diasEntre, fechaCorta, hoyLima, sumarDias } from '../dominio/fechas'
import {
  DIAS_TOLERANCIA, balance, canastaDe, cierre, cumplesDe, finDeMes, interesDe, mesesDe, nombreCodigo, pagadoCumple, recargoDe, retiroDe, tieneCanasta,
  topePrestamo, unMesDespues, type EstadoPrestamo,
} from '../dominio/fondos'
import type { Deposito, Persona, Reglas, Salida, Sesion, Solicitud } from '../dominio/tipos'
import { Cabecera, Campo, Formulario, Hoja, mensajeError, useDatos } from './comunes'
import type { Fila } from './Panel'
import { FilaSolicitud } from './Solicitudes'
import { ReporteMes } from './Reporte'
import { MesesCumple } from './Sorteo'

export const nombreMes = (mes: string) =>
  new Date(`${mes}-01T00:00:00Z`).toLocaleDateString('es-PE', { month: 'long', timeZone: 'UTC' })

export interface Todo {
  sesion: Sesion
  reglas: Reglas
  filas: Fila[]
  depositos: Deposito[]
  salidas: Salida[]
  hoy: string
}
type Parte = 'mes' | 'prestamos' | 'canastas' | 'cumples' | 'balance'
const PARTES: [Parte, string][] = [['mes', 'Mes'], ['prestamos', 'Préstamos'], ['canastas', 'Canastas'], ['cumples', 'Cumpleaños'], ['balance', 'Balance']]

type Pedidos = { pedidos: Solicitud[]; abrirPedido: (id: string) => void }

export function Cuentas(t: Todo & Pedidos & { elegir: (clave: string) => void }) {
  const [parte, setParte] = useState<Parte>(t.pedidos.length > 0 ? 'prestamos' : 'mes')
  const [estado, setEstado] = useState('')
  async function excel() {
    setEstado('Preparando…')
    try {
      await (await import('./excel')).descargarExcel(t)
      setEstado('')
    } catch (e) {
      setEstado(mensajeError(e))
    }
  }
  return (
    <>
      <Cabecera titulo="Cuentas" texto="Mes a mes, préstamos, canastas, cumpleaños y cierre"><button className="boton secundario chico" disabled={estado === 'Preparando…'} onClick={() => void excel()}>Descargar Excel</button></Cabecera>
      {estado && <p role="status">{estado}</p>}
      <div className="opciones deslizar">
        {PARTES.map(([p, n]) => <button key={p} aria-pressed={parte === p} onClick={() => setParte(p)}>{n}{p === 'balance' && <span className="largo"> y cierre</span>}</button>)}
      </div>
      {parte === 'mes' && <Mes {...t} />}
      {parte === 'prestamos' && <Prestamos {...t} />}
      {parte === 'canastas' && <Canastas {...t} />}
      {parte === 'cumples' && <Cumples {...t} />}
      {parte === 'balance' && <Balance {...t} />}
    </>
  )
}

/** La misma cuadrícula mensual del Excel: un color por día. */
export function estadoDia(f: { p: Pick<Persona, 'activo'>; c: Pick<EstadoCuenta, 'dias' | 'diasVencidos'> }, r: Reglas, fecha: string): '' | 'pagado' | 'mora' | 'debe' {
  const i = diasEntre(r.inicio, fecha)
  if (i < 0 || fecha > r.fin) return ''
  if (i < f.c.dias.length) return f.c.dias[i] ? 'mora' : 'pagado'
  return f.p.activo && i < f.c.dias.length + f.c.diasVencidos ? 'debe' : ''
}
export const diasDelMes = (mes: string) => {
  const n = Number(finDeMes(mes).slice(8))
  return Array.from({ length: n }, (_, i) => sumarDias(`${mes}-01`, i))
}

function Mes({ filas, reglas, hoy, depositos, salidas }: Todo) {
  const [reporte, setReporte] = useState(false)
  const meses = mesesDe(reglas)
  const [mes, setMes] = useState(meses.filter((m) => m <= hoy.slice(0, 7)).at(-1) ?? meses[0])
  const dias = diasDelMes(mes)
  const LETRA = { pagado: 'pagado', mora: 'pagado con mora', debe: 'no aportó', '': 'sin datos' }
  return (
    <section className="tarjeta mes">
      <Campo etiqueta="Mes">
        <select value={mes} onChange={(e) => setMes(e.target.value)}>
          {meses.map((m) => <option key={m} value={m}>{nombreMes(m)} {m.slice(0, 4)}</option>)}
        </select>
      </Campo>
      <button type="button" className="boton secundario chico" onClick={() => setReporte(true)}>Reporte para el grupo</button>
      {reporte && <ReporteMes reglas={reglas} personas={filas.map((f) => f.p)} depositos={depositos} salidas={salidas} hoy={hoy} mes={mes} cerrar={() => setReporte(false)} />}
      <div className="rejilla" tabIndex={0} role="region" aria-label="Aportes por día">
        <table style={{ '--filas': filas.length } as React.CSSProperties}>
          <thead><tr><th scope="col">Persona</th>{dias.map((d) => <th scope="col" key={d} className={`${d === hoy ? 'hoy' : ''} ${Number(d.slice(8)) % 5 ? 'intermedio' : ''}`}><span>{Number(d.slice(8))}</span></th>)}</tr></thead>
          <tbody>
            {filas.filter((f) => f.p.activo || f.c.dias.length > 0).map((f) => (
              <tr key={f.p.clave}>
                <th scope="row">{f.p.nombre}<small>{nombreCodigo(f.p)}</small></th>
                {dias.map((d) => {
                  const e = estadoDia(f, reglas, d)
                  return <td key={d} className={e} title={`${fechaCorta(d)}: ${LETRA[e]}`}>{e === 'mora' ? 'M' : e === 'debe' ? '×' : ''}<span className="oculto">{LETRA[e]}</span></td>
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="leyenda"><span className="l-pagada">Aportó</span><span className="l-mora">Aportó con mora (M)</span><span className="l-debe">No aportó (×)</span></p>
    </section>
  )
}

export function FilaPrestamo({ x, nombre, abrir }: { x: EstadoPrestamo; nombre?: string; abrir?: () => void }) {
  const texto = { pagado: 'Pagado', activo: 'Activo', vencido: 'Vencido' }[x.estado]
  const cuerpo = (
    <>
      <span className="fila-texto">
        <strong>{nombre ?? `Préstamo de ${soles(x.s.monto)}`}</strong>
        <small>{nombre && `${soles(x.s.monto)}, `}{fechaCorta(x.s.fecha)}, {x.estado === 'vencido' ? `venció ${fechaCorta(x.s.vence)}${x.recargo > 0 ? `, con ${soles(x.recargo)} de recargo` : ''}, último plazo ${fechaCorta(x.limite)}` : `vence ${fechaCorta(x.s.vence)}`}</small>
      </span>
      <span className="fila-fin">
        <strong className={x.estado === 'vencido' ? 'debe' : ''}>{soles(x.debe || x.total)}</strong>
        <span className={`marca ${{ pagado: 'aprobado', activo: 'revision', vencido: 'rechazado' }[x.estado]}`}>{texto}</span>
      </span>
      <span className={`progreso ${x.estado}`} aria-hidden="true"><i style={{ width: `${Math.min(100, (x.pagado / x.total) * 100)}%` }} /></span>
    </>
  )
  return <li>{abrir ? <button type="button" className="fila con-progreso" onClick={abrir}>{cuerpo}</button> : <div className="fila con-progreso">{cuerpo}</div>}</li>
}

function Prestamos(t: Todo & Pedidos) {
  const [nuevo, setNuevo] = useState(false)
  const [abierto, setAbierto] = useState<string>()
  const b = useMemo(() => balance(t.reglas, t.filas.map((f) => f.p), t.depositos, t.salidas, t.hoy), [t.reglas, t.filas, t.depositos, t.salidas, t.hoy])
  const orden = { vencido: 0, activo: 1, pagado: 2 }
  const todos = t.filas
    .flatMap((f) => f.prestamos.lista.map((x) => ({ x, p: f.p })))
    .sort((a, c) => orden[a.x.estado] - orden[c.x.estado] || c.x.s.fecha.localeCompare(a.x.s.fecha))
  const elegido = todos.find((y) => y.x.s.id === abierto)
  return (
    <section className="tarjeta">
      <dl className="datos tiles">
        <div><dt>Disponible para prestar</dt><dd>{soles(b.disponible)}</dd></div>
        <div><dt>Por cobrar</dt><dd>{soles(b.porCobrarPrestamos)}</dd></div>
        <div><dt>Intereses ganados</dt><dd>{soles(b.intereses)}</dd></div>
      </dl>
      {t.pedidos.length > 0 && (
        <>
          <p className="etiqueta">Pedidos por responder</p>
          <ul className="lista">{t.pedidos.map((s) => <FilaSolicitud key={s.id} s={s} nombre={t.filas.find((f) => f.p.clave === s.clave)?.p.nombre ?? 'Sin nombre'} abrir={() => t.abrirPedido(s.id)} />)}</ul>
        </>
      )}
      <div className="titulo-fila subtitulo"><h2>Préstamos</h2><button className="boton chico" onClick={() => setNuevo(true)}>Registrar préstamo</button></div>
      {todos.length === 0 ? <p className="nota">Aún no hay préstamos.</p> : (
        <ul className="lista prestamos">{todos.map(({ x, p }) => <FilaPrestamo key={x.s.id} x={x} nombre={p.nombre} abrir={() => setAbierto(x.s.id)} />)}</ul>
      )}
      {nuevo && <Hoja titulo="Registrar préstamo" cerrar={() => setNuevo(false)}><FormPrestamo {...t} disponible={b.disponible} listo={() => setNuevo(false)} /></Hoja>}
      {elegido && (
        <Hoja titulo={`Préstamo de ${elegido.p.nombre}`} cerrar={() => setAbierto(undefined)}>
          <dl className="datos">
            <div><dt>Prestado</dt><dd>{soles(elegido.x.s.monto)}</dd></div>
            <div><dt>Interés</dt><dd>{soles(elegido.x.s.interes)}</dd></div>
            {elegido.x.recargo > 0 && <div><dt>Recargo por atraso</dt><dd>{soles(elegido.x.recargo)}</dd></div>}
            <div><dt>Pagado</dt><dd>{soles(elegido.x.pagado)}</dd></div>
            <div><dt>Falta</dt><dd>{soles(elegido.x.debe)}</dd></div>
            <div><dt>Vence</dt><dd>{fechaCorta(elegido.x.s.vence)}</dd></div>
            {elegido.x.debe > 0 && <div><dt>Último plazo</dt><dd>{fechaCorta(elegido.x.limite)}</dd></div>}
          </dl>
          {elegido.x.estado === 'vencido' && elegido.x.recargo === 0 && elegido.p.activo && <p className="alerta">Ya venció. Si no paga hasta el {fechaCorta(elegido.x.tolerancia)}, se suma un recargo de {soles(recargoDe(elegido.x.s, elegido.x.debe))}.</p>}
          {elegido.x.pasoLimite && elegido.p.activo && <p className="alerta">Pasaron los dos meses sin pagar. Según la regla, toca retirarlo del grupo desde su ficha.</p>}
          <p className="nota">El pago entra como depósito para préstamo: la persona sube su comprobante, o tú lo registras como efectivo.</p>
          <Anular sesion={t.sesion} p={elegido.p} x={elegido.x.s} listo={() => setAbierto(undefined)} />
        </Hoja>
      )}
    </section>
  )
}

function FormPrestamo(t: Todo & { disponible: number; listo: () => void }) {
  const datos = useDatos()
  const activos = t.filas.filter((f) => f.p.activo)
  const [clave, setClave] = useState('')
  const [monto, setMonto] = useState('')
  const [fecha, setFecha] = useState(t.hoy)
  const [seguro, setSeguro] = useState(false)
  const f = activos.find((x) => x.p.clave === clave)
  const tope = f ? topePrestamo(f.c, t.reglas, f.prestamos.debe) : 0
  const c = aCentimos(monto) ?? 0
  const interes = interesDe(c, t.reglas.interesPct)
  const excede = !!f && c > tope
  return (
    <Formulario boton="Registrar préstamo" enviando="Registrando…" bloqueado={excede && !seguro} enviar={async () => {
      if (!f) throw new Error('Elige a la persona.')
      if (!c) throw new Error('Escribe un monto válido, por ejemplo 300.')
      if (c > t.disponible) throw new Error(`No alcanza: hay ${soles(t.disponible)} disponibles para prestar.`)
      await datos.registrarSalida(t.sesion, f.p, { tipo: 'prestamo', fecha, monto: c, interes, vence: unMesDespues(fecha) })
      t.listo()
    }}>
      <Campo etiqueta="Persona">
        <select value={clave} onChange={(e) => { setClave(e.target.value); setSeguro(false) }} required>
          <option value="">Sin elegir</option>
          {activos.map((x) => <option key={x.p.clave} value={x.p.clave}>{x.p.nombre}</option>)}
        </select>
      </Campo>
      {f && <p className="nota">Aportó {soles(f.c.aportado)}{f.prestamos.debe > 0 && ` y debe ${soles(f.prestamos.debe)} de préstamos`}. Puede pedir hasta {soles(tope)}.</p>}
      <Campo etiqueta="Monto en soles"><input inputMode="decimal" value={monto} onChange={(e) => { setMonto(e.target.value); setSeguro(false) }} required /></Campo>
      <Campo etiqueta="Fecha"><input type="date" max={hoyLima()} value={fecha} onChange={(e) => setFecha(e.target.value)} required /></Campo>
      {c > 0 && fecha && <p className="resumen-form">Devuelve <strong>{soles(c + interes)}</strong> hasta el {fechaCorta(unMesDespues(fecha))} ({soles(interes)} de interés). Si no termina de pagar hasta el {fechaCorta(sumarDias(unMesDespues(fecha), DIAS_TOLERANCIA))}, se suma una sola vez otro {t.reglas.interesPct}% de lo que deba.</p>}
      {excede && c > 0 && <label className="casilla"><input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} /> Pasa su tope de {soles(tope)}. Lo presto de todos modos</label>}
    </Formulario>
  )
}

export function Anular({ sesion, p, x, listo }: { sesion: Sesion; p: Persona; x: Salida; listo: () => void }) {
  const datos = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [motivo, setMotivo] = useState('')
  if (!abierto) return <button className="enlace rojo" onClick={() => setAbierto(true)}>Anular {{ prestamo: 'préstamo', cumple: 'entrega', retiro: 'retiro', canasta: 'devolución de canasta' }[x.tipo]}</button>
  return (
    <Formulario boton="Confirmar anulación" enviando="Anulando…" clase="boton peligro" enviar={async () => {
      if (!motivo.trim()) throw new Error('Escribe el motivo.')
      await datos.anularSalida(sesion, p, x, motivo.trim())
      listo()
    }}>
      <Campo etiqueta="Motivo"><input autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
    </Formulario>
  )
}

function Canastas({ filas, reglas, depositos, salidas, hoy }: Todo) {
  const con = filas.filter((f) => tieneCanasta(f.p)).map((f) => ({ f, k: canastaDe(reglas, f.p, depositos.filter((d) => d.clave === f.p.clave), salidas.filter((s) => s.clave === f.p.clave), hoy) }))
  const meses = mesesDe(reglas)
  return (
    <section className="tarjeta">
      <dl className="datos tiles">
        <div><dt>Reunido para canastas</dt><dd>{soles(con.reduce((t, x) => t + x.k.pagado, 0))}</dd></div>
        <div><dt>Canastas</dt><dd>{con.reduce((t, x) => t + x.f.p.canastas, 0)}</dd></div>
        <div><dt>Por mes, cada una</dt><dd>{soles(reglas.canastaMes)}</dd></div>
      </dl>
      {con.length === 0 ? <p className="nota">Nadie aporta para canasta. Actívala en los datos de cada persona.</p> : (
        <div className="rejilla ancha" tabIndex={0} role="region" aria-label="Canastas por mes">
          <table>
            <thead><tr><th scope="col">Persona</th>{meses.map((m) => <th scope="col" key={m}>{nombreMes(m).slice(0, 3)}</th>)}<th scope="col">Pagado</th><th scope="col">Debe</th></tr></thead>
            <tbody>{con.map(({ f, k }) => (
              <tr key={f.p.clave}>
                <th scope="row">{f.p.nombre}<small>{f.p.canastas} {f.p.canastas === 1 ? 'canasta' : 'canastas'}{f.p.soloCanasta && ', sin ahorro'}</small></th>
                {meses.map((m, i) => {
                  const e = i < k.cubiertos ? 'pagado' : m < hoy.slice(0, 7) ? 'debe' : ''
                  return <td key={m} className={e}>{e === 'debe' ? '×' : ''}<span className="oculto">{e === 'pagado' ? 'pagado' : 'pendiente'}</span></td>
                })}
                <td className="num">{soles(k.pagado)}</td><td className="num">{soles(k.debe)}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      )}
    </section>
  )
}

function Cumples(t: Todo) {
  const [abierto, setAbierto] = useState<string>()
  // Mientras se sortea, la lista de atrás no adelanta el resultado.
  const [antes, setAntes] = useState<Persona[]>()
  const personas = antes ?? t.filas.map((f) => f.p)
  const lista = cumplesDe(t.reglas, personas)
  const activos = t.filas.filter((f) => f.p.activo)
  const sin = activos.filter((f) => !f.p.cumple)
  const c = lista.find((x) => x.codigo === abierto)
  const festejado = c && activos.find((f) => f.p.codigos[0] === c.codigo)!.p
  const reunido = c ? pagadoCumple(t.depositos, c.codigo, t.salidas) : 0
  const entregasDe = (clave?: string) => t.salidas.filter((s) => s.clave === clave && s.tipo === 'cumple' && s.estado === 'vigente')
  const entregado = (clave?: string) => entregasDe(clave).reduce((s, x) => s + x.monto, 0)
  const entregas = entregasDe(festejado?.clave)
  const porEntregar = reunido - entregado(festejado?.clave)
  const deRetirados = (codigo: string) =>
    pagadoCumple(t.depositos, codigo, t.salidas) - pagadoCumple(t.depositos.filter((d) => activos.some((f) => f.p.clave === d.clave)), codigo)
  return (
    <section className="tarjeta">
      <p className="nota">Cada persona pone {soles(t.reglas.cumple)}; el cumpleañero no pone.</p>
      <MesesCumple sesion={t.sesion} reglas={t.reglas} personas={personas} salidas={t.salidas} hoy={t.hoy} alSortear={(si) => setAntes(si ? personas : undefined)} />
      {sin.length > 0 && <p className="alerta">Falta la fecha de cumpleaños de {sin.map((f) => f.p.nombre).join(', ')}.</p>}
      <ul className="lista">{lista.map((x) => {
        const p = activos.find((f) => f.p.codigos[0] === x.codigo)!.p
        const junto = pagadoCumple(t.depositos, x.codigo, t.salidas)
        const dado = entregado(p.clave)
        return (
          <li key={x.codigo}><button className="fila" onClick={() => setAbierto(x.codigo)}>
            <Inicial nombre={x.nombre} clave={p.clave} /><span className="fila-texto"><strong>{x.nombre}</strong><small>{fechaCorta(x.fecha)}{x.sorteo && ', por sorteo'}</small></span>
            <span className="fila-fin"><strong>{soles(junto)}</strong><small>{dado > 0 ? (junto > dado ? `Falta entregar ${soles(junto - dado)}` : 'Entregado') : `de ${soles(t.reglas.cumple * (activos.length - 1) + deRetirados(x.codigo))}`}</small></span>
          </button></li>
        )
      })}</ul>
      {c && festejado && (
        <Hoja titulo={`Cumpleaños de ${c.nombre}`} cerrar={() => setAbierto(undefined)}>
          <p>{fechaCorta(c.fecha)}. Reunido: <strong>{soles(reunido)}</strong></p>
          <ul className="simple">{activos.filter((f) => f.p.clave !== festejado.clave).map((f) => {
            const puso = pagadoCumple(t.depositos.filter((d) => d.clave === f.p.clave), c.codigo)
            return <li key={f.p.clave}><span>{f.p.nombre}</span><span className={puso >= t.reglas.cumple ? '' : 'debe'}>{puso >= t.reglas.cumple ? `Puso ${soles(puso)}` : `Falta ${soles(t.reglas.cumple - puso)}`}</span></li>
          })}
            {deRetirados(c.codigo) > 0 && <li><span>De quienes se retiraron</span><span>{soles(deRetirados(c.codigo))}</span></li>}</ul>
          {entregas.map((x) => <div key={x.id}><p className="nota">Entregaste {soles(x.monto)} el {fechaCorta(x.fecha)}.</p><Anular sesion={t.sesion} p={festejado} x={x} listo={() => setAbierto(undefined)} /></div>)}
          {(entregas.length === 0 || porEntregar > 0) && <Entregar {...t} p={festejado} reunido={porEntregar} listo={() => setAbierto(undefined)} />}
        </Hoja>
      )}
    </section>
  )
}

function Entregar({ sesion, p, reunido, listo, hoy }: Todo & { p: Persona; reunido: number; listo: () => void }) {
  const datos = useDatos()
  return (
    <Formulario boton={`Entregar ${soles(reunido)}`} enviando="Registrando…" bloqueado={reunido === 0} enviar={async () => {
      await datos.registrarSalida(sesion, p, { tipo: 'cumple', fecha: hoy, monto: reunido, interes: 0, vence: hoy })
      listo()
    }}>
      <p className="nota">Marca la entrega cuando ya le diste el dinero.</p>
    </Formulario>
  )
}

function Balance({ filas, reglas, depositos, salidas, hoy }: Todo) {
  const b = balance(reglas, filas.map((f) => f.p), depositos, salidas, hoy)
  const activos = filas.filter((f) => f.p.activo)
  const codigos = activos.reduce((t, f) => t + f.p.codigos.length, 0)
  const z = cierre(b, reglas.comisionPct, codigos)
  const pendientes = activos.filter((f) => f.c.deuda > 0 || f.prestamos.debe > 0 || (f.p.plazo >= hoy && f.c.faltaSemana > 0) || f.c.nivelar.falta > 0)
  const filasCierre: [string, typeof z.moras][] = [['Moras', z.moras], ['Intereses', z.intereses], ['Aportes', z.aportes]]
  return (
    <Pestanas lista={[
      { id: 'balance', de: 'cuentas', nombre: 'Balance por mes', cuerpo: <>
        <div className="rejilla ancha" tabIndex={0} role="region" aria-label="Balance por mes">
          <table>
            <thead><tr><th scope="col">Mes</th><th>Aportes</th><th>Moras</th><th>Intereses</th><th>Canastas</th><th>Cumpleaños</th></tr></thead>
            <tbody>
              {b.meses.map((m) => <tr key={m.mes}><th scope="row">{nombreMes(m.mes)}</th>{[m.aportes, m.moras, m.intereses, m.canastas, m.cumples].map((v, i) => <td className="num" key={i}>{soles(v)}</td>)}</tr>)}
              <tr className="total"><th scope="row">Total</th>{[b.aportes, b.moras, b.intereses, b.canastas, b.cumples].map((v, i) => <td className="num" key={i}>{soles(v)}</td>)}</tr>
            </tbody>
          </table>
        </div>
        <dl className="datos">
          <div><dt>Debe haber en caja</dt><dd className="cifra">{soles(b.caja)}</dd></div>
          <div><dt>Prestado por cobrar</dt><dd>{soles(b.porCobrarPrestamos)}</dd></div>
          <div><dt>Devuelto por retiros</dt><dd>{soles(b.retiros)}</dd></div>
        </dl>
      </> },
      { id: 'cierre', de: 'prestamo', nombre: 'Cierre si terminara hoy', corto: 'Cierre', cuerpo: <>
        <div className="rejilla ancha" tabIndex={0} role="region" aria-label="Cierre">
          <table>
            <thead><tr><th scope="col">Fondo</th><th>Suma</th><th>Comisión {reglas.comisionPct}%</th><th>Queda</th></tr></thead>
            <tbody>
              {filasCierre.map(([n, x]) => <tr key={n}><th scope="row">{n}</th><td className="num">{soles(x.monto)}</td><td className="num">{soles(x.comision)}</td><td className="num">{soles(x.neto)}</td></tr>)}
              <tr className="total"><th scope="row">Total</th><td className="num">{soles(z.neto + z.comision)}</td><td className="num">{soles(z.comision)}</td><td className="num">{soles(z.neto)}</td></tr>
            </tbody>
          </table>
        </div>
        <p className="resumen-form">Para cada código: <strong>{soles(z.porCodigo)}</strong>, entre {codigos} códigos.</p>
        {pendientes.length > 0 && <p className="alerta">Se reparte en partes iguales, así que antes de cerrar deben ponerse al día: {pendientes.map((f) => f.p.nombre).join(', ')}.</p>}
        <ul className="simple">{activos.map((f) => (
          <li key={f.p.clave}><span>{f.p.nombre}<small>Código {nombreCodigo(f.p)}{f.p.canastas > 0 && `, ${f.p.canastas} ${f.p.canastas === 1 ? 'canasta' : 'canastas'}`}</small></span><strong>{soles(z.porCodigo * f.p.codigos.length)}</strong></li>
        ))}</ul>
      </> },
    ]} />
  )
}

export function FormRetiro({ f, sesion, reglas, canasta, porPoner, hoy, listo }: { f: Fila; sesion: Sesion; reglas: Reglas; canasta: number; porPoner: { codigo: string; monto: number }[]; hoy: string; listo: () => void }) {
  const datos = useDatos()
  const x = retiroDe(f.c, reglas, f.prestamos.debe, porPoner)
  const [sigue, setSigue] = useState(false)
  const [monto, setMonto] = useState(String(x.recibe / 100))
  const [seguro, setSeguro] = useState(false)
  return (
    <Formulario boton="Retirar del grupo" enviando="Registrando…" clase="boton peligro" bloqueado={!seguro} enviar={async () => {
      const c = monto.trim() === '0' ? 0 : aCentimos(monto)
      if (c === null) throw new Error('Escribe un monto válido.')
      await datos.retirar(sesion, f.p, { fecha: hoy, monto: c, prestamo: x.cobrado, cumples: x.cumples, canasta: sigue ? 0 : canasta, sigueCanasta: sigue })
      listo()
    }}>
      <p className="nota">No recibe moras ni intereses.</p>
      <ul className="simple">
        <li><span>Sus aportes</span><span>{soles(x.aportes)}</span></li>
        <li><span>Descuento del {reglas.comisionPct}%</span><span>− {soles(x.descuento)}</span></li>
        {x.cobrado > 0 && <li><span>Préstamo pendiente</span><span>− {soles(x.cobrado)}</span></li>}
        {x.cobradoCumples > 0 && <li><span>Cumpleaños que le falta poner<small>Ya recibió el suyo</small></span><span>− {soles(x.cobradoCumples)}</span></li>}
        <li><strong>Le corresponde de su ahorro</strong><strong>{soles(x.recibe)}</strong></li>
      </ul>
      {x.quedaDebiendo > 0 && <p className="alerta">Sus aportes no alcanzan: todavía queda debiendo {soles(x.quedaDebiendo)} del préstamo.</p>}
      {x.faltaCumples > 0 && <p className="alerta">Sus aportes no alcanzan para los cumpleaños: faltan {soles(x.faltaCumples)}.</p>}
      {f.p.canastas > 0 && (
        <>
          <p className="etiqueta">Su canasta</p>
          <div className="opciones">
            <button type="button" aria-pressed={!sigue} onClick={() => setSigue(false)}>{canasta > 0 ? `Devolverle ${soles(canasta)}` : 'También la deja'}</button>
            <button type="button" aria-pressed={sigue} onClick={() => setSigue(true)}>Sigue pagándola</button>
          </div>
        </>
      )}
      {!sigue && canasta > 0 && <p className="nota">La canasta se devuelve completa, sin descuento y aparte del monto de abajo.{x.recibe > 0 && ` En total recibe ${soles(x.recibe + canasta)}.`}</p>}
      <Campo etiqueta="Lo que le devuelves de su ahorro (S/)"><input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></Campo>
      <label className="casilla"><input type="checkbox" checked={seguro} onChange={(e) => setSeguro(e.target.checked)} /> Confirmo que sale del ahorro y de los cumpleaños</label>
    </Formulario>
  )
}
