import { useState } from 'react'
import { aCentimos, soles } from '../dominio/dinero'
import { fechaCorta, hoyLima, sumarDias } from '../dominio/fechas'
import { DIAS_TOLERANCIA, deudaDe, interesDe, pagosDeDeuda, prestaDesde, reglasDe, topePrestamo, unMesDespues, type Cumple, type Deuda, type Tope } from '../dominio/fondos'
import type { Deposito, Persona, Reglas, Sesion, Solicitud } from '../dominio/tipos'
import { Inicial } from './Adornos'
import { Campo, Formulario, Hoja, useDatos } from './comunes'
import { Vacio } from './Persona'
import type { Fila } from './Panel'

const TEXTO = { pendiente: 'Pendiente', aprobada: 'Aprobada', rechazada: 'No aprobada', cancelada: 'Cancelada' }
const COLOR = { pendiente: 'revision', aprobada: 'aprobado', rechazada: 'rechazado', cancelada: 'anulado' }
const dia = (s: Solicitud) => fechaCorta(hoyLima(new Date(s.creado)))

export function FilaSolicitud({ s, nombre, abrir }: { s: Solicitud; nombre?: string; abrir?: () => void }) {
  const cuerpo = (
    <>
      {nombre && <Inicial nombre={nombre} clave={s.clave} />}
      <span className="fila-texto">
        <strong>{nombre ?? 'Préstamo pedido'}</strong>
        <small>{nombre ? `${dia(s)}, pide un préstamo` : `${dia(s)}${s.respuesta ? `. ${s.respuesta}` : ''}`}</small>
      </span>
      <span className="fila-fin"><strong>{soles(s.monto)}</strong><span className={`marca ${COLOR[s.estado]}`}>{TEXTO[s.estado]}</span></span>
    </>
  )
  return <li>{abrir ? <button type="button" className="fila" onClick={abrir}>{cuerpo}</button> : <div className="fila">{cuerpo}</div>}</li>
}

/** Por qué hoy no puede pedir, dicho a la persona o a quien presta. */
export const motivoTope = (t: Tope, deuda: Deuda, r: Reglas, aLaPersona = false) => {
  const desde = fechaCorta(prestaDesde(r)).replace(/\.$/, '')
  if (!t.no) return ''
  return aLaPersona ? {
    pronto: `Los préstamos empiezan el ${desde}, para quien no deba nada.`,
    retiro: 'Ya pasó el límite: un mes sin aportar o dos meses con un préstamo. Habla hoy con el coordinador.',
    deuda: `Debes ${soles(deuda.total)} y podrías pedir hasta ${soles(t.tope)}: no alcanza para cubrir tu deuda. Primero paga una parte.`,
    monto: `Se presta hasta el ${r.prestamoPct}% de lo que aportaste, menos lo que ya debas.`,
  }[t.no] : {
    pronto: `Todavía no se presta: los préstamos empiezan el ${desde}.`,
    retiro: 'Ya no se le presta: pasó un mes sin aportar o dos meses con un préstamo. Según la regla, toca retirarlo del grupo.',
    deuda: `Debe ${soles(deuda.total)} y solo puede pedir hasta ${soles(t.tope)}: no alcanza para cubrir su deuda.`,
    monto: `No puede pedir: lo que debe ya cubre el ${r.prestamoPct}% de lo que aportó, o todavía no aporta.`,
  }[t.no]
}

/** Un préstamo especial, renglón por renglón: qué deuda cubre y cuánto se entrega. */
export function CuentaEspecial({ deuda, monto, aLaPersona = false }: { deuda: Deuda; monto: number; aLaPersona?: boolean }) {
  return (
    <dl className="especial">
      {deuda.aportes > 0 && <div><dt>{deuda.dias} {deuda.dias === 1 ? 'día de aporte' : 'días de aporte'}</dt><dd>{soles(deuda.aportes)}</dd></div>}
      {deuda.prestamo > 0 && <div><dt>Préstamo vencido</dt><dd>{soles(deuda.prestamo)}</dd></div>}
      {deuda.cumples.map((x) => <div key={x.codigo}><dt>Cumpleaños de {x.nombre.split(' ')[0]}</dt><dd>{soles(x.monto)}</dd></div>)}
      <div className="total"><dt>Cubre {aLaPersona ? 'tu' : 'su'} deuda</dt><dd>{soles(deuda.total)}</dd></div>
      {monto >= deuda.total && <div className="total entrega"><dt>{aLaPersona ? 'Te entregan' : 'Le entregas'}</dt><dd>{soles(monto - deuda.total)}</dd></div>}
    </dl>
  )
}

