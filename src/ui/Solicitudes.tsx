import { useState } from 'react'
import { aCentimos, soles } from '../dominio/dinero'
import { fechaCorta, hoyLima, sumarDias } from '../dominio/fechas'
import { DIAS_TOLERANCIA, interesDe, prestaDesde, topePrestamo, unMesDespues } from '../dominio/fondos'
import type { Persona, Reglas, Sesion, Solicitud } from '../dominio/tipos'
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

export type Tope = ReturnType<typeof topePrestamo>

/** Por qué hoy no puede pedir, dicho a la persona o a quien presta. */
export const motivoTope = (no: NonNullable<Tope['no']>, r: Reglas, aLaPersona = false) => {
  const desde = fechaCorta(prestaDesde(r)).replace(/\.$/, '')
  return aLaPersona ? {
    pronto: `Los préstamos empiezan el ${desde}, para quien esté al día con sus aportes.`,
    atraso: 'Primero completa tus aportes atrasados. Si tuviste mora y ya la pagaste, no hay problema.',
    vencido: 'Primero termina de pagar tu préstamo vencido.',
    monto: `Se presta hasta el ${r.prestamoPct}% de lo que aportaste, menos lo que ya debas.`,
  }[no] : {
    pronto: `Todavía no se presta: los préstamos empiezan el ${desde}.`,
    atraso: 'No puede pedir: le faltan aportes para estar al día.',
    vencido: 'No puede pedir: tiene un préstamo vencido.',
    monto: `No puede pedir: lo que debe ya cubre el ${r.prestamoPct}% de lo que aportó, o todavía no aporta.`,
  }[no]
}

const Condiciones = ({ monto, reglas, fecha }: { monto: number; reglas: Reglas; fecha: string }) => {
  const interes = interesDe(monto, reglas.interesPct)
  const vence = unMesDespues(fecha)
  return <p className="resumen-form">Devuelve <strong>{soles(monto + interes)}</strong> hasta el {fechaCorta(vence)} ({soles(interes)} de interés). Si no termina de pagar hasta el {fechaCorta(sumarDias(vence, DIAS_TOLERANCIA))}, se suma una sola vez otro {reglas.interesPct}% de lo que deba.</p>
}

/** Mueve el monto y ve al momento cuánto devolvería. */
function Simulador({ tope, reglas, monto, cambiar }: { tope: number; reglas: Reglas; monto: number; cambiar: (m: number) => void }) {
  const interes = interesDe(monto, reglas.interesPct)
  const vence = unMesDespues(hoyLima())
  const avance = (monto - 1000) / Math.max(1, tope - 1000)
  return (
    <div className="simulador">
      <label><span>Si pides</span><strong>{soles(monto)}</strong>
        <input type="range" min={10} max={tope / 100} step={10} value={monto / 100} style={{ '--p': `${avance * 100}%` } as React.CSSProperties} onChange={(e) => cambiar(Number(e.target.value) * 100)} aria-valuetext={soles(monto)} />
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
export function PedirPrestamo({ persona, tope: { tope, no }, reglas, solicitudes }: { persona: Persona; tope: Tope; reglas: Reglas; solicitudes: Solicitud[] }) {
  const datos = useDatos()
  const [abierto, setAbierto] = useState(false)
  const [monto, setMonto] = useState('')
  const [nota, setNota] = useState('')
  const c = aCentimos(monto) ?? 0
  const maximo = Math.floor(tope / 1000) * 1000
  const [prueba, setPrueba] = useState(20000)
  const simulado = Math.min(prueba, maximo || 50000)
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
          <p>Puedes pedir hasta <strong>{soles(tope)}</strong>, el {reglas.prestamoPct}% de lo que aportaste.</p>
          <Simulador tope={maximo} reglas={reglas} monto={simulado} cambiar={setPrueba} />
          <button className="boton" onClick={() => { setMonto(String(simulado / 100)); setAbierto(true) }}>Pedir {soles(simulado)}</button>
        </>
      ) : (
        <>
          <Vacio de="prestamo" titulo="Todavía no puedes pedir">
            <p>{motivoTope(no ?? 'monto', reglas, true)} Mientras tanto, prueba cuánto devolverías:</p>
          </Vacio>
          <Simulador tope={50000} reglas={reglas} monto={simulado} cambiar={setPrueba} />
        </>
      ))}
      {orden.length > 0 && <ul className="lista">{orden.slice(0, 5).map((s) => <FilaSolicitud key={s.id} s={s} />)}</ul>}
      {abierto && (
        <Hoja titulo="Pedir un préstamo" cerrar={() => setAbierto(false)}>
          <Formulario boton="Enviar mi pedido" enviando="Enviando…" enviar={async () => {
            if (!c) throw new Error('Escribe un monto válido, por ejemplo 200.')
            if (c > tope) throw new Error(`Puedes pedir hasta ${soles(tope)}.`)
            await datos.pedirPrestamo(persona.clave, { monto: c, nota: nota.trim() })
            setAbierto(false)
            setMonto('')
            setNota('')
          }}>
            <Campo etiqueta="¿Cuánto necesitas? (S/)" ayuda={`Hasta ${soles(tope)}.`}><input inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} required /></Campo>
            <Campo etiqueta="Mensaje para el coordinador"><input maxLength={200} placeholder="Opcional" value={nota} onChange={(e) => setNota(e.target.value)} /></Campo>
            {c > 0 && <Condiciones monto={c} reglas={reglas} fecha={hoyLima()} />}
            <p className="nota">El coordinador lo revisa y te responde aquí. El plazo empieza el día que te entrega el dinero.</p>
          </Formulario>
        </Hoja>
      )}
    </>
  )
}

