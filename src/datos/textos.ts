import { soles, type EstadoCuenta } from '../dominio/dinero'
import { fechaCorta } from '../dominio/fechas'
import { codigosTarde, cuentasDePago, esNivelar, type EstadoPrestamo, type Turno } from '../dominio/fondos'
import type { Deposito, Persona, Reglas, Salida, Solicitud } from '../dominio/tipos'
import type { Efectivo, NuevoYape, NuevaSalida, NuevoRetiro, NuevoUsuario, Respuesta, Revision } from './puerto'

export const DESTINOS: Record<Deposito['para'], string> = { ahorro: 'aportes', prestamo: 'préstamo', canasta: 'canasta', cumple: 'cumpleaños' }
export const destino = (d: { para: Deposito['para']; referencia: string }) =>
  esNivelar(d) ? 'nivelarse' : DESTINOS[d.para] + (d.para === 'cumple' ? ` ${d.referencia.includes(',') ? 'de los códigos' : 'del código'} ${d.referencia.replaceAll(',', ', ')}` : '')

export function textoRevision(p: Persona, d: Deposito, r: Revision): string {
  if (r.estado === 'aprobado') {
    const cambios = [
      r.monto !== d.monto && `monto corregido de ${soles(d.monto)}`,
      r.fecha !== d.fecha && `fecha corregida de ${d.fecha} a ${r.fecha}`,
      (r.para !== d.para || r.referencia !== d.referencia) && `pasó de ${destino(d)} a ${destino(r)}`,
    ].filter(Boolean)
    return `Aprobó ${soles(r.monto)} de ${p.nombre} para ${destino(r)}${cambios.length ? ` (${cambios.join(', ')})` : ''}`
  }
  return `${r.estado === 'anulado' ? 'Anuló' : 'Rechazó'} ${soles(d.monto)} de ${p.nombre}: ${r.motivo}`
}

export const textoSoporte = (p: Persona, y: Pick<NuevoYape, 'monto' | 'para' | 'referencia' | 'fecha'>) =>
  `Subió por ${p.nombre} su comprobante de ${soles(y.monto)} del ${fechaCorta(y.fecha)} para ${destino(y)}`
export const textoEfectivo = (p: Persona, e: Efectivo) =>
  `Registró ${soles(e.monto)} en efectivo de ${p.nombre} para ${destino(e)}`
export const enCuotas = (x: { cuotas?: number }) => ((x.cuotas ?? 1) > 1 ? ` en ${x.cuotas} cuotas` : '')
const cubierto = (x: NuevaSalida) => (x.cubre ?? []).reduce((t, c) => t + c.monto, 0)
export const textoSalida = (p: Persona, x: NuevaSalida) =>
  x.tipo === 'prestamo'
    ? `Prestó ${soles(x.monto)} a ${p.nombre}${x.extra ? ' como préstamo extraordinario' : ''}${enCuotas(x)}, con ${soles(x.interes)} de interés${x.cubre ? `. De ahí, ${soles(cubierto(x))} cubrieron su deuda y recibió ${soles(x.monto - cubierto(x))}` : ''}`
    : x.tipo === 'cumple'
      ? `Entregó ${soles(x.monto)} a ${p.nombre} por su cumpleaños`
      : `Devolvió ${soles(x.monto)} de canasta a ${p.nombre}`
export const textoRetiro = (p: Persona, x: NuevoRetiro) => {
  const cumples = Object.values(x.cumples).reduce((t, m) => t + m, 0)
  return `Retiró a ${p.nombre} y le devolvió ${soles(x.monto)}${x.prestamo ? `, con ${soles(x.prestamo)} cobrados por su préstamo` : ''}${cumples ? `, con ${soles(cumples)} para los cumpleaños que le faltaban` : ''}${x.canasta ? `, más ${soles(x.canasta)} de canasta` : ''}${x.sigueCanasta ? '; sigue con su canasta' : ''}`
}
export const textoAnular = (p: Persona, x: Salida, motivo: string) =>
  `Anuló ${{ prestamo: 'el préstamo', cumple: 'la entrega de cumpleaños', retiro: 'el retiro', canasta: 'la devolución de canasta' }[x.tipo]} de ${soles(x.monto)} de ${p.nombre}: ${motivo}`
