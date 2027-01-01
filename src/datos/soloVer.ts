import type { Datos } from './puerto'

/**
 * La cuenta de otra persona, tal como la ve, para ayudarla sin su contraseña.
 * Solo pasan las lecturas: cualquier método que se agregue después nace bloqueado.
 */
export function soloVer(datos: Datos, nombre: string, volver: () => void): Datos {
  const bloqueado = async () => { throw new Error(`Estás viendo la cuenta de ${nombre}. Desde aquí no se puede enviar ni cambiar nada.`) }
  const copia = Object.fromEntries(Object.entries(datos).map(([k, v]) =>
    [k, typeof v !== 'function' || k.startsWith('observar') || k === 'verImagen' ? v : bloqueado]))
  return { ...(copia as unknown as Datos), viendo: nombre, salir: async () => volver() }
}
