import type { Acceso, AppPago, Deposito, Fecha, Grupo, Persona, Registro, Reglas, Salida, Sesion, Solicitud, Temporada } from '../dominio/tipos'

export type Baja = () => void
export type Falla = (e: Error) => void

export interface NuevoYape {
  app: AppPago
  fecha: Fecha
  monto: number
  para: Deposito['para']
  referencia: string
  operacion: string
  huella: string
  imagen: string
}

export type Efectivo = Pick<Deposito, 'fecha' | 'monto' | 'para' | 'referencia'>
export type NuevaSalida = Pick<Salida, 'tipo' | 'fecha' | 'monto' | 'interes' | 'vence' | 'extra' | 'cuotas'> & {
  /** El voucher del desembolso. */
  imagen?: string
  /** Préstamo especial: los pagos de su deuda que se registran con él. */
  cubre?: Pick<Deposito, 'para' | 'monto' | 'referencia'>[]
}

export interface NuevoRetiro {
  fecha: Fecha
  monto: number
  /** Deuda de préstamos que se cobra de sus aportes. */
  prestamo: number
  /** Lo que se le descuenta para los cumpleaños de los demás, por código. */
  cumples: Record<string, number>
  /** Lo que se le devuelve de su canasta. */
  canasta: number
  sigueCanasta: boolean
}

export interface NuevoUsuario {
  nombre: string
  usuario: string
  /** Temporal: al entrar, la persona crea la suya. */
  contrasena: string
  /** Su cuenta de ahorro. Sin persona, es un coordinador que no participa. */
  persona?: Persona
  /** Coordina y además ahorra: un solo usuario para las dos cosas. */
  coordina?: boolean
  /** Falso para darle una contraseña nueva a quien ya tiene usuario. */
  nuevo: boolean
}
export type ReglasEditables = Omit<Reglas, 'desde' | 'sinMoraHasta' | 'antes'>
export interface NuevoAnio {
  reglas: ReglasEditables
  /** Claves de quienes siguen; los demás quedan fuera del grupo. */
  siguen: string[]
}
export type NuevaSolicitud = Pick<Solicitud, 'monto' | 'nota' | 'extra' | 'cuotas'>
export type Respuesta = { salida: NuevaSalida } | { motivo: string }

export type Revision =
  | { estado: 'aprobado'; fecha: Fecha; monto: number; para: Deposito['para']; referencia: string }
  | { estado: 'rechazado' | 'anulado'; motivo: string }

export interface Datos {
  demo: boolean
  /** Nombre de la persona cuya cuenta mira el super administrador. Solo puede subir sus comprobantes. */
  viendo?: string

  /** El nombre del ahorro, que se lee antes de entrar. */
  observarNombre(cb: (nombre: string) => void): Baja
  observarReglas(cb: (r: Reglas) => void, falla: Falla): Baja

  // Participante, con su usuario
  observarPersona(clave: string, cb: (p: Persona | null) => void, falla: Falla): Baja
  observarDepositosDe(clave: string, cb: (d: Deposito[]) => void, falla: Falla): Baja
  observarSalidasDe(clave: string, cb: (s: Salida[]) => void, falla: Falla): Baja
  observarGrupo(clave: string, cb: (g: Grupo | null) => void, falla: Falla): Baja
  observarSolicitudesDe(clave: string, cb: (s: Solicitud[]) => void, falla: Falla): Baja
  pedirPrestamo(clave: string, x: NuevaSolicitud): Promise<void>
  cancelarSolicitud(s: Solicitud): Promise<void>
  subirYape(clave: string, y: NuevoYape): Promise<void>
  /** La foto de la persona, o vacío. */
  observarFotoDe(clave: string, cb: (foto: string) => void): Baja
  /** La guarda la misma persona o el personal. Vacía, la quita. */
  guardarFoto(clave: string, foto: string): Promise<void>
  /** La propia persona completa lo que le falta. El cumpleaños ya registrado solo lo cambia el coordinador. */
  completarDatos(clave: string, x: Pick<Persona, 'celular' | 'cumple'>): Promise<void>
  /** El comprobante de un depósito o el voucher de un préstamo. */
  verImagen(d: Pick<Deposito, 'clave' | 'id'>): Promise<string | null>

