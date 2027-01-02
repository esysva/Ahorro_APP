import { deleteApp, initializeApp } from 'firebase/app'
import {
  connectAuthEmulator, createUserWithEmailAndPassword, getAuth, inMemoryPersistence, initializeAuth,
  onAuthStateChanged, sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updatePassword,
} from 'firebase/auth'
import {
  addDoc, collection, collectionGroup, connectFirestoreEmulator, deleteDoc, doc, getDoc, getFirestore, limit, onSnapshot, orderBy,
  query, serverTimestamp, setDoc, updateDoc, writeBatch, type DocumentData, type DocumentSnapshot, type WriteBatch,
} from 'firebase/firestore'
import { REGLAS_2027, type Acceso, type Deposito, type Grupo, type Persona, type Reglas, type Salida, type Sesion, type Solicitud, type Temporada } from '../dominio/tipos'
import { EMULADOR, firebaseConfig } from './config'
import { rolDe, type Datos, type NuevaSalida } from './puerto'
import { TEXTO_REGLAS, textoAnio, textoAnular, textoEfectivo, textoPersona, respuestaPara, textoRespuesta, textoRetiro, textoRevision, textoSalida, textoSoporte, textoUsuario } from './textos'

const URL_AUTH = 'http://127.0.0.1:9099'

