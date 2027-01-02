import { useState } from 'react'
import { aCentimos, soles } from '../dominio/dinero'
import { enCuotas } from '../datos/textos'
import { fechaCorta, hoyLima } from '../dominio/fechas'
import { deudaDe, interesDe, maxCuotas, mesesDespues, pagosDeDeuda, prestaDesde, reglasDe, tasaDe, topePrestamo, type Cumple, type Deuda, type Tope } from '../dominio/fondos'
import type { Deposito, Persona, Reglas, Sesion, Solicitud } from '../dominio/tipos'
import { Icono, Inicial } from './Adornos'
import { Campo, Formulario, Hoja, mensajeError, useDatos } from './comunes'
import { prepararImagen } from './imagen'
import { ElegirCuotas, NotaAtraso, PlanPago, Simulador } from './Simulador'
import type { Fila } from './Panel'

const TEXTO = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'No aprobada', cancelada: 'Cancelada' }
const COLOR = { pendiente: 'revision', aprobada: 'aprobado', rechazada: 'rechazado', cancelada: 'anulado' }
const dia = (s: Solicitud) => fechaCorta(hoyLima(new Date(s.creado)))

export function FilaSolicitud({ s, nombre, abrir }: { s: Solicitud; nombre?: string; abrir?: () => void }) {
  const cuerpo = (
    <>
      {nombre && <Inicial nombre={nombre} clave={s.clave} />}
      <span className="fila-texto">
        <strong>{nombre ?? (s.extra ? 'Extraordinario pedido' : 'Préstamo pedido')}</strong>
        <small>{nombre ? `${dia(s)}, pide un préstamo${s.extra ? ' extraordinario' : ''}${enCuotas(s)}` : `${dia(s)}${enCuotas(s) && `,${enCuotas(s)}`}${s.respuesta ? `. ${s.respuesta}` : ''}`}</small>
      </span>
      <span className="fila-fin"><strong>{soles(s.monto)}</strong><span className={`marca ${COLOR[s.estado]}`}>{TEXTO[s.estado]}</span></span>
    </>
  )
  return <li>{abrir ? <button type="button" className="fila" onClick={abrir}>{cuerpo}</button> : <div className="fila">{cuerpo}</div>}</li>
}

/** Por qué hoy no puede pedir, dicho a la persona o a quien presta. */
export const motivoTope = (t: Tope, deuda: Deuda, r: Reglas, aLaPersona = false, extra = false) => {
  const desde = fechaCorta(prestaDesde(r, extra)).replace(/\.$/, '')
  if (!t.no) return ''
  return aLaPersona ? {
    pronto: extra ? `El préstamo extraordinario se puede pedir desde el ${desde}.` : `Los préstamos normales empiezan el ${desde}.`,
    retiro: 'Ya pasó el límite: más de un mes sin aportar o con una cuota vencida. Habla hoy con el coordinador.',
    deuda: `Debes ${soles(deuda.total)} y podrías pedir hasta ${soles(t.tope)}: no alcanza para cubrir tu deuda. Primero paga una parte.`,
    monto: `Se presta hasta el ${r.prestamoPct}% de lo que aportaste, menos lo que ya debas.`,
  }[t.no] : {
    pronto: `Todavía no se presta: los préstamos ${extra ? 'extraordinarios' : 'normales'} empiezan el ${desde}.`,
    retiro: 'Ya no se le presta: pasó más de un mes sin aportar o con una cuota vencida. Según la regla, toca retirarlo del grupo.',
    deuda: `Debe ${soles(deuda.total)} y solo puede pedir hasta ${soles(t.tope)}: no alcanza para cubrir su deuda.`,
    monto: `No puede pedir: lo que debe ya cubre el ${r.prestamoPct}% de lo que aportó, o todavía no aporta.`,
  }[t.no]
}

