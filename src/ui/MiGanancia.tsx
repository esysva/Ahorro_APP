import { useState } from 'react'
import { soles, type EstadoCuenta } from '../dominio/dinero'
import type { anticipo, EstadoPrestamo, retiroDe } from '../dominio/fondos'
import type { Reglas } from '../dominio/tipos'
import { Icono, type Pestana } from './Adornos'
import { Hoja } from './comunes'
import { Cifra } from './Tablero'

export interface Aviso {
  id: string
  tono: 'rojo' | 'ambar' | 'calma'
  de: Pestana['de']
  titulo: string
  detalle: string
  boton?: string
  monto?: number
  hacer?: () => void
}

/** Lo que la persona tiene pendiente, con su botón para resolverlo ahí mismo. */
export function Avisos({ avisos }: { avisos: Aviso[] }) {
  if (avisos.length === 0) return null
  return (
    <ul className="avisos" aria-label="Pendientes">
      {avisos.map((a) => (
        <li key={a.id} className={a.tono}>
          <span className="aviso-icono"><Icono de={a.tono === 'rojo' ? 'alerta' : a.de} /></span>
          <span className="aviso-texto"><strong>{a.titulo}</strong><small>{a.detalle}</small></span>
          {a.boton && <button type="button" onClick={a.hacer}>{a.boton}{a.monto !== undefined && <b>{soles(a.monto)}</b>}</button>}
        </li>
      ))}
    </ul>
  )
}

interface DatosBoleto { a: ReturnType<typeof anticipo>; r: Reglas; c: EstadoCuenta; prestamos: EstadoPrestamo[]; canasta: number; retiro: ReturnType<typeof retiroDe> }

/** Toda la cuenta, renglón por renglón. */
function Detalle({ a, r, c, prestamos, canasta, retiro }: DatosBoleto) {
  const dias = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`
  const Linea = ({ n, nota, m, clase }: { n: string; nota?: string; m: string; clase?: string }) =>
    <li className={clase}><span>{n}{nota && <small>{nota}</small>}</span><strong>{m}</strong></li>
  return (
    <div className="cuentas-claras">
      <h3>Lo que pusiste</h3>
      <ul className="simple">
        <Linea n="Depositaste para tu ahorro" m={soles(c.depositado)} />
        {c.mora > 0 && <Linea clase="resta" n="Mora que ya pagaste" nota="No es ahorro tuyo: se reparte entre todos." m={`− ${soles(c.mora)}`} />}
        <Linea clase="parcial" n="Tus aportes" nota={`${dias(c.dias.length)} pagados${c.nivelar.pagado > 0 ? `, ${soles(c.nivelar.pagado)} para nivelarte` : ''}${c.saldoAFavor > 0 ? ` y ${soles(c.saldoAFavor)} a favor` : ''}`} m={soles(a.aportes)} />
      </ul>
      <h3>Lo que vas ganando</h3>
      <ul className="simple">
        <Linea clase="suma" n="Por moras del grupo" m={`+ ${soles(a.partes.moras)}`} />
        <Linea clase="suma" n="Por intereses de préstamos" m={`+ ${soles(a.partes.intereses)}`} />
        {a.partes.retiros > 0 && <Linea clase="suma" n="Por quienes se retiraron" m={`+ ${soles(a.partes.retiros)}`} />}
        <Linea clase="parcial" n="Tu ganancia" nota={`Es el ${rendimiento(a.rinde)} de tus aportes.`} m={soles(a.ganado)} />
      </ul>
      <p className="cuentas-total"><span>Llevas ahorrado<small>Aportes más ganancia</small></span><strong>{soles(a.lleva)}</strong></p>

      <h3>Si el ahorro cerrara hoy</h3>
      <ul className="simple">
        <Linea n="Llevas ahorrado" m={soles(a.lleva)} />
        <Linea clase="resta" n={`${r.comisionPct}% de comisión`} nota="Una sola vez y solo sobre tus aportes. Tu ganancia va completa." m={`− ${soles(a.comision)}`} />
        {a.mora > 0 && <Linea clase="resta" n="Mora que debes" nota={`${dias(c.diasVencidos)} de atraso.`} m={`− ${soles(a.mora)}`} />}
        {prestamos.filter((x) => x.debe > 0).map((x) => (
          <Linea key={x.s.id} clase="resta" n="Préstamo que debes" m={`− ${soles(x.debe)}`}
            nota={`${soles(x.s.monto)} más ${soles(x.s.interes)} de interés${x.recargo > 0 ? ` y ${soles(x.recargo)} de recargo` : ''}${x.pagado > 0 ? `, menos ${soles(x.pagado)} que ya pagaste` : ''}.`} />
        ))}
        <Linea clase="parcial resultado" n="Recibirías" m={soles(a.cierre)} />
      </ul>

      <h3>Si te retiras hoy</h3>
      <ul className="simple">
        <Linea n="Tus aportes" nota="Quien se retira no recibe ganancia." m={soles(retiro.aportes)} />
        <Linea clase="resta" n={`${r.comisionPct}% que queda en el grupo`} m={`− ${soles(retiro.descuento)}`} />
        {retiro.cobrado > 0 && <Linea clase="resta" n="Préstamo que debes" m={`− ${soles(retiro.cobrado)}`} />}
        {retiro.cobradoCumples > 0 && <Linea clase="resta" n="Cumpleaños que te falta poner" m={`− ${soles(retiro.cobradoCumples)}`} />}
        <Linea clase="parcial resultado" n="Recibirías" m={soles(retiro.recibe)} />
      </ul>
      <p>Si completas el año{a.prestamo > 0 ? ' y pagas tu préstamo' : ''}, recibirías <strong>{soles(a.alFinal)}</strong>, contando solo lo ganado hasta hoy.</p>
      <p className="nota">{canasta > 0 && `Tu canasta va aparte: llevas ${soles(canasta)}. `}Son cálculos a la fecha. El monto final sale en el cierre del ahorro.</p>
    </div>
  )
}

const rendimiento = (n: number) => `${n.toLocaleString('es-PE', { maximumFractionDigits: 1 })}%`

/** Boleto con lo que lleva: la suma se puede comprobar a simple vista. Los descuentos se explican en el detalle. */
export function Boleto(p: DatosBoleto) {
  const { a } = p
  const [ver, setVer] = useState(false)
  const lineas = [
    { nombre: 'Tus aportes', monto: soles(a.aportes) },
    { nombre: `Ganancia ${rendimiento(a.rinde)}`, monto: `+ ${soles(a.ganado)}`, clase: 'suma' },
    ...(a.mora > 0 ? [{ nombre: 'Debes mora', monto: soles(a.mora), clase: 'resta' }] : []),
    ...(a.prestamo > 0 ? [{ nombre: 'Debes préstamo', monto: soles(a.prestamo), clase: 'resta' }] : []),
  ]
  return (
    <>
      <button type="button" className="boleto" onClick={() => setVer(true)}>
        <span className="boleto-total">
          <span>Llevas ahorrado</span>
          <strong><Cifra monto={a.lleva} /></strong>
          <span className="boleto-ver">Ver detalle</span>
        </span>
        <span className="boleto-lineas">
          {lineas.map((l) => <span key={l.nombre} className={l.clase}><span>{l.nombre}</span><b>{l.monto}</b></span>)}
        </span>
      </button>
      {ver && <Hoja titulo="Tu cuenta al detalle" cerrar={() => setVer(false)}><Detalle {...p} /></Hoja>}
    </>
  )
}
