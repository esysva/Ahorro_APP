import { BASE } from '../rutas'
import { useState } from 'react'
import type { AppPago, Deposito } from '../dominio/tipos'
import { Icono } from './Adornos'

interface App { id: AppPago; nombre: string; sinLogo?: boolean }
/** Por dónde se paga. Los logos son los de cada marca, solo para reconocerla. */
const GRUPOS: { nombre: string; apps: App[] }[] = [
  { nombre: 'Billeteras', apps: [
    { id: 'yape', nombre: 'Yape' }, { id: 'plin', nombre: 'Plin' }, { id: 'sip', nombre: 'Sip' }, { id: 'bim', nombre: 'Bim' },
    { id: 'izipay', nombre: 'Izipay' }, { id: 'prexpe', nombre: 'Prexpe' }, { id: 'ligo', nombre: 'Ligo' },
  ] },
  { nombre: 'Bancos', apps: [
    { id: 'bcp', nombre: 'BCP' }, { id: 'bbva', nombre: 'BBVA' }, { id: 'interbank', nombre: 'Interbank' }, { id: 'scotiabank', nombre: 'Scotiabank' }, { id: 'falabella', nombre: 'Falabella' },
    { id: 'ripley', nombre: 'Ripley' }, { id: 'banbif', nombre: 'BanBif' }, { id: 'pichincha', nombre: 'Pichincha' }, { id: 'nacion', nombre: 'Nación' }, { id: 'mibanco', nombre: 'Mibanco' },
  ] },
  { nombre: 'Cajas y otros', apps: [
    { id: 'arequipa', nombre: 'Caja Arequipa' }, { id: 'huancayo', nombre: 'Caja Huancayo' }, { id: 'piura', nombre: 'Caja Piura' },
    { id: 'banco', nombre: 'Otro banco', sinLogo: true }, { id: 'otro', nombre: 'Otro', sinLogo: true },
  ] },
]
const APPS = GRUPOS.flatMap((g) => g.apps)
/** Las que se ven sin abrir la lista completa. */
const PRIMERAS: AppPago[] = ['yape', 'plin', 'sip', 'bcp', 'bbva', 'interbank', 'scotiabank', 'falabella', 'bim', 'nacion', 'ripley']

/** Donde el grupo puede tener una cuenta para transferencias. */
export const BANCOS = APPS.slice(GRUPOS[0].apps.length).filter((a) => a.id !== 'otro')

type Medio = Pick<Deposito, 'medio' | 'app' | 'dePrestamo'>
const appDe = (d: Medio) => APPS.find((a) => a.id === d.app)

export const nombrePago = (d: Medio) => d.dePrestamo ? 'Préstamo especial' : d.medio === 'efectivo' ? 'Efectivo' : d.app === 'banco' ? 'Transferencia' : d.app === 'otro' ? 'Comprobante' : appDe(d)?.nombre ?? 'Comprobante'

export function LogoPago({ d }: { d: Medio }) {
  const app = d.medio === 'yape' ? appDe(d) : undefined
  return <span className="logo-pago" aria-hidden="true">{app && !app.sinLogo ? <img src={`${BASE}pagos/${app.id}.webp`} alt="" width="44" height="44" /> : <Icono de={d.medio === 'efectivo' ? 'prestamo' : d.app === 'banco' ? 'banco' : 'depositos'} />}</span>
}

/** Primero las más usadas; las demás, ordenadas por tipo, con «Ver más». */
export function ElegirApp({ app, elegir }: { app?: AppPago; elegir: (a: AppPago) => void }) {
  const [todas, setTodas] = useState(false)
  const boton = (a: App) => <button type="button" key={a.id} aria-pressed={app === a.id} onClick={() => elegir(a.id)}><LogoPago d={{ medio: 'yape', app: a.id }} /><span>{a.nombre}</span></button>
  if (!todas) return (
    <div className="por-app">
      {PRIMERAS.map((id) => boton(APPS.find((a) => a.id === id)!))}
      <button type="button" onClick={() => setTodas(true)}><span className="logo-pago mas" aria-hidden="true"><i /><i /><i /></span><span>Ver más</span></button>
    </div>
  )
  return <>{GRUPOS.map((g) => <div key={g.nombre} role="group" aria-label={g.nombre}><p className="por-app-grupo">{g.nombre}</p><div className="por-app">{g.apps.map(boton)}</div></div>)}</>
}