/** Un préstamo especial, renglón por renglón: qué deuda cubre y cuánto se entrega. */
export function CuentaEspecial({ deuda, monto, aLaPersona = false }: { deuda: Deuda; monto: number; aLaPersona?: boolean }) {
  return (
    <dl className="especial">
      {deuda.aportes > 0 && <div><dt>{deuda.dias} {deuda.dias === 1 ? 'día de aporte' : 'días de aporte'}</dt><dd>{soles(deuda.aportes)}</dd></div>}
      {deuda.prestamo > 0 && <div><dt>Préstamo atrasado</dt><dd>{soles(deuda.prestamo)}</dd></div>}
      {deuda.cumples.map((x) => <div key={x.codigo}><dt>Cumpleaños de {x.nombre.split(' ')[0]}</dt><dd>{soles(x.monto)}</dd></div>)}
      <div className="total"><dt>Cubre {aLaPersona ? 'tu' : 'su'} deuda</dt><dd>{soles(deuda.total)}</dd></div>
      {monto >= deuda.total && <div className="total entrega"><dt>{aLaPersona ? 'Te entregan' : 'Le entregas'}</dt><dd>{soles(monto - deuda.total)}</dd></div>}
    </dl>
  )
}

const DeTipo = ({ r, extra }: { r: Reglas; extra: boolean }) => {
  const desde = prestaDesde(r, extra)
  return <><strong>{extra ? 'Préstamo extraordinario' : 'Préstamo normal'}</strong><small>Desde {tasaDe(r, extra)}% de interés{hoyLima() < desde && `. Se abre el ${fechaCorta(desde).replace(/\.$/, '')}`}</small></>
}

/** Normal o extraordinario, con lo que cuesta cada uno y desde cuándo se puede. */
export const ElegirTipo = ({ r, extra, cambiar }: { r: Reglas; extra: boolean; cambiar: (extra: boolean) => void }) => (
  <div className="tipos" role="group" aria-label="Tipo de préstamo">
    {[false, true].map((x) => (
      <button type="button" key={String(x)} aria-pressed={extra === x} onClick={() => cambiar(x)}>
        <DeTipo r={r} extra={x} />
      </button>
    ))}
  </div>
)

/** El voucher con que el coordinador entregó el dinero. */
export function SubirVoucher({ imagen, cambiar }: { imagen: string; cambiar: (imagen: string) => void }) {
  const [error, setError] = useState('')
  const [leyendo, setLeyendo] = useState(false)
  async function elegir(archivo?: File) {
    if (!archivo) return
    setError('')
    setLeyendo(true)
    try { cambiar((await prepararImagen(archivo)).imagen) } catch (e) { setError(mensajeError(e)) }
    setLeyendo(false)
  }
  return (
    <>
      <label className={`subir ${imagen ? 'con-foto' : ''}`}>
        <input type="file" accept="image/*" onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = '' }} />
        {imagen ? <img src={imagen} alt="Voucher elegido" /> : <span className="subir-icono"><Icono de="foto" /></span>}
        <span className="subir-texto"><strong>{leyendo ? 'Preparando imagen…' : imagen ? 'Listo, voucher cargado' : 'Sube el voucher del desembolso'}</strong>
          <span>{imagen ? 'Toca para cambiarlo' : 'La persona también lo verá en su cuenta.'}</span></span>
      </label>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}