export function crearFirebase(): Datos {
  const config = EMULADOR ? { apiKey: 'emulador', projectId: 'demo-ahorro' } : firebaseConfig
  const app = initializeApp(config)
  const auth = getAuth(app)
  const db = getFirestore(app)
  if (EMULADOR) {
    connectAuthEmulator(auth, URL_AUTH, { disableWarnings: true })
    connectFirestoreEmulator(db, '127.0.0.1', 8085)
  }

  const milis = (d: DocumentData, campo: string) => d[campo]?.toMillis?.() ?? Date.now()
  const aDeposito = (s: DocumentSnapshot): Deposito => {
    const d = s.data({ serverTimestamps: 'estimate' })!
    return { ...(d as Deposito), id: s.id, clave: s.ref.parent.parent!.id, creado: milis(d, 'creado') }
  }
  const aSalida = (s: DocumentSnapshot): Salida => {
    const d = s.data({ serverTimestamps: 'estimate' })!
    return { ...(d as Salida), id: s.id, clave: s.ref.parent.parent!.id, creado: milis(d, 'creado') }
  }
  const aSolicitud = (s: DocumentSnapshot): Solicitud => {
    const d = s.data({ serverTimestamps: 'estimate' })!
    return { ...(d as Solicitud), id: s.id, clave: s.ref.parent.parent!.id, creado: milis(d, 'creado') }
  }
  const aPersona = (s: DocumentSnapshot) => ({ usuario: '', ...(s.data() as Omit<Persona, 'usuario'>), clave: s.id })

  function anotar(b: WriteBatch, s: Sesion, accion: string): string {
    const r = doc(collection(db, 'auditoria'))
    b.set(r, { uid: s.uid, nombre: s.nombre, accion, cuando: serverTimestamp() })
    return r.id
  }

  /** La salida y, si es un préstamo especial, los pagos de la deuda que cubre, en la misma operación. */
  function ponerSalida(b: WriteBatch, clave: string, { cubre = [], imagen, ...x }: NuevaSalida, auditoria: string) {
    const ids = cubre.map((pago) => {
      const ref = doc(collection(db, 'personas', clave, 'depositos'))
      b.set(ref, { ...pago, fecha: x.fecha, operacion: '', huella: '', motivo: '', medio: 'efectivo', dePrestamo: true, estado: 'aprobado', creado: serverTimestamp(), auditoria })
      return ref.id
    })
    const ref = doc(collection(db, 'personas', clave, 'salidas'))
    if (imagen) b.set(doc(db, 'personas', clave, 'imagenes', ref.id), { datos: imagen })
    b.set(ref, {
      ...x, ...(ids.length > 0 && { cubre: ids }), ...(imagen && { voucher: true }), estado: 'vigente', motivo: '', creado: serverTimestamp(), auditoria,
    })
  }

  /** Si dejó de tener permiso porque le cambiaron la contraseña o le quitaron el acceso, vuelve al ingreso. */
  const sinPermiso = (falla: (e: Error) => void) => (e: Error) =>
    (e as { code?: string }).code === 'permission-denied' && auth.currentUser ? void signOut(auth) : falla(e)

  return {
    demo: false,

    observarNombre: (cb) =>
      onSnapshot(doc(db, 'config/publico'), (s) => cb(s.data()?.nombre ?? REGLAS_2027.nombre), () => cb(REGLAS_2027.nombre)),
    observarReglas: (cb, falla) =>
      onSnapshot(doc(db, 'config/reglas'), (s) => {
        const d = s.data({ serverTimestamps: 'estimate' })
        cb({ ...REGLAS_2027, ...(d as Reglas | undefined), desde: d?.desde?.toMillis?.() ?? 0 })
      }, sinPermiso(falla)),
    observarPersona: (clave, cb, falla) =>
      onSnapshot(doc(db, 'personas', clave), (s) => cb(s.exists() ? aPersona(s) : null), sinPermiso(falla)),
    observarDepositosDe: (clave, cb, falla) =>
      onSnapshot(collection(db, 'personas', clave, 'depositos'), (q) => cb(q.docs.map(aDeposito)), sinPermiso(falla)),
    observarSalidasDe: (clave, cb, falla) =>
      onSnapshot(collection(db, 'personas', clave, 'salidas'), (q) => cb(q.docs.map(aSalida)), sinPermiso(falla)),
    observarGrupo: (clave, cb, falla) =>
      onSnapshot(doc(db, 'personas', clave, 'avisos/grupo'), (s) => cb((s.data() as Grupo) ?? null), falla),

    observarSolicitudesDe: (clave, cb, falla) =>
      onSnapshot(collection(db, 'personas', clave, 'solicitudes'), (q) => cb(q.docs.map(aSolicitud)), sinPermiso(falla)),
    async pedirPrestamo(clave, x) {
      await addDoc(collection(db, 'personas', clave, 'solicitudes'), { ...x, estado: 'pendiente', respuesta: '', creado: serverTimestamp() })
    },
    cancelarSolicitud: (x) => updateDoc(doc(db, 'personas', x.clave, 'solicitudes', x.id), { estado: 'cancelada' }),
    observarSolicitudes: (cb, falla) =>
      onSnapshot(collectionGroup(db, 'solicitudes'), (q) => cb(q.docs.map(aSolicitud)), sinPermiso(falla)),
    async responderSolicitud(s, p, x, r) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoRespuesta(p, x, r))
      if ('salida' in r) ponerSalida(b, p.clave, r.salida, auditoria)
      b.update(doc(db, 'personas', p.clave, 'solicitudes', x.id), { estado: 'salida' in r ? 'aprobada' : 'rechazada', respuesta: respuestaPara(x, r), auditoria })
      await b.commit()
    },

    async subirYape(clave, { imagen, ...y }) {
      const b = writeBatch(db)
      const ref = doc(collection(db, 'personas', clave, 'depositos'))
      b.set(ref, { ...y, medio: 'yape', estado: 'revision', motivo: '', creado: serverTimestamp() })
      b.set(doc(db, 'personas', clave, 'imagenes', ref.id), { datos: imagen })
      await b.commit()
    },
    observarFotoDe: (clave, cb) =>
      onSnapshot(doc(db, 'personas', clave, 'perfil/foto'), (s) => cb(s.data()?.datos ?? ''), () => cb('')),
    observarFotos: (cb) =>
      onSnapshot(collectionGroup(db, 'perfil'), (q) => cb(Object.fromEntries(q.docs.map((x) => [x.ref.parent.parent!.id, x.data().datos]))), () => cb({})),
    completarDatos: (clave, x) => updateDoc(doc(db, 'personas', clave), { celular: x.celular, cumple: x.cumple }),
    guardarFoto: (clave, foto) => {
      const ref = doc(db, 'personas', clave, 'perfil/foto')
      return foto ? setDoc(ref, { datos: foto }) : deleteDoc(ref)
    },
    verImagen: async (d) =>
      (await getDoc(doc(db, 'personas', d.clave, 'imagenes', d.id))).data()?.datos ?? null,

    observarSesion(cb) {
      let soltar = () => {}
      const baja = onAuthStateChanged(auth, (u) => {
        soltar()
        soltar = () => {}
        if (!u) return cb(null)
        // Si le quitan el acceso o le cambian la contraseña, sale en el momento.
        soltar = onSnapshot(doc(db, 'accesos', u.uid), (a) => {
          const d = a.data()
          if (!d?.activo) return void signOut(auth)
          cb({ uid: u.uid, nombre: d.nombre, rol: d.rol, clave: d.clave, temporal: d.temporal === true })
        }, () => void signOut(auth))
      })
      return () => { soltar(); baja() }
    },
    async entrar(usuario, contrasena) {
      let correo = usuario
      if (!usuario.includes('@')) {
        const u = /^[a-z0-9.]{3,20}$/.test(usuario.toLowerCase()) ? await getDoc(doc(db, 'usuarios', usuario.toLowerCase())) : null
        if (!u?.exists()) throw new Error('Usuario o contraseña incorrectos.')
        correo = u.data().correo
      }
      const justa = contrasena.trim()
      const { user } = await signInWithEmailAndPassword(auth, correo, contrasena).catch((e) => {
        // Al copiarla de WhatsApp suele venir con un espacio de más.
        if (justa && justa !== contrasena) return signInWithEmailAndPassword(auth, correo, justa)
        throw e
      })
      const a = await getDoc(doc(db, 'accesos', user.uid)).catch(() => null)
      if (!a?.data()?.activo) throw new Error('Esta cuenta ya no tiene acceso.')
    },
    async cambiarContrasena(nueva) {
      const u = auth.currentUser!
      await updatePassword(u, nueva)
      await updateDoc(doc(db, 'accesos', u.uid), { temporal: false })
    },
    recuperar: (correo) => sendPasswordResetEmail(auth, correo),
    salir: () => signOut(auth),

    observarPersonas: (cb, falla) =>
      onSnapshot(collection(db, 'personas'), (q) => cb(q.docs.map(aPersona)), sinPermiso(falla)),
    observarDepositos: (cb, falla) =>
      onSnapshot(collectionGroup(db, 'depositos'), (q) => cb(q.docs.map(aDeposito)), sinPermiso(falla)),
    async guardarPersona(s, { clave, ...p }, nueva) {
      const b = writeBatch(db)
      b.set(doc(db, 'personas', clave), p)
      anotar(b, s, textoPersona({ clave, ...p }, nueva))
      await b.commit()
    },
    async guardarTurnos(s, turnos, texto) {
      const b = writeBatch(db)
      for (const t of turnos) b.update(doc(db, 'personas', t.clave), { turno: t.turno })
      anotar(b, s, texto)
      await b.commit()
    },
    async registrarEfectivo(s, p, e) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoEfectivo(p, e))
      b.set(doc(collection(db, 'personas', p.clave, 'depositos')), {
        ...e, operacion: '', huella: '', motivo: '', medio: 'efectivo', estado: 'aprobado',
        creado: serverTimestamp(), auditoria,
      })
      await b.commit()
    },
    async revisar(s, p, d, r) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoRevision(p, d, r))
      b.update(doc(db, 'personas', d.clave, 'depositos', d.id), { ...r, auditoria })
      await b.commit()
    },
    observarSalidas: (cb, falla) =>
      onSnapshot(collectionGroup(db, 'salidas'), (q) => cb(q.docs.map(aSalida)), sinPermiso(falla)),
    async registrarSalida(s, p, x) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoSalida(p, x))
      ponerSalida(b, p.clave, x, auditoria)
      if (x.tipo === 'canasta') b.update(doc(db, 'personas', p.clave), { soloCanasta: false })
      await b.commit()
    },
    async retirar(s, p, x) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoRetiro(p, x))
      const comun = { fecha: x.fecha, interes: 0, vence: x.fecha, estado: 'vigente', motivo: '', creado: serverTimestamp(), auditoria }
      const salidas = collection(db, 'personas', p.clave, 'salidas')
      b.set(doc(salidas), { ...comun, tipo: 'retiro', monto: x.monto, prestamo: x.prestamo, cumples: x.cumples })
      if (x.canasta > 0) b.set(doc(salidas), { ...comun, tipo: 'canasta', monto: x.canasta })
      b.update(doc(db, 'personas', p.clave), { activo: false, soloCanasta: x.sigueCanasta })
      await b.commit()
    },
    async anularSalida(s, p, x, motivo) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoAnular(p, x, motivo))
      b.update(doc(db, 'personas', p.clave, 'salidas', x.id), { estado: 'anulada', motivo, auditoria })
      for (const d of x.cubre ?? []) b.update(doc(db, 'personas', p.clave, 'depositos', d), { estado: 'anulado', motivo, auditoria })
      if (x.tipo === 'retiro') b.update(doc(db, 'personas', p.clave), { activo: true, soloCanasta: false })
      if (x.tipo === 'canasta' && !p.activo) b.update(doc(db, 'personas', p.clave), { soloCanasta: true })
      await b.commit()
    },
    async publicarGrupo(claves, g) {
      const b = writeBatch(db)
      for (const c of claves) b.set(doc(db, 'personas', c, 'avisos/grupo'), g)
      await b.commit()
    },

    async guardarReglas(s, r) {
      const b = writeBatch(db)
      b.set(doc(db, 'config/reglas'), r, { merge: true })
      b.set(doc(db, 'config/publico'), { nombre: r.nombre })
      anotar(b, s, TEXTO_REGLAS)
      await b.commit()
    },
    observarTemporadas: (cb, falla) =>
      onSnapshot(collection(db, 'temporadas'), (q) => cb(q.docs.map((x) => {
        const d = x.data({ serverTimestamps: 'estimate' })
        return { ...(d as Temporada), id: x.id, hasta: milis(d, 'hasta') }
      })), falla),
    async abrirAnio(s, { reglas, personas }, x) {
      const b = writeBatch(db)
      b.set(doc(collection(db, 'temporadas')), { reglas, personas, desde: reglas.desde, hasta: serverTimestamp() })
      b.set(doc(db, 'config/reglas'), { ...x.reglas, desde: serverTimestamp() })
      b.set(doc(db, 'config/publico'), { nombre: x.reglas.nombre })
      for (const p of personas) b.update(doc(db, 'personas', p.clave), { activo: x.siguen.includes(p.clave), soloCanasta: false, plazo: '', turno: '', tarde: null })
      anotar(b, s, textoAnio(reglas.nombre, x.reglas.nombre))
      await b.commit()
    },
    observarRegistros: (cb, falla) =>
      onSnapshot(
        query(collection(db, 'auditoria'), orderBy('cuando', 'desc'), limit(200)),
        (q) =>
          cb(q.docs.map((x) => {
            const d = x.data({ serverTimestamps: 'estimate' })
            return { id: x.id, nombre: d.nombre, accion: d.accion, cuando: milis(d, 'cuando') }
          })),
        falla,
      ),
    observarAccesos: (cb, falla) =>
      onSnapshot(collection(db, 'accesos'), (q) => cb(q.docs.map((x) => ({ ...(x.data() as Acceso), uid: x.id }))), falla),
    async darUsuario(s, x) {
      const ref = doc(db, 'usuarios', x.usuario)
      const previo = await getDoc(ref)
      if (x.nuevo && previo.exists()) throw new Error('Ese usuario ya existe. Prueba con otro.')
      if (previo.data()?.uid === s.uid) throw new Error('Tu propia contraseña la cambia el super administrador, en Control > Accesos.')
      // Solo el super administrador puede leer este acceso; así el coordinador no pierde su rol ni su cuenta al cambiarle la contraseña.
      const antes = previo.exists() && s.rol === 'super' ? (await getDoc(doc(db, 'accesos', previo.data().uid))).data() : undefined
      if (antes?.rol === 'super') throw new Error('Esta cuenta es de super administrador: su contraseña no se cambia desde aquí.')
      const clave = x.persona?.clave ?? antes?.clave
      // App secundaria: crear la cuenta no debe cerrar la sesión de quien la crea.
      const otra = initializeApp(config, 'usuarios')
      try {
        const otraAuth = initializeAuth(otra, { persistence: inMemoryPersistence })
        if (EMULADOR) connectAuthEmulator(otraAuth, URL_AUTH, { disableWarnings: true })
        // Firebase pide un correo; este es interno y no recibe mensajes. Cada contraseña nueva es otra cuenta, y la anterior pierde su acceso.
        const correo = `${x.usuario}-${crypto.randomUUID().slice(0, 8)}@${config.projectId}.firebaseapp.com`
        const { user } = await createUserWithEmailAndPassword(otraAuth, correo, x.contrasena)
        const b = writeBatch(db)
        b.set(ref, { correo, uid: user.uid })
        if (previo.exists()) b.delete(doc(db, 'accesos', previo.data().uid))
        b.set(doc(db, 'accesos', user.uid), {
          nombre: x.nombre, usuario: x.usuario, activo: true, temporal: true,
          rol: rolDe(x, antes), ...(clave ? { clave } : {}),
        })
        if (x.persona) b.update(doc(db, 'personas', x.persona.clave), { usuario: x.usuario })
        anotar(b, s, textoUsuario(x))
        await b.commit()
      } finally {
        await deleteApp(otra)
      }
    },
    async subirPor(s, p, { imagen, ...y }) {
      const b = writeBatch(db)
      const auditoria = anotar(b, s, textoSoporte(p, y))
      const ref = doc(collection(db, 'personas', p.clave, 'depositos'))
      b.set(ref, { ...y, medio: 'yape', estado: 'revision', motivo: '', soporte: true, creado: serverTimestamp(), auditoria })
      b.set(doc(db, 'personas', p.clave, 'imagenes', ref.id), { datos: imagen })
      await b.commit()
    },
    async cambiarAcceso(s, a, activo) {
      const b = writeBatch(db)
      b.update(doc(db, 'accesos', a.uid), { activo })
      anotar(b, s, `${activo ? 'Reactivó' : 'Quitó'} el acceso de ${a.nombre}`)
      await b.commit()
    },
  }
}