const Condiciones = ({ monto, reglas, fecha }: { monto: number; reglas: Reglas; fecha: string }) => {
  const interes = interesDe(monto, reglas.interesPct)
  const vence = unMesDespues(fecha)
  return <p className="resumen-form">Devuelve <strong>{soles(monto + interes)}</strong> hasta el {fechaCorta(vence)} ({soles(interes)} de interés). Si no termina de pagar hasta el {fechaCorta(sumarDias(vence, DIAS_TOLERANCIA))}, se suma una sola vez otro {reglas.interesPct}% de lo que deba.</p>
}

/** Mueve el monto y ve al momento cuánto devolvería. */
function Simulador({ tope, minimo = 1000, reglas, monto, cambiar }: { tope: number; minimo?: number; reglas: Reglas; monto: number; cambiar: (m: number) => void }) {
  const interes = interesDe(monto, reglas.interesPct)
  const vence = unMesDespues(hoyLima())
  const avance = (monto - minimo) / Math.max(1, tope - minimo)
  return (
    <div className="simulador">
      <label><span>Si pides</span><strong>{soles(monto)}</strong>
        <input type="range" min={minimo / 100} max={tope / 100} step={10} value={monto / 100} style={{ '--p': `${avance * 100}%` } as React.CSSProperties} onChange={(e) => cambiar(Number(e.target.value) * 100)} aria-valuetext={soles(monto)} />
      </label>
      <dl>
        <div><dt>Devuelves</dt><dd>{soles(monto + interes)}</dd></div>
        <div><dt>Interés</dt><dd>{soles(interes)}</dd></div>
        <div><dt>Hasta el</dt><dd>{fechaCorta(vence)}</dd></div>
      </dl>
    </div>
  )
}

/** Lado de la persona: pedir y ver qué respondieron. */
export function PedirPrestamo({ persona, puede, deuda, enRevision, reglas, solicitudes }: { persona: Persona; puede: Tope; deuda: Deuda; enRevision: number; reglas: Reglas; solicitudes: Solicitud[] }) {
  const datos = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [monto, setMonto] = useState('')
  const [nota, setNota] = useState('')
  const c = aCentimos(monto) ?? 0
  const { tope, especial, no } = puede
  const redondo = no ? 0 : Math.floor(tope / 1000) * 1000
  // El especial parte de lo que debe; si entre eso y el tope no cabe un monto redondo, queda el tope
  const justo = Math.ceil(deuda.total / 1000) * 1000
  const maximo = especial && !no && redondo < justo ? tope : redondo
  const minimo = especial ? Math.min(justo, maximo) : 1000
  const [prueba, setPrueba] = useState(20000)
  const simulado = maximo > 0 ? Math.max(minimo, Math.min(prueba, maximo)) : prueba
  const orden = [...solicitudes].sort((a, b) => b.creado - a.creado)
  const pendiente = orden.find((s) => s.estado === 'pendiente')
  return (
    <>
      {persona.activo && (pendiente ? (
        <>
          <p className="enviado">Pediste {soles(pendiente.monto)}. El coordinador todavía no responde.</p>
          <Formulario boton="Cancelar mi pedido" enviando="Cancelando…" clase="enlace rojo" enviar={() => datos.cancelarSolicitud(pendiente)}>{null}</Formulario>
        </>
      ) : maximo > 0 ? (
        <>
          {especial ? <>
            <p>Tienes <strong>{soles(deuda.total)}</strong> por pagar. Puedes pedir un <strong>préstamo especial</strong> de hasta {soles(tope)}: primero cubre toda tu deuda y te entregan lo que sobre.</p>
            {enRevision > 0 && <p className="enviado">Tienes {soles(enRevision)} en revisión. Si eso cubre tu deuda, espera a que lo aprueben y pide uno normal.</p>}
          </> : <p>Puedes pedir hasta <strong>{soles(tope)}</strong>, el {reglas.prestamoPct}% de lo que aportaste.</p>}
          <Simulador tope={maximo} minimo={minimo} reglas={reglas} monto={simulado} cambiar={setPrueba} />
          {especial && <CuentaEspecial deuda={deuda} monto={simulado} aLaPersona />}
          <button className="boton" onClick={() => { setMonto(String(simulado / 100)); setAbierto(true) }}>Pedir {soles(simulado)}</button>
        </>
      ) : (
        <>
          <Vacio de="prestamo" titulo="Todavía no puedes pedir">
            <p>{motivoTope({ ...puede, no: no ?? 'monto' }, deuda, reglas, true)} Mientras tanto, prueba cuánto devolverías:</p>
          </Vacio>
          <Simulador tope={50000} reglas={reglas} monto={simulado} cambiar={setPrueba} />
        </>
      ))}
      {orden.length > 0 && <ul className="lista">{orden.slice(0, 5).map((s) => <FilaSolicitud key={s.id} s={s} />)}</ul>}
      {abierto && (
        <Hoja titulo={especial ? 'Pedir un préstamo especial' : 'Pedir un préstamo'} cerrar={() => setAbierto(false)}>
          <Formulario boton="Enviar mi pedido" enviando="Enviando…" enviar={async () => {
            if (!c) throw new Error('Escribe un monto válido, por ejemplo 200.')
            if (c > tope) throw new Error(`Puedes pedir hasta ${soles(tope)}.`)
            if (c < deuda.total) throw new Error(`Tiene que cubrir toda tu deuda: pide desde ${soles(deuda.total)}.`)
            await datos.pedirPrestamo(persona.clave, { monto: c, nota: nota.trim() })
            setAbierto(false)
            setMonto('')
            setNota('')
          }}>
            <Campo etiqueta="¿Cuánto necesitas? (S/)" ayuda={especial ? `Desde ${soles(deuda.total)}, que es tu deuda, hasta ${soles(tope)}.` : `Hasta ${soles(tope)}.`}><input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></Campo>
            <Campo etiqueta="Mensaje para el coordinador"><input maxLength={200} placeholder="Opcional" value={nota} onChange={(e) => setNota(e.target.value)} /></Campo>
            {especial && <CuentaEspecial deuda={deuda} monto={c} aLaPersona />}
            {c > 0 && <Condiciones monto={c} reglas={reglas} fecha={hoyLima()} />}
            <p className="nota">El coordinador lo revisa y te responde aquí. El plazo empieza el día que te entrega el dinero.{especial && ' Tu deuda se vuelve a calcular ese día: si pasan más días, puede subir.'}</p>
          </Formulario>
        </Hoja>
      )}
    </>
  )
}

