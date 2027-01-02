/** Fecha de calendario en Lima, AAAA-MM-DD. */
export type Fecha = string

/** Todo el dinero se guarda en céntimos enteros. */
export interface Reglas {
  /** Se ve en el ingreso y en el panel, por ejemplo «Ahorro 2027». */
  nombre: string
  inicio: Fecha
  /** Último día de aporte, incluido. */
  fin: Fecha
  cuotaDia: number
  moraDia: number
  /** semanal: la mora corre si termina el domingo sin pagar. diario: desde el día siguiente. */
  corte: 'semanal' | 'diario'
  /** Interés único de un préstamo de una sola cuota. */
  interesPct: number
  /** Interés único si se paga en varias cuotas, hasta CUOTAS_CORTAS. */
  cuotasPct: number
  /** Interés único si son más cuotas. */
  cuotasLargasPct: number
  /** Se presta hasta este porcentaje de lo aportado. */
  prestamoPct: number
  /** Los préstamos se abren cuando empieza este mes del ahorro: el 4 es abril si empezó en enero. */
  prestaMes: number
  /** Interés del préstamo extraordinario. */
  extraPct: number
  /** Mes del ahorro desde el que se puede pedir el extraordinario. */
  extraMes: number
  comisionPct: number
  /** Mínimo por mes de cada canasta. Desde ahí el aporte es libre y no lleva mora. */
  canastaMes: number
  cumple: number
  /** Yape o Plin donde se paga. Vacío si todavía no se puso. */
  pagoNumero: string
  pagoTitular: string
  /** Otro número, si el grupo recibe en dos cuentas. */
  pagoNumero2: string
  pagoTitular2: string
  /** Cuentas para transferir. */
  bancos?: CuentaBanco[]
  /** QR de Yape o Plin, ya recortado. */
  pagoQr?: { imagen: string; titular: string }
  /** Grupo de WhatsApp donde se envía el reporte del mes. El enlace es el de invitación; sirve para abrirlo. */
  grupo?: { nombre: string; enlace: string }
  /** Momento en que se abrió este año: lo registrado antes pertenece a los anteriores. */
  desde: number
  /** Lo pone reglasDe cuando la persona tiene plazo; no se guarda. */
  sinMoraHasta?: Fecha | ''
  /** Lo pone reglasDe cuando algún código empieza después: cuánto se cobra por día antes de esa fecha. No se guarda. */
  antes?: { desde: Fecha; cuotaDia: number; moraDia: number }
}

export interface CuentaBanco { banco: AppPago; numero: string; cci: string; titular: string }

export type Destino = 'ahorro' | 'prestamo' | 'canasta' | 'cumple'

export interface Persona {
  clave: string
  nombre: string
  celular: string
  /** MM-DD, o vacío */
  cumple: string
  /** MM-DD en que recibe, si el sorteo lo pasó a otro mes. */
  turno?: string
  activo: boolean
  /** Se retiró del ahorro pero sigue pagando su canasta. */
  soloCanasta: boolean
  /** Cada código aporta y recibe una parte. Una persona puede tener más de uno. */
  codigos: string[]
  /** Cuántas canastas navideñas aporta. */
  canastas: number
  /** Con qué entra a la app. Vacío si todavía no se le creó. */
  usuario: string
  /** Quien entra tarde se iguala sin mora hasta esta fecha. Vacío si no tiene plazo. */
  plazo: Fecha | ''
  /** Códigos que se cobran recién desde esa fecha. Lo de los días anteriores se nivela después, sin mora. */
  tarde?: { codigos: string[]; desde: Fecha } | null
}

/** `referencia` de un pago de ahorro que nivela los códigos que empezaron después. */
export const NIVELAR = 'nivelar'

/** Dinero que sale de la caja hacia una persona. */
export interface Salida {
  id: string
  clave: string
  tipo: 'prestamo' | 'cumple' | 'retiro' | 'canasta'
  fecha: Fecha
  monto: number
  /** Solo préstamos */
  interes: number
  /** Solo retiros: deuda de préstamos que se cobró de sus aportes. */
  prestamo?: number
  /** Solo retiros: lo que se le descontó para los cumpleaños de los demás, por código del festejado. */
  cumples?: Record<string, number>
  /** El día de la última cuota. */
  vence: Fecha
  /** En cuántas cuotas mensuales se paga. Sin esto, en una. */
  cuotas?: number
  /** Solo préstamos especiales: los depósitos con que cubrió la deuda. Se anulan con él. */
  cubre?: string[]
  /** Préstamo extraordinario. */
  extra?: boolean
  /** Tiene guardada la imagen del desembolso, con el mismo id. */
  voucher?: boolean
  estado: 'vigente' | 'anulada'
  motivo: string
  creado: number
}