/** Lado de la persona: pedir y ver qué respondieron. */
export function PedirPrestamo({ persona, normal, extraordinario, deuda, debe, enRevision, reglas, solicitudes }: { persona: Persona; normal: Tope; extraordinario: Tope; deuda: Deuda; debe: number; enRevision: number; reglas: Reglas; solicitudes: Solicitud[] }) {
  const datos = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [nota, setNota] = useState('')
  // Se propone el que ya se puede pedir o el que se abre antes
  const [extra, setExtra] = useState(normal.no === 'pronto')
  const [prueba, setPrueba] = useState(20000)
  const [cuotas, setCuotas] = useState(1)
  const { tope, especial, no } = extra ? extraordinario : normal
  const hoy = hoyLima()
  const desde = prestaDesde(reglas, extra)
  // Antes de que se abra, se prueba como si lo pidiera ese primer día
  const fecha = hoy < desde ? desde : hoy
  const n = Math.min(cuotas, maxCuotas(reglas, fecha))
  const pct = tasaDe(reglas, extra, n)
  const maximo = no ? 50000 : tope
  const minimo = no ? 1000 : Math.min(maximo, Math.max(1000, deuda.total))
  const monto = Math.min(maximo, Math.max(minimo, prueba))
  const orden = [...solicitudes].sort((a, b) => b.creado - a.creado)
  const pendiente = orden.find((s) => s.estado === 'pendiente')
  const cerrar = () => { setAbierto(false); setNota('') }
  return (
    <>
      {persona.activo && (pendiente ? (
        <>
          <p className="enviado">Pediste {soles(pendiente.monto)}{pendiente.extra && ' como préstamo extraordinario'}{enCuotas(pendiente)}. El coordinador todavía no responde.</p>
          <Formulario boton="Cancelar mi pedido" enviando="Cancelando…" clase="enlace rojo" enviar={() => datos.cancelarSolicitud(pendiente)}>{null}</Formulario>
        </>
      ) : (
        <>
          <p>¿Necesitas un préstamo? Elige uno y mira cuánto pagarías.</p>
          <div className="tipos abrir">
            {[false, true].map((x) => (
              <button type="button" key={String(x)} onClick={() => { setExtra(x); setAbierto(true) }}>
                <DeTipo r={reglas} extra={x} /><span>{(x ? extraordinario : normal).no ? 'Simular' : 'Pedir'}</span>
              </button>
            ))}
          </div>
        </>
      ))}
      {orden.length > 0 && <ul className="lista">{orden.slice(0, 5).map((s) => <FilaSolicitud key={s.id} s={s} />)}</ul>}
      {abierto && (
        <Hoja titulo={no ? 'Simular un préstamo' : 'Pedir un préstamo'} cerrar={cerrar}>
          <div className="prestar">
            <ElegirTipo r={reglas} extra={extra} cambiar={setExtra} />
            {no ? <p className="enviado">{motivoTope({ tope, especial, no }, deuda, reglas, true, extra)} Mientras tanto, prueba cuánto pagarías.</p>
              : especial ? <p>Tienes <strong>{soles(deuda.total)}</strong> por pagar. Este préstamo primero cubre toda tu deuda y te entregan lo que sobre. Puedes pedir hasta <strong>{soles(tope)}</strong>.</p>
              : <p>Puedes pedir hasta <strong>{soles(tope)}</strong>, el {reglas.prestamoPct}% de lo que aportaste{debe > 0 && ', menos lo que todavía debes'}.</p>}
            {!no && especial && enRevision > 0 && <p className="enviado">Tienes {soles(enRevision)} en revisión. Si eso cubre tu deuda, espera a que lo aprueben antes de pedir.</p>}
            <div className="prestar-lados">
              <div>
                <Simulador r={reglas} extra={extra} fecha={fecha} minimo={minimo} tope={maximo} monto={monto} cambiar={setPrueba} n={n} cambiarCuotas={setCuotas} />
                {!no && especial && <CuentaEspecial deuda={deuda} monto={monto} aLaPersona />}
              </div>
              <div>
                <PlanPago monto={monto} pct={pct} n={n} fecha={fecha} />
                <NotaAtraso pct={pct} n={n} />
                {!no && (
                  <Formulario boton={`Pedir ${soles(monto)}`} enviando="Enviando…" enviar={async () => {
                    await datos.pedirPrestamo(persona.clave, { monto, nota: nota.trim(), ...(extra && { extra }), ...(n > 1 && { cuotas: n }) })
                    cerrar()
                  }}>
                    <Campo etiqueta="Mensaje para el coordinador"><input maxLength={200} placeholder="Opcional" value={nota} onChange={(e) => setNota(e.target.value)} /></Campo>
                    <p className="nota">Las fechas se cuentan desde el día que te entregan el dinero.{especial && ' Tu deuda se vuelve a calcular ese día: si pasan más días, puede subir.'}</p>
                  </Formulario>
                )}
              </div>
            </div>
          </div>
        </Hoja>
      )}
    </>
  )
}