  // Ingreso
  observarSesion(cb: (s: Sesion | null) => void): Baja
  /** El super administrador entra con su correo; los demás, con su usuario. */
  entrar(usuario: string, contrasena: string): Promise<void>
  cambiarContrasena(nueva: string): Promise<void>
  recuperar(correo: string): Promise<void>
  salir(): Promise<void>

  // Personal
  /** Crea el usuario o le cambia la contraseña; la anterior deja de servir. */
  darUsuario(s: Sesion, x: NuevoUsuario): Promise<void>
  observarSolicitudes(cb: (s: Solicitud[]) => void, falla: Falla): Baja
  /** Aprobar registra también el préstamo. */
  responderSolicitud(s: Sesion, p: Persona, x: Solicitud, r: Respuesta): Promise<void>
  /** Todas las fotos, por clave de la persona. */
  observarFotos(cb: (f: Record<string, string>) => void): Baja
  observarPersonas(cb: (p: Persona[]) => void, falla: Falla): Baja
  observarDepositos(cb: (d: Deposito[]) => void, falla: Falla): Baja
  guardarPersona(s: Sesion, p: Persona, nueva: boolean): Promise<void>
  /** El mes en que recibe cada uno según el sorteo; vacío lo devuelve al de su cumpleaños. */
  guardarTurnos(s: Sesion, turnos: { clave: string; turno: string }[], texto: string): Promise<void>
  registrarEfectivo(s: Sesion, p: Persona, e: Efectivo): Promise<void>
  revisar(s: Sesion, p: Persona, d: Deposito, r: Revision): Promise<void>
  observarSalidas(cb: (s: Salida[]) => void, falla: Falla): Baja
  /** Da de baja a la persona. */
  retirar(s: Sesion, p: Persona, x: NuevoRetiro): Promise<void>
  /** Devolver la canasta de quien ya se retiró cierra también su canasta. */
  registrarSalida(s: Sesion, p: Persona, x: NuevaSalida): Promise<void>
  /** Anular un retiro reactiva a la persona. Anular un préstamo especial anula también los pagos que salieron de él. */
  anularSalida(s: Sesion, p: Persona, x: Salida, motivo: string): Promise<void>
  publicarGrupo(claves: string[], g: Grupo): Promise<void>

  // Solo super administrador
  guardarReglas(s: Sesion, r: ReglasEditables): Promise<void>
  observarTemporadas(cb: (t: Temporada[]) => void, falla: Falla): Baja
  /** Archiva el año actual y abre otro en cero. No borra nada. */
  abrirAnio(s: Sesion, actual: { reglas: Reglas; personas: Persona[] }, x: NuevoAnio): Promise<void>
  observarRegistros(cb: (r: Registro[]) => void, falla: Falla): Baja
  observarAccesos(cb: (a: Acceso[]) => void, falla: Falla): Baja
  /** Soporte: sube el comprobante de una persona. Entra en revisión, como si lo enviara ella. */
  subirPor(s: Sesion, p: Persona, y: NuevoYape): Promise<void>
  cambiarAcceso(s: Sesion, a: Acceso, activo: boolean): Promise<void>
}

/** Al cambiar la contraseña, quien coordina sigue coordinando; si le habían quitado el acceso, vuelve solo como participante. */
export const rolDe = (x: NuevoUsuario, antes?: { rol?: string; activo?: boolean }) =>
  !x.persona || x.coordina || (antes?.rol === 'encargado' && antes.activo) ? 'encargado' as const : 'participante' as const
