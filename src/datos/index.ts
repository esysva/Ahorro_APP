import { ES_DEMO } from './config'
import type { Datos } from './puerto'

export const cargarDatos = async (): Promise<Datos> =>
  ES_DEMO ? (await import('./demo')).crearDemo() : (await import('./firebase')).crearFirebase()