/** Cuánto debe y cuánto puede pedir, visto por quien presta. `depositos`: los de todos. */
export function evaluar(reglas: Reglas, f: Fila, cumples: Cumple[], depositos: Deposito[], hoy: string, extra = false) {
  const r = reglasDe(reglas, f.p)
  const suyos = depositos.filter((d) => d.clave === f.p.clave)
  const deuda = deudaDe(r, f.p, f.c, f.prestamos, cumples, suyos, hoy)
  return { deuda, puede: topePrestamo(f.c, r, f.prestamos, deuda, hoy, extra), extra, enRevision: suyos.filter((d) => d.estado === 'revision').reduce((t, d) => t + d.monto, 0) }
}
type Evaluado = ReturnType<typeof evaluar>

/** Por qué no se le puede prestar ese monto, o vacío. */
export const errorPrestamo = ({ puede, deuda, extra }: Evaluado, r: Reglas, f: Fila, monto: number) =>
  puede.no ? motivoTope(puede, deuda, r, false, extra)
    : monto > puede.tope ? `Solo puede pedir hasta ${soles(puede.tope)}, el ${r.prestamoPct}% de lo que aportó${f.prestamos.debe > deuda.prestamo ? ' menos lo que debe' : ''}.`
    : monto > 0 && monto < deuda.total ? `Tiene que cubrir toda su deuda: desde ${soles(deuda.total)}.` : ''

/** Lo que deja de estar disponible: los aportes y el préstamo vencido que cubre vuelven a la caja. */
export const saleDeCaja = (deuda: Deuda, monto: number) => monto - deuda.aportes - deuda.prestamo

export const AvisoEspecial = ({ e, monto }: { e: Evaluado; monto: number }) => (
  <>
    <p className="nota">{!e.extra && <strong>Préstamo especial. </strong>}Debe {soles(e.deuda.total)}: el préstamo primero paga todo eso y solo le entregas lo que sobra.</p>
    {e.enRevision > 0 && <p className="alerta">Tiene {soles(e.enRevision)} en revisión. Revísalos antes: pueden bajar su deuda.</p>}
    <CuentaEspecial deuda={e.deuda} monto={monto} />
  </>
)

