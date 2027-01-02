import type { Persona, Sesion } from '../dominio/tipos'
import type { Datos } from './puerto'

/**
 * La cuenta de otra persona, tal como la ve, para ayudarla sin su contraseña.
 * Pasan las lecturas y subir sus comprobantes, a nombre de quien da soporte: cualquier otro método que se agregue después nace bloqueado.
 */
export function soloVer(datos: Datos, s: Sesion, p: Persona, volver: () => void): Datos {
  const nombre = p.nombre.split(' ')[0]
  const bloqueado = async () => { throw new Error(`Estás viendo la cuenta de ${nombre}. Desde aquí solo puedes subir sus comprobantes.`) }
  const copia = Object.fromEntries(Object.entries(datos).map(([k, v]) =>
    [k, typeof v !== 'function' || k.startsWith('observar') || k === 'verImagen' ? v : bloqueado]))
  return { ...(copia as unknown as Datos), viendo: nombre, subirYape: (_, y) => datos.subirPor(s, p, y), salir: async () => volver() }
}