/** Lado del coordinador: con los datos de la persona a la vista, prestar o no. */
export function ResponderSolicitud(t: { s: Solicitud; f: Fila; sesion: Sesion; reglas: Reglas; disponible: number; hecho: (texto: string) => void; cerrar: () => void }) {
  const datos = useDatos()
  const { s, f } = t
  const [no, setNo] = useState(false)
  const [monto, setMonto] = useState(String(s.monto / 100))
  const [motivo, setMotivo] = useState('')
  const hoy = hoyLima()
  const c = aCentimos(monto) ?? 0
  const { tope, no: impide } = topePrestamo(f.c, t.reglas, f.prestamos, hoy)
  const excede = c > tope
  return (
    <Hoja titulo={`${f.p.nombre} pide ${soles(s.monto)}`} cerrar={t.cerrar}>
      {s.nota && <p className="resumen-form">«{s.nota}»</p>}
      <dl className="datos">
        <div><dt>Aportado</dt><dd>{soles(f.c.aportado)}</dd></div>
        <div><dt>Atrasado</dt><dd className={f.c.deuda ? 'debe' : ''}>{soles(f.c.deuda)}</dd></div>
        <div><dt>Debe de préstamos</dt><dd className={f.prestamos.debe ? 'debe' : ''}>{soles(f.prestamos.debe)}</dd></div>
        <div><dt>Puede pedir hasta</dt><dd>{soles(tope)}</dd></div>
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
          <Formulario boton={`Prestar ${soles(c)}`} enviando="Registrando…" bloqueado={!c || excede} enviar={async () => {
            if (c > t.disponible) throw new Error(`No alcanza: hay ${soles(t.disponible)} disponibles para prestar.`)
            await datos.responderSolicitud(t.sesion, f.p, s, {
              salida: { tipo: 'prestamo', fecha: hoy, monto: c, interes: interesDe(c, t.reglas.interesPct), vence: unMesDespues(hoy) },
            })
            t.hecho(`Prestaste ${soles(c)} a ${f.p.nombre.split(' ')[0]}`)
            t.cerrar()
          }}>
            <Campo etiqueta="Monto que le prestas (S/)"><input inputMode="decimal" value={monto} onChange={(e) => { setMonto(e.target.value) }} required /></Campo>
            {c > 0 && <Condiciones monto={c} reglas={t.reglas} fecha={hoy} />}
            {excede && <p className="alerta">{impide ? motivoTope(impide, t.reglas) : `Solo puede pedir hasta ${soles(tope)}, el ${t.reglas.prestamoPct}% de lo que aportó${f.prestamos.debe > 0 ? ' menos lo que debe' : ''}.`}</p>}
            <p className="nota">Confírmalo cuando ya le entregues el dinero.</p>
          </Formulario>
          <button className="enlace rojo" onClick={() => setNo(true)}>No aprobar</button>
        </>
      )}
    </Hoja>
  )
}