/** Lado del coordinador: con los datos de la persona a la vista, prestar o no. */
export function ResponderSolicitud(t: { s: Solicitud; f: Fila; sesion: Sesion; reglas: Reglas; disponible: number; cumples: Cumple[]; depositos: Deposito[]; hecho: (texto: string) => void; cerrar: () => void }) {
  const datos = useDatos()
  const { s, f } = t
  const [no, setNo] = useState(false)
  const [monto, setMonto] = useState(String(s.monto / 100))
  const [motivo, setMotivo] = useState('')
  const hoy = hoyLima()
  const c = aCentimos(monto) ?? 0
  const [voucher, setVoucher] = useState('')
  const extra = !!s.extra
  const [cuotas, setCuotas] = useState(s.cuotas ?? 1)
  const n = Math.min(cuotas, maxCuotas(t.reglas, hoy))
  const pct = tasaDe(t.reglas, extra, n)
  const e = evaluar(t.reglas, f, t.cumples, t.depositos, hoy, extra)
  const mal = errorPrestamo(e, t.reglas, f, c)
  return (
    <Hoja titulo={`${f.p.nombre} pide ${soles(s.monto)}`} cerrar={t.cerrar}>
      {extra && <p className="nota"><strong>Préstamo extraordinario</strong>, con mínimo {t.reglas.extraPct}% de interés. Tú haces el desembolso y subes el voucher.</p>}
      {s.nota && <p className="resumen-form">«{s.nota}»</p>}
      <dl className="datos">
        <div><dt>Aportado</dt><dd>{soles(f.c.aportado)}</dd></div>
        <div><dt>Atrasado</dt><dd className={e.deuda.total ? 'debe' : ''}>{soles(e.deuda.total)}</dd></div>
        <div><dt>Debe de préstamos</dt><dd className={f.prestamos.debe ? 'debe' : ''}>{soles(f.prestamos.debe)}</dd></div>
        <div><dt>Puede pedir hasta</dt><dd>{soles(e.puede.no && e.puede.no !== 'deuda' ? 0 : e.puede.tope)}</dd></div>
        <div><dt>Disponible para prestar</dt><dd>{soles(t.disponible)}</dd></div>
      </dl>
      {!f.p.activo && <p className="alerta">Ya no está en el ahorro.</p>}
      {no || !f.p.activo ? (
        <Formulario boton="No aprobar" enviando="Guardando…" clase="boton peligro" enviar={async () => {
          if (!motivo.trim()) throw new Error('Escribe el motivo. La persona lo verá en su cuenta.')
          await datos.responderSolicitud(t.sesion, f.p, s, { motivo: motivo.trim() })
          t.cerrar()
        }}>
          <Campo etiqueta="Motivo" ayuda="La persona lo verá en su cuenta."><input autoFocus maxLength={200} value={motivo} onChange={(e) => setMotivo(e.target.value)} /></Campo>
          {f.p.activo && <button type="button" className="enlace" onClick={() => setNo(false)}>Volver</button>}
        </Formulario>
      ) : (
        <>
          <Formulario boton={`Prestar ${soles(c)}`} enviando="Registrando…" bloqueado={!c || !!mal} enviar={async () => {
            if (saleDeCaja(e.deuda, c) > t.disponible) throw new Error(`No alcanza: hay ${soles(t.disponible)} disponibles para prestar.`)
            if (extra && !voucher && c > e.deuda.total) throw new Error('Sube el voucher del desembolso.')
            await datos.responderSolicitud(t.sesion, f.p, s, {
              salida: { tipo: 'prestamo', fecha: hoy, monto: c, interes: interesDe(c, pct), ...(extra && { extra }), ...(voucher && { imagen: voucher }), vence: mesesDespues(hoy, n), ...(n > 1 && { cuotas: n }), ...(e.puede.especial && { cubre: pagosDeDeuda(e.deuda) }) },
            })
            t.hecho(`Prestaste ${soles(c)} a ${f.p.nombre.split(' ')[0]}${e.puede.especial ? `. Entrégale ${soles(c - e.deuda.total)}` : ''}`)
            t.cerrar()
          }}>
            <Campo etiqueta="Monto que le prestas (S/)"><input inputMode="decimal" value={monto} onChange={(e) => { setMonto(e.target.value) }} required /></Campo>
            {e.puede.especial && !e.puede.no && <AvisoEspecial e={e} monto={c} />}
            {!e.puede.no && <><p className="etiqueta">Cuotas{(s.cuotas ?? 1) !== n && `. Pidió ${s.cuotas ?? 1}`}</p><ElegirCuotas r={t.reglas} extra={extra} fecha={hoy} n={n} cambiar={setCuotas} /></>}
            {c > 0 && !e.puede.no && <><PlanPago monto={c} pct={pct} n={n} fecha={hoy} /><NotaAtraso pct={pct} n={n} /></>}
            {extra && !e.puede.no && <SubirVoucher imagen={voucher} cambiar={setVoucher} />}
            {mal && <p className="alerta">{mal}</p>}
            <p className="nota">Confírmalo cuando ya le entregues el dinero.</p>
          </Formulario>
          <button className="enlace rojo" onClick={() => setNo(true)}>No aprobar</button>
        </>
      )}
    </Hoja>
  )
}
