import { ahora, hoyLima, simularHoy, sumarDias } from '../dominio/fechas'
import { NIVELAR, REGLAS_2027, type Acceso, type Deposito, type Persona, type Registro, type Reglas, type Salida, type Sesion, type Solicitud, type Temporada } from '../dominio/tipos'
import { deTemporada, grupoDe, mesesDespues } from '../dominio/fondos'
import { rolDe, type Datos, type NuevaSalida } from './puerto'
import { TEXTO_REGLAS, textoAnio, textoAnular, textoEfectivo, textoPersona, respuestaPara, textoRespuesta, textoRetiro, textoRevision, textoSalida, textoSoporte, textoUsuario } from './textos'

/** Modo demostración: todo vive en este navegador, con personas inventadas. */
interface Base {
  reglas: Reglas
  personas: Persona[]
  depositos: Deposito[]
  salidas: Salida[]
  imagenes: Record<string, string>
  registros: Registro[]
  fotos: Record<string, string>
  temporadas: Temporada[]
  solicitudes: Solicitud[]
  accesos: (Acceso & { contrasena: string })[]
}

const LLAVE = 'ahorro-esysva-demo-17'
/** Las fechas son las reales del ahorro; la demostración lo muestra ya avanzado. */
const HOY_DEMO = '2027-03-19'
/** La sesión es por pestaña, para probar los dos links a la vez. */
const SESION = LLAVE + '-sesion'
const id = () => crypto.randomUUID()