export type EstadoDeposito = 'revision' | 'aprobado' | 'rechazado' | 'anulado'

/** Al agregar una, agregarla también en firestore.rules y en ui/Pagos.tsx. */
export type AppPago = 'yape' | 'plin' | 'sip' | 'bim' | 'izipay' | 'prexpe' | 'ligo' | 'bcp' | 'bbva' | 'interbank' | 'scotiabank' | 'falabella' | 'ripley' | 'banbif' | 'pichincha' | 'nacion' | 'mibanco' | 'arequipa' | 'huancayo' | 'piura' | 'banco' | 'otro'

export interface Deposito {
  id: string
  clave: string
  fecha: Fecha
  monto: number
  para: Destino
  /** En cumpleaños, el código del festejado, o varios separados por comas si un pago es para más de uno. En ahorro, NIVELAR o vacío. */
  referencia: string
  operacion: string
  /** `yape` es cualquier pago con comprobante; `app` dice por dónde se hizo. */
  medio: 'yape' | 'efectivo'
  app?: AppPago
  estado: EstadoDeposito
  motivo: string
  /** Huella del archivo original, para detectar la misma captura dos veces. */
  huella: string
  /** Lo subió el super administrador por la persona. */
  soporte?: boolean
  /** Salió de un préstamo especial: nadie trajo ese dinero. */
  dePrestamo?: boolean
  creado: number
}

/** `encargado` es el coordinador. */
export type Rol = 'super' | 'encargado' | 'participante'

export interface Sesion {
  uid: string
  nombre: string
  rol: Rol
  /** Su cuenta de ahorro. Quien administra o coordina también la tiene si participa. */
  clave?: string
  /** Entró con la contraseña que le dieron y todavía no crea la suya. */
  temporal?: boolean
}

export interface Acceso extends Sesion {
  activo: boolean
  usuario?: string
}

/** Pedido de préstamo de una persona. El dinero sale recién cuando el coordinador lo aprueba. */
export interface Solicitud {
  id: string
  clave: string
  monto: number
  nota: string
  /** Pide el extraordinario. */
  extra?: boolean
  /** Sin esto, en una. */
  cuotas?: number
  estado: 'pendiente' | 'aprobada' | 'rechazada' | 'cancelada'
  respuesta: string
  creado: number
}

export interface Registro {
  id: string
  nombre: string
  accion: string
  cuando: number
}

/** Un año ya cerrado. Sus depósitos y salidas siguen guardados; aquí quedan las reglas y las personas de entonces. */
export interface Temporada {
  id: string
  reglas: Reglas
  personas: Persona[]
  desde: number
  hasta: number
}

/** Lo único del grupo que ve un participante. */
export interface Grupo {
  total: number
  participantes: number
  codigos?: number
  /** Quiénes participan y con qué códigos, por nombre. */
  lista?: { nombre: string; codigos: string[] }[]
  /** Lo que cada código lleva ganado con moras, intereses y retiros, antes de la comisión. */
  ganancia?: { moras: number; intereses: number; retiros: number }
  /** `reunido`: lo que ya pusieron los demás para ese cumpleaños; `pusieron`: cuántos. */
  cumples: { codigo: string; nombre: string; fecha: Fecha; sorteo?: boolean; reunido?: number; pusieron?: number }[]
}

/** Según el encargado (audios del 2026-12-26 y 2026-12-27). */
export const REGLAS_2027: Reglas = {
  nombre: 'Ahorro 2027',
  inicio: '2027-01-01',
  fin: '2027-11-30',
  cuotaDia: 500,
  moraDia: 200,
  corte: 'diario',
  interesPct: 15,
  cuotasPct: 20,
  cuotasLargasPct: 25,
  prestamoPct: 80,
  prestaMes: 4,
  extraPct: 20,
  extraMes: 2,
  comisionPct: 10,
  canastaMes: 1500,
  cumple: 3000,
  pagoNumero: '',
  pagoTitular: '',
  pagoNumero2: '',
  pagoTitular2: '',
  desde: 0,
}