/** Cuánto debe y cuánto puede pedir, visto por quien presta. `depositos`: los de todos. */
export function evaluar(reglas: Reglas, f: Fila, cumples: Cumple[], depositos: Deposito[], hoy: string) {
  const r = reglasDe(reglas, f.p)
  const suyos = depositos.filter((d) => d.clave === f.p.clave)
  const deuda = deudaDe(r, f.p, f.c, f.prestamos, cumples, suyos, hoy)
  return { deuda, puede: topePrestamo(f.c, r, f.prestamos, deuda, hoy), enRevision: suyos.filter((d) => d.estado === 'revision').reduce((t, d) => t + d.monto, 0) }
}
type Evaluado = ReturnType<typeof evaluar>

/** Por qué no se le puede prestar ese monto, o vacío. */
export const errorPrestamo = ({ puede, deuda }: Evaluado, r: Reglas, f: Fila, monto: number) =>
  puede.no ? motivoTope(puede, deuda, r)
    : monto > puede.tope ? `Solo puede pedir hasta ${soles(puede.tope)}, el ${r.prestamoPct}% de lo que aportó${f.prestamos.debe > deuda.prestamo ? ' menos lo que debe' : ''}.`
    : monto > 0 && monto < deuda.total ? `Tiene que cubrir toda su deuda: desde ${soles(deuda.total)}.` : ''

/** Lo que deja de estar disponible: los aportes y el préstamo vencido que cubre vuelven a la caja. */
export const saleDeCaja = (deuda: Deuda, monto: number) => monto - deuda.aportes - deuda.prestamo

export const AvisoEspecial = ({ e, monto }: { e: Evaluado; monto: number }) => (
  <>
    <p className="nota"><strong>Préstamo especial.</strong> Debe {soles(e.deuda.total)}: el préstamo primero paga todo eso y solo le entregas lo que sobra.</p>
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
  const e = evaluar(t.reglas, f, t.cumples, t.depositos, hoy)
  const mal = errorPrestamo(e, t.reglas, f, c)
  return (
    <Hoja titulo={`${f.p.nombre} pide ${soles(s.monto)}`} cerrar={t.cerrar}>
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
            await datos.responderSolicitud(t.sesion, f.p, s, {
              salida: { tipo: 'prestamo', fecha: hoy, monto: c, interes: interesDe(c, t.reglas.interesPct), vence: unMesDespues(hoy), ...(e.puede.especial && { cubre: pagosDeDeuda(e.deuda) }) },
            })
            t.hecho(`Prestaste ${soles(c)} a ${f.p.nombre.split(' ')[0]}${e.puede.especial ? `. Entrégale ${soles(c - e.deuda.total)}` : ''}`)
            t.cerrar()
          }}>
            <Campo etiqueta="Monto que le prestas (S/)"><input inputMode="decimal" value={monto} onChange={(e) => { setMonto(e.target.value) }} required /></Campo>
            {e.puede.especial && !e.puede.no && <AvisoEspecial e={e} monto={c} />}
            {c > 0 && !e.puede.no && <Condiciones monto={c} reglas={t.reglas} fecha={hoy} />}
            {mal && <p className="alerta">{mal}</p>}
            <p className="nota">Confírmalo cuando ya le entregues el dinero.</p>
          </Formulario>
          <button className="enlace rojo" onClick={() => setNo(true)}>No aprobar</button>
        </>
      )}
    </Hoja>
  )
}