export const textoPersona = (p: Persona, nueva: boolean) =>
  `${nueva ? 'Agregó a' : 'Editó a'} ${p.nombre}${p.activo ? '' : ' (de baja)'}${p.plazo ? `, con plazo sin mora hasta el ${p.plazo}` : ''}${p.tarde ? `, con el código ${codigosTarde(p).join(', ')} desde el ${p.tarde.desde}` : ''}`
export const textoSorteo = (ts: Turno[]) => `Sorteó los cumpleaños: ${ts.map((t) => `${t.nombre} recibe el ${fechaCorta(t.fecha)}`).join(', ')}`
export const textoUsuario = (x: NuevoUsuario) =>
  x.nuevo ? `Creó el usuario ${x.usuario} para ${x.nombre}${x.persona && !x.coordina ? '' : ', como coordinador'}` : `Dio una contraseña nueva a ${x.nombre} (${x.usuario})${x.coordina ? ', como coordinador' : ''}`
export const textoRespuesta = (p: Persona, x: Solicitud, r: Respuesta) =>
  'salida' in r ? `${textoSalida(p, r.salida)}. Había pedido ${soles(x.monto)}` : `No aprobó el préstamo${x.extra ? ' extraordinario' : ''} de ${soles(x.monto)} que pidió ${p.nombre}: ${r.motivo}`
/** Mensaje de WhatsApp con todo lo que la persona debe y cómo pagarlo. */
export function recordatorio(p: Persona, c: EstadoCuenta, prestamos: EstadoPrestamo[], r: Reglas, enlace: string): string {
  const vencidos = prestamos.filter((x) => x.estado === 'vencido')
  const partes = [`Hola ${p.nombre.split(' ')[0]}, te escribo por el ${r.nombre} ESYSVA.`]
  if (c.deuda > 0) partes.push(`Tienes ${soles(c.deuda)} atrasados (${c.diasVencidos} ${c.diasVencidos === 1 ? 'día' : 'días'}, con mora).`)
  if (c.nivelar.toca && c.nivelar.falta > 0) partes.push(`Te faltan ${soles(c.nivelar.falta)} para nivelar tu código ${codigosTarde(p).join(', ')}. Puedes pagarlo por partes, sin mora.`)
  for (const x of vencidos) partes.push(`Tu préstamo de ${soles(x.s.monto)} ${x.cuotas.length > 1 ? `tiene atrasada la cuota ${x.actual.n} de ${x.cuotas.length}, que venció el` : 'venció el'} ${fechaCorta(x.actual.vence)}. Debes ${soles(x.atrasado)}.`)
  if (partes.length === 1) return partes[0]
  const cuentas = cuentasDePago(r).map((x) => `${x.numero}${x.titular ? ` (${x.titular})` : ''}`)
  if (cuentas.length > 0) partes.push(`Puedes pagar por Yape o Plin al ${cuentas.join(' o al ')}.`)
  const otras = [r.pagoQr?.imagen && 'con QR', r.bancos?.length && 'por transferencia'].filter(Boolean).join(' o ')
  if (otras) partes.push(`${cuentas.length > 0 ? 'También puedes' : 'Puedes'} pagar ${otras}: los datos están en la app, en «Subir mi comprobante».`)
  partes.push(`Cuando pagues, entra con tu usuario y sube tu comprobante: ${enlace}`)
  return partes.join(' ')
}
/** Lo que la persona ve en su cuenta. */
export const respuestaPara = (x: Solicitud, r: Respuesta) =>
  'motivo' in r ? r.motivo
    : r.salida.cubre ? `Te prestaron ${soles(r.salida.monto)}: ${soles(cubierto(r.salida))} cubrieron tu deuda y recibiste ${soles(r.salida.monto - cubierto(r.salida))}`
    : r.salida.monto === x.monto && (r.salida.cuotas ?? 1) === (x.cuotas ?? 1) ? '' : `Te prestaron ${soles(r.salida.monto)}${enCuotas(r.salida) || ' en una cuota'}`
export const textoAnio = (antes: string, ahora: string) => `Cerró ${antes} y abrió ${ahora}`
export const TEXTO_REGLAS = 'Cambió las reglas del ahorro'