const captura = (monto: number) =>
  'data:image/svg+xml,' +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="480"><rect width="360" height="480" fill="#dfe5f1"/><g font-family="sans-serif" text-anchor="middle" fill="#1b2a63"><text x="180" y="210" font-size="22">Captura de ejemplo</text><text x="180" y="265" font-size="44" font-weight="700">S/${monto / 100}</text></g></svg>`,
  )

function semilla(): Base {
  const hoy = hoyLima()
  const { inicio } = REGLAS_2027
  const md = (dias: number) => sumarDias(hoy, dias).slice(5)
  type Yape = [dia: number, soles: number, para?: Deposito['para'], referencia?: string]
  // Personas inventadas: nombre, cumpleaños, códigos, canastas y depósitos (día desde el inicio, monto)
  const gente: [string, string, string[], number, Yape[]][] = [
    ['Rosa Demo', '08-14', ['01'], 1, [[0, 140], [28, 140], [56, 140], [3, 20, 'canasta'], [40, 30, 'canasta'], [66, 30, 'cumple', '02'], [75, 30, 'cumple', '08']]],
    ['Luis Demo', md(-6), ['02'], 0, [[0, 140], [28, 140], [56, 35], [72, 49], [68, 172.5, 'prestamo'], [76, 30, 'cumple', '08']]],
    ['Carmen Demo', '07-02', ['03', '04'], 0, [[0, 140], [28, 155], [56, 290], [61, 100, 'ahorro', NIVELAR], [67, 30, 'cumple', '02'], [74, 30, 'cumple', '08']]],
    ['Jorge Demo', '05-20', ['05'], 0, [[0, 140], [28, 70]]],
    ['Elena Demo', md(12), ['06'], 1, [[0, 140], [28, 140], [56, 105], [10, 15, 'canasta']]],
    ['Pedro Demo', '05-18', ['07'], 2, [[0, 560], [5, 90, 'canasta'], [68, 30, 'cumple', '02'], [77, 30, 'cumple', '08']]],
    // Cumple años justo hoy, para ver su saludo
    ['Sofía Demo', md(0), ['08'], 1, [[0, 140], [28, 140], [56, 140], [9, 45, 'canasta'], [70, 30, 'cumple', '02'], [62, 120, 'prestamo']]],
  ]
  const APPS = ['yape', 'sip', 'plin', 'yape', 'falabella', 'scotiabank'] as const
  const personas: Persona[] = gente.map(([nombre, cumple, codigos, canastas], i) => ({
    clave: `demo-${i + 1}`, nombre, cumple, codigos, canastas, celular: '', activo: true, soloCanasta: false, plazo: '',
    // Su segundo código empieza en marzo y va nivelando lo anterior
    ...(codigos.includes('04') && { tarde: { codigos: ['04'], desde: '2027-03-01' } }),
    usuario: nombre === 'Pedro Demo' ? 'coordinador' : nombre.split(' ')[0].toLowerCase().replace('í', 'i'),
  }))
  const depositos: Deposito[] = gente.flatMap(([, , , , pagos], i) =>
    pagos.map(([dia, monto, para = 'ahorro', referencia = ''], n): Deposito => {
      const fecha = sumarDias(inicio, dia)
      return {
        id: `d${i}-${n}`, clave: `demo-${i + 1}`, fecha, monto: monto * 100, para, referencia, operacion: `${4000 + i * 10 + n}`,
        medio: 'yape', app: APPS[(i + n) % APPS.length], estado: 'aprobado', motivo: '', huella: '', creado: Date.parse(fecha),
      }
    }),
  )
  depositos.push({
    id: 'nuevo', clave: 'demo-5', fecha: hoy, monto: 3500, para: 'ahorro', referencia: '', operacion: '5001', medio: 'yape', app: 'plin',
    estado: 'revision', motivo: '', huella: '', creado: ahora(),
  })
  const prestamo = (persona: number, dia: number, soles: number, cuotas = 1): Salida => {
    const fecha = sumarDias(inicio, dia)
    return {
      id: `p${persona}`, clave: `demo-${persona}`, tipo: 'prestamo', fecha, monto: soles * 100, interes: soles * (cuotas > 1 ? 20 : 15),
      vence: mesesDespues(fecha, cuotas), ...(cuotas > 1 && { cuotas }), estado: 'vigente', motivo: '', creado: Date.parse(fecha),
    }
  }
  return {
    // La demostración es de marzo y ya muestra préstamos
    reglas: { ...REGLAS_2027, prestaMes: 2, pagoNumero: '900 000 000', pagoTitular: 'Pedro Demo', pagoNumero2: '900 000 001', pagoTitular2: 'Empresa Demo EIRL', bancos: [{ banco: 'interbank', numero: '000-0000000001', cci: '00300000000000000178', titular: 'Empresa Demo EIRL' }, { banco: 'bbva', numero: '0011-0000-0000000001', cci: '01100000000000000178', titular: 'Pedro Demo' }], grupo: { nombre: 'AHORRO DEMO', enlace: '' } },
    fotos: {},
    temporadas: [],
    personas,
    depositos,
    salidas: [prestamo(2, 40, 150), prestamo(1, 62, 250), prestamo(5, 36, 200), prestamo(7, 36, 300, 3)],
    imagenes: Object.fromEntries(depositos.map((d) => [d.id, captura(d.monto)])),
    registros: [],
    solicitudes: [{ id: 'sol1', clave: 'demo-6', monto: 30000, nota: 'Para los útiles del colegio', estado: 'pendiente', respuesta: '', creado: ahora() }],
    accesos: [
      // Luis administra y también ahorra: con cualquiera de sus dos cuentas llega a lo mismo
      { uid: 'super', nombre: 'Luis Demo', usuario: 'super', contrasena: 'demo1234', rol: 'super', clave: 'demo-2', activo: true },
      // Pedro coordina y también ahorra, con un solo usuario
      { uid: 'coordinador', nombre: 'Pedro Demo', usuario: 'coordinador', contrasena: 'demo1234', rol: 'encargado', clave: 'demo-6', activo: true },
      ...personas.filter((p) => p.usuario !== 'coordinador').map((p) => ({
        uid: p.clave, nombre: p.nombre, usuario: p.usuario, contrasena: 'demo1234', rol: p.usuario === 'luis' ? 'super' as const : 'participante' as const, clave: p.clave, activo: true, temporal: p.usuario === 'jorge',
      })),
    ],
  }
}

export function crearDemo(): Datos {
  simularHoy(HOY_DEMO)
  const leer = (): Base => {
    try {
      return JSON.parse(localStorage.getItem(LLAVE)!) ?? semilla()
    } catch {
      return semilla()
    }
  }
  let base = leer()
  const oyentes = new Set<() => void>()
  addEventListener('storage', (e) => {
    if (e.key !== LLAVE) return
    base = leer()
    oyentes.forEach((f) => f())
  })

  async function cambiar(f: (b: Base) => void) {
    const copia = structuredClone(base)
    f(copia)
    localStorage.setItem(LLAVE, JSON.stringify(copia))
    base = copia
    oyentes.forEach((o) => o())
  }
  function observar<T>(elegir: (b: Base) => T, cb: (v: T) => void) {
    const f = () => cb(elegir(base))
    oyentes.add(f)
    queueMicrotask(f)
    return () => void oyentes.delete(f)
  }
  const anotar = (b: Base, s: Sesion, accion: string) =>
    b.registros.unshift({ id: id(), nombre: s.nombre, accion, cuando: ahora() })

  /** La salida y, si es un préstamo especial, los pagos de la deuda que cubre. */
  const ponerSalida = (b: Base, clave: string, { cubre = [], imagen, ...x }: NuevaSalida) => {
    const pagos = cubre.map((pago): Deposito => ({ ...pago, id: id(), clave, fecha: x.fecha, operacion: '', huella: '', motivo: '', medio: 'efectivo', dePrestamo: true, estado: 'aprobado', creado: ahora() }))
    b.depositos.push(...pagos)
    const nueva = id()
    if (imagen) b.imagenes[nueva] = imagen
    b.salidas.push({ ...x, ...(pagos.length > 0 && { cubre: pagos.map((d) => d.id) }), ...(imagen && { voucher: true }), id: nueva, clave, estado: 'vigente', motivo: '', creado: ahora() })
  }

  return {
    demo: true,
    observarNombre: (cb) => observar((b) => b.reglas.nombre, cb),
    observarReglas: (cb) => observar((b) => b.reglas, cb),
    observarPersona: (clave, cb) => observar((b) => b.personas.find((p) => p.clave === clave) ?? null, cb),
    observarDepositosDe: (clave, cb) => observar((b) => b.depositos.filter((d) => d.clave === clave), cb),
    observarSalidasDe: (clave, cb) => observar((b) => b.salidas.filter((s) => s.clave === clave), cb),
    // Aquí todo está a la mano: se calcula al momento, sin esperar a que el coordinador abra su panel.
    observarGrupo: (_, cb) => observar((b) => grupoDe(b.reglas, b.personas, deTemporada(b.depositos, b.reglas.desde), deTemporada(b.salidas, b.reglas.desde), hoyLima()), cb),
    observarSolicitudesDe: (clave, cb) => observar((b) => b.solicitudes.filter((s) => s.clave === clave), cb),
    pedirPrestamo: (clave, x) =>
      cambiar((b) => void b.solicitudes.push({ ...x, id: id(), clave, estado: 'pendiente', respuesta: '', creado: ahora() })),
    cancelarSolicitud: (x) =>
      cambiar((b) => void (b.solicitudes = b.solicitudes.map((y) => (y.id === x.id ? { ...y, estado: 'cancelada' } : y)))),
    observarSolicitudes: (cb) => observar((b) => b.solicitudes, cb),
    responderSolicitud: (s, p, x, r) =>
      cambiar((b) => {
        if ('salida' in r) ponerSalida(b, p.clave, r.salida)
        b.solicitudes = b.solicitudes.map((y) => (y.id === x.id ? { ...y, estado: 'salida' in r ? 'aprobada' : 'rechazada', respuesta: respuestaPara(x, r) } : y))
        anotar(b, s, textoRespuesta(p, x, r))
      }),
    subirYape: (clave, { imagen, ...y }) =>
      cambiar((b) => {
        const nuevo = id()
        b.depositos.push({ ...y, id: nuevo, clave, medio: 'yape', estado: 'revision', motivo: '', creado: ahora() })
        b.imagenes[nuevo] = imagen
      }),
    subirPor: (s, p, { imagen, ...y }) =>
      cambiar((b) => {
        const nuevo = id()
        b.depositos.push({ ...y, id: nuevo, clave: p.clave, medio: 'yape', estado: 'revision', motivo: '', soporte: true, creado: ahora() })
        b.imagenes[nuevo] = imagen
        anotar(b, s, textoSoporte(p, y))
      }),
    observarFotoDe: (clave, cb) => observar((b) => b.fotos[clave] ?? '', cb),
    observarFotos: (cb) => observar((b) => b.fotos, cb),
    completarDatos: (clave, x) => cambiar((b) => void Object.assign(b.personas.find((p) => p.clave === clave)!, x)),
    guardarFoto: (clave, foto) => cambiar((b) => void (b.fotos[clave] = foto)),
    verImagen: async (d) => base.imagenes[d.id] ?? null,

    observarSesion: (cb) => observar((b) => b.accesos.find((a) => a.uid === sessionStorage.getItem(SESION) && a.activo) ?? null, cb),
    async entrar(usuario, contrasena) {
      const a = base.accesos.find((x) => x.usuario === usuario.toLowerCase() && x.contrasena === contrasena)
      if (!a) throw new Error('Usuario o contraseña incorrectos.')
      if (!a.activo) throw new Error('Esta cuenta ya no tiene acceso.')
      sessionStorage.setItem(SESION, a.uid)
      await cambiar(() => {})
    },
    recuperar: async () => {},
    cambiarContrasena: (nueva) =>
      cambiar((b) => {
        Object.assign(b.accesos.find((a) => a.uid === sessionStorage.getItem(SESION))!, { contrasena: nueva, temporal: false })
      }),
    darUsuario: (s, x) =>
      cambiar((b) => {
        const previo = b.accesos.find((a) => a.usuario === x.usuario)
        if (x.nuevo && previo) throw new Error('Ese usuario ya existe. Prueba con otro.')
        if (previo?.uid === s.uid) throw new Error('Tu propia contraseña la cambia el super administrador, en Control > Accesos.')
        if (previo?.rol === 'super') throw new Error('Esta cuenta es de super administrador: su contraseña no se cambia desde aquí.')
        if (previo?.rol === 'encargado' && s.rol !== 'super') throw new Error('Solo el super administrador cambia el acceso de un coordinador.')
        b.accesos = b.accesos.filter((a) => a !== previo)
        b.accesos.push({ uid: id(), nombre: x.nombre, usuario: x.usuario, contrasena: x.contrasena, rol: rolDe(x, previo), clave: x.persona?.clave ?? previo?.clave, activo: true, temporal: true })
        if (x.persona) b.personas.find((p) => p.clave === x.persona!.clave)!.usuario = x.usuario
        anotar(b, s, textoUsuario(x))
      }),
    async salir() {
      sessionStorage.removeItem(SESION)
      await cambiar(() => {})
    },

    observarPersonas: (cb) => observar((b) => b.personas, cb),
    observarDepositos: (cb) => observar((b) => b.depositos, cb),
    guardarPersona: (s, p, nueva) =>
      cambiar((b) => {
        b.personas = nueva ? [...b.personas, p] : b.personas.map((x) => (x.clave === p.clave ? p : x))
        anotar(b, s, textoPersona(p, nueva))
      }),
    guardarTurnos: (s, turnos, texto) =>
      cambiar((b) => {
        b.personas = b.personas.map((p) => ({ ...p, turno: turnos.find((t) => t.clave === p.clave)?.turno ?? p.turno }))
        anotar(b, s, texto)
      }),
    registrarEfectivo: (s, p, e) =>
      cambiar((b) => {
        b.depositos.push({
          id: id(), clave: p.clave, ...e, operacion: '', huella: '', motivo: '', medio: 'efectivo',
          estado: 'aprobado', creado: ahora(),
        })
        anotar(b, s, textoEfectivo(p, e))
      }),
    revisar: (s, p, d, r) =>
      cambiar((b) => {
        b.depositos = b.depositos.map((x) => (x.id === d.id ? { ...x, ...r } : x))
        anotar(b, s, textoRevision(p, d, r))
      }),
    observarSalidas: (cb) => observar((b) => b.salidas, cb),
    registrarSalida: (s, p, x) =>
      cambiar((b) => {
        ponerSalida(b, p.clave, x)
        if (x.tipo === 'canasta') b.personas.find((q) => q.clave === p.clave)!.soloCanasta = false
        anotar(b, s, textoSalida(p, x))
      }),
    retirar: (s, p, x) =>
      cambiar((b) => {
        const comun = { clave: p.clave, fecha: x.fecha, interes: 0, vence: x.fecha, estado: 'vigente' as const, motivo: '', creado: ahora() }
        b.salidas.push({ ...comun, id: id(), tipo: 'retiro', monto: x.monto, prestamo: x.prestamo, cumples: x.cumples })
        if (x.canasta > 0) b.salidas.push({ ...comun, id: id(), tipo: 'canasta', monto: x.canasta })
        Object.assign(b.personas.find((q) => q.clave === p.clave)!, { activo: false, soloCanasta: x.sigueCanasta })
        anotar(b, s, textoRetiro(p, x))
      }),
    anularSalida: (s, p, x, motivo) =>
      cambiar((b) => {
        b.salidas = b.salidas.map((y) => (y.id === x.id ? { ...y, estado: 'anulada', motivo } : y))
        b.depositos = b.depositos.map((d) => (x.cubre?.includes(d.id) ? { ...d, estado: 'anulado', motivo } : d))
        const q = b.personas.find((y) => y.clave === p.clave)!
        if (x.tipo === 'retiro') Object.assign(q, { activo: true, soloCanasta: false })
        if (x.tipo === 'canasta' && !q.activo) q.soloCanasta = true
        anotar(b, s, textoAnular(p, x, motivo))
      }),
    publicarGrupo: async () => {},

    guardarReglas: (s, r) =>
      cambiar((b) => {
        b.reglas = { ...r, desde: b.reglas.desde }
        anotar(b, s, TEXTO_REGLAS)
      }),
    observarTemporadas: (cb) => observar((b) => b.temporadas, cb),
    abrirAnio: (s, { reglas, personas }, x) =>
      cambiar((b) => {
        const corte = ahora()
        b.temporadas.push({ id: id(), reglas, personas, desde: reglas.desde, hasta: corte })
        b.reglas = { ...x.reglas, desde: corte }
        b.personas = b.personas.map((p) => ({ ...p, activo: x.siguen.includes(p.clave), soloCanasta: false, plazo: '', turno: '', tarde: null }))
        anotar(b, s, textoAnio(reglas.nombre, x.reglas.nombre))
      }),
    observarRegistros: (cb) => observar((b) => b.registros, cb),
    observarAccesos: (cb) => observar((b) => b.accesos, cb),
    cambiarAcceso: (s, a, activo) =>
      cambiar((b) => {
        b.accesos = b.accesos.map((x) => (x.uid === a.uid ? { ...x, activo } : x))
        anotar(b, s, `${activo ? 'Reactivó' : 'Quitó'} el acceso de ${a.nombre}`)
      }),
  }
}
