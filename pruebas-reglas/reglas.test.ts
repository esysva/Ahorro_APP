import { readFileSync } from 'node:fs'
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import {
  collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch,
  type Firestore,
} from 'firebase/firestore'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'

let env: RulesTestEnvironment
const JPG = 'data:image/jpeg;base64,AAAA'
const yape = {
  fecha: '2027-01-05', monto: 3500, para: 'ahorro', referencia: '', operacion: '1', huella: 'h', motivo: '', medio: 'yape', estado: 'revision',
}

const db = (uid?: string) =>
  (uid ? env.authenticatedContext(uid) : env.unauthenticatedContext()).firestore() as unknown as Firestore

function subir(f: Firestore, id: string, cambios: object = {}, imagen: string | null = JPG, clave = 'ana') {
  const b = writeBatch(f)
  b.set(doc(f, `personas/${clave}/depositos/${id}`), { ...yape, creado: serverTimestamp(), ...cambios })
  if (imagen !== null) b.set(doc(f, `personas/${clave}/imagenes/${id}`), { datos: imagen })
  return b.commit()
}
function cambiar(f: Firestore, uid: string, cambios: object, reg = 'r1', id = 'd1') {
  const b = writeBatch(f)
  b.update(doc(f, `personas/ana/depositos/${id}`), { ...cambios, auditoria: reg })
  b.set(doc(f, `auditoria/${reg}`), { uid, nombre: uid, accion: 'x', cuando: serverTimestamp() })
  return b.commit()
}

function salida(f: Firestore, uid: string, cambios: object = {}, reg = 's1') {
  const b = writeBatch(f)
  b.set(doc(f, 'personas/ana/salidas/x1'), {
    tipo: 'prestamo', fecha: '2027-02-10', vence: '2027-03-10', monto: 30000, interes: 4500, estado: 'vigente',
    motivo: '', creado: serverTimestamp(), auditoria: reg, ...cambios,
  })
  b.set(doc(f, `auditoria/${reg}`), { uid, nombre: uid, accion: 'x', cuando: serverTimestamp() })
  return b.commit()
}

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-ahorro',
    firestore: { rules: readFileSync('firestore.rules', 'utf8'), host: '127.0.0.1', port: 8085 },
  })
})
afterAll(() => env.cleanup())
beforeEach(async () => {
  await env.clearFirestore()
  await env.withSecurityRulesDisabled(async (c) => {
    const f = c.firestore() as unknown as Firestore
    await setDoc(doc(f, 'accesos/jefe'), { rol: 'super', activo: true })
    await setDoc(doc(f, 'accesos/enc'), { rol: 'encargado', activo: true })
    await setDoc(doc(f, 'accesos/ex'), { rol: 'encargado', activo: false })
    for (const c of ['ana', 'baja', 'cesta', 'nadie']) await setDoc(doc(f, `accesos/u-${c}`), { rol: 'participante', activo: true, clave: c, temporal: true })
    await setDoc(doc(f, 'accesos/u-ex'), { rol: 'participante', activo: false, clave: 'ana' })
    await setDoc(doc(f, 'usuarios/ana'), { correo: 'a@x', uid: 'u-ana' })
    await setDoc(doc(f, 'usuarios/hermano'), { correo: 'h@x', uid: 'enc' })
    await setDoc(doc(f, 'personas/ana/solicitudes/p1'), { monto: 20000, nota: '', estado: 'pendiente', respuesta: '' })
    await setDoc(doc(f, 'personas/ana'), { nombre: 'Ana', activo: true })
    await setDoc(doc(f, 'personas/baja'), { nombre: 'Baja', activo: false })
    await setDoc(doc(f, 'personas/cesta'), { nombre: 'Cesta', activo: false, soloCanasta: true })
    await setDoc(doc(f, 'personas/ana/depositos/d1'), yape)
    await setDoc(doc(f, 'personas/ana/imagenes/d1'), { datos: JPG })
    await setDoc(doc(f, 'auditoria/viejo'), { uid: 'enc' })
  })
})

describe('participante con su usuario', () => {
  it('ve su cuenta pero no la lista ni los depósitos de todos', async () => {
    await assertSucceeds(getDoc(doc(db('u-ana'), 'personas/ana')))
    await assertSucceeds(getDocs(collection(db('u-ana'), 'personas/ana/depositos')))
    await assertFails(getDocs(collection(db('u-ana'), 'personas')))
    await assertFails(getDocs(collectionGroup(db('u-ana'), 'depositos')))
  })
  it('sube un Yape con imagen', () => assertSucceeds(subir(db('u-ana'), 'n1')))
  it('sin imagen no hay depósito', () => assertFails(subir(db('u-ana'), 'n1', {}, null)))
  it('no puede aprobarse a sí mismo', () => assertFails(subir(db('u-ana'), 'n1', { estado: 'aprobado' })))
  it('dice por qué app pagó, pero solo una conocida', async () => {
    await assertSucceeds(subir(db('u-ana'), 'n8', { app: 'plin' }))
    await assertSucceeds(subir(db('u-ana'), 'n10', { app: 'falabella' }))
    await assertFails(subir(db('u-ana'), 'n9', { app: 'cualquiera' }))
  })
  it('no puede registrar efectivo', () => assertFails(subir(db('u-ana'), 'n1', { medio: 'efectivo', estado: 'aprobado' })))
  it('no puede usar montos ni imágenes inválidas', async () => {
    await assertFails(subir(db('u-ana'), 'n1', { monto: -5 }))
    await assertFails(subir(db('u-ana'), 'n2', { monto: 35.5 }))
    await assertFails(subir(db('u-ana'), 'n3', {}, 'data:text/html;base64,AAAAAAA'))
    await assertFails(subir(db('u-ana'), 'n4', {}, JPG + 'A'.repeat(400000)))
  })
  it('no puede cambiar ni borrar lo enviado', async () => {
    await assertFails(updateDoc(doc(db('u-ana'), 'personas/ana/depositos/d1'), { monto: 9900 }))
    await assertFails(deleteDoc(doc(db('u-ana'), 'personas/ana/depositos/d1')))
    await assertFails(setDoc(doc(db('u-ana'), 'personas/ana/imagenes/d1'), { datos: JPG }))
  })
  it('no sube a cuentas inexistentes o de baja', async () => {
    await assertFails(subir(db('u-nadie'), 'n1', {}, JPG, 'nadie'))
    await assertFails(subir(db('u-baja'), 'n1', {}, JPG, 'baja'))
  })
  it('quien dejó el ahorro solo puede pagar su canasta', async () => {
    await assertSucceeds(subir(db('u-cesta'), 'n1', { para: 'canasta' }, JPG, 'cesta'))
    await assertFails(subir(db('u-cesta'), 'n2', {}, JPG, 'cesta'))
    await assertFails(subir(db('u-baja'), 'n3', { para: 'canasta' }, JPG, 'baja'))
  })
  it('no toca reglas, total ni personas', async () => {
    await assertFails(setDoc(doc(db('u-ana'), 'config/reglas'), { cuotaDia: 1 }))
    await assertFails(setDoc(doc(db('u-ana'), 'personas/ana/avisos/grupo'), { total: 1 }))
    await assertFails(updateDoc(doc(db('u-ana'), 'personas/ana'), { nombre: 'X' }))
  })
})

describe('encargado', () => {
  it('aprueba y rechaza dejando registro', async () => {
    await assertSucceeds(cambiar(db('enc'), 'enc', { estado: 'aprobado', monto: 4900 }))
    await assertFails(cambiar(db('enc'), 'enc', { estado: 'anulado', motivo: '' }, 'r2'))
    await assertSucceeds(cambiar(db('enc'), 'enc', { estado: 'anulado', motivo: 'duplicado' }, 'r3'))
  })
  it('no aprueba sin registro ni reutiliza uno viejo', async () => {
    await assertFails(updateDoc(doc(db('enc'), 'personas/ana/depositos/d1'), { estado: 'aprobado' }))
    await assertFails(updateDoc(doc(db('enc'), 'personas/ana/depositos/d1'), { estado: 'aprobado', auditoria: 'viejo' }))
  })
  it('no cambia el monto de algo aprobado', async () => {
    await assertSucceeds(cambiar(db('enc'), 'enc', { estado: 'aprobado' }))
    await assertFails(cambiar(db('enc'), 'enc', { estado: 'anulado', motivo: 'x', monto: 1 }, 'r2'))
    await assertFails(cambiar(db('enc'), 'enc', { monto: 1 }, 'r3'))
  })
  it('ve a todos, pero no la auditoría, los accesos ni edita reglas', async () => {
    await assertSucceeds(getDocs(collection(db('enc'), 'personas')))
    await assertSucceeds(getDocs(collectionGroup(db('enc'), 'depositos')))
    await assertFails(getDocs(collection(db('enc'), 'auditoria')))
    await assertFails(getDocs(collection(db('enc'), 'accesos')))
    await assertFails(setDoc(doc(db('enc'), 'config/reglas'), { cuotaDia: 1 }))
    await assertFails(updateDoc(doc(db('enc'), 'accesos/enc'), { rol: 'super' }))
  })
  it('desactivado o sin rol no entra', async () => {
    await assertFails(getDocs(collection(db('ex'), 'personas')))
    await assertFails(getDocs(collection(db('extraño'), 'personas')))
    await assertFails(setDoc(doc(db('extraño'), 'accesos/extraño'), { rol: 'encargado', activo: true }))
  })
})

describe('préstamos y otras salidas', () => {
  it('el encargado presta con registro; el participante solo lo ve', async () => {
    await assertFails(salida(db('u-ana'), 'u-ana'))
    await assertSucceeds(salida(db('enc'), 'enc'))
    await assertSucceeds(getDocs(collection(db('u-ana'), 'personas/ana/salidas')))
    await assertFails(getDocs(collectionGroup(db('u-ana'), 'salidas')))
    await assertSucceeds(getDocs(collectionGroup(db('enc'), 'salidas')))
    await assertFails(updateDoc(doc(db('u-ana'), 'personas/ana/salidas/x1'), { estado: 'anulada', motivo: 'x' }))
  })
  it('un préstamo especial se guarda y se anula junto con los pagos de la deuda', async () => {
    const f = db('enc')
    const ids = ['e1', 'e2', 'e3', 'e4', 'e5', 'e6']
    const b = writeBatch(f)
    b.set(doc(f, 'auditoria/s1'), { uid: 'enc', nombre: 'enc', accion: 'x', cuando: serverTimestamp() })
    for (const id of ids) b.set(doc(f, `personas/ana/depositos/${id}`), { fecha: '2027-02-10', monto: 3000, para: 'cumple', referencia: '02', operacion: '', huella: '', motivo: '', medio: 'efectivo', dePrestamo: true, estado: 'aprobado', creado: serverTimestamp(), auditoria: 's1' })
    b.set(doc(f, 'personas/ana/salidas/x1'), { tipo: 'prestamo', fecha: '2027-02-10', vence: '2027-03-10', monto: 30000, interes: 4500, cubre: ids, estado: 'vigente', motivo: '', creado: serverTimestamp(), auditoria: 's1' })
    b.update(doc(f, 'personas/ana/solicitudes/p1'), { estado: 'aprobada', respuesta: 'x', auditoria: 's1' })
    await assertSucceeds(b.commit())
    const a = writeBatch(f)
    a.set(doc(f, 'auditoria/s2'), { uid: 'enc', nombre: 'enc', accion: 'x', cuando: serverTimestamp() })
    a.update(doc(f, 'personas/ana/salidas/x1'), { estado: 'anulada', motivo: 'error', auditoria: 's2' })
    for (const id of ids) a.update(doc(f, `personas/ana/depositos/${id}`), { estado: 'anulado', motivo: 'error', auditoria: 's2' })
    await assertSucceeds(a.commit())
  })
  it('el voucher del desembolso entra solo junto con su préstamo, y solo por el personal', async () => {
    const con = (uid: string, id: string, imagen = JPG) => {
      const f = db(uid)
      const b = writeBatch(f)
      b.set(doc(f, 'auditoria/v1'), { uid, nombre: uid, accion: 'x', cuando: serverTimestamp() })
      b.set(doc(f, 'personas/ana/salidas/v1'), { tipo: 'prestamo', fecha: '2027-02-10', vence: '2027-03-10', monto: 30000, interes: 6000, extra: true, voucher: true, estado: 'vigente', motivo: '', creado: serverTimestamp(), auditoria: 'v1' })
      b.set(doc(f, `personas/ana/imagenes/${id}`), { datos: imagen })
      return b.commit()
    }
    await assertFails(con('u-ana', 'v1'))
    await assertFails(con('enc', 'otra'))
    await assertFails(con('enc', 'v1', 'texto'))
    await assertSucceeds(con('enc', 'v1'))
    await assertSucceeds(getDoc(doc(db('u-ana'), 'personas/ana/imagenes/v1')))
    await assertFails(getDoc(doc(db('u-cesta'), 'personas/ana/imagenes/v1')))
    await assertFails(setDoc(doc(db('enc'), 'personas/ana/imagenes/v1'), { datos: JPG }))
  })
  it('un préstamo no se edita ni se borra, solo se anula con motivo', async () => {
    await assertSucceeds(salida(db('enc'), 'enc'))
    const cambiarSalida = (cambios: object, reg: string) => {
      const f = db('enc')
      const b = writeBatch(f)
      b.update(doc(f, 'personas/ana/salidas/x1'), { ...cambios, auditoria: reg })
      b.set(doc(f, `auditoria/${reg}`), { uid: 'enc', nombre: 'enc', accion: 'x', cuando: serverTimestamp() })
      return b.commit()
    }
    await assertFails(cambiarSalida({ monto: 1 }, 'a1'))
    await assertFails(cambiarSalida({ estado: 'anulada', motivo: '' }, 'a2'))
    await assertFails(deleteDoc(doc(db('jefe'), 'personas/ana/salidas/x1')))
    await assertSucceeds(cambiarSalida({ estado: 'anulada', motivo: 'error' }, 'a3'))
  })
  it('rechaza montos y destinos inválidos', async () => {
    await assertFails(salida(db('enc'), 'enc', { monto: -1 }))
    await assertFails(salida(db('enc'), 'enc', { tipo: 'regalo' }))
    await assertFails(salida(db('enc'), 'enc', { monto: 0 }))
    await assertFails(salida(db('enc'), 'enc', { tipo: 'retiro', prestamo: -1 }))
    await assertFails(salida(db('enc'), 'enc', { tipo: 'retiro', cumples: 3000 }))
    await assertFails(subir(db('u-ana'), 'n1', { para: 'otro' }))
    await assertSucceeds(subir(db('u-ana'), 'n2', { para: 'cumple', referencia: '05' }))
    await assertSucceeds(subir(db('u-ana'), 'n3', { para: 'cumple', referencia: '02,03,04,05,06,07,08,09,10,11,12,13' }))
    await assertFails(subir(db('u-ana'), 'n4', { para: 'cumple', referencia: '01,'.repeat(40) }))
  })
})

describe('retiros', () => {
  it('puede devolver cero si debía más de lo aportado', () => assertSucceeds(salida(db('enc'), 'enc', { tipo: 'retiro', monto: 0, interes: 0, prestamo: 90000 })))
  it('retiro, canasta y baja van juntos con un solo registro', async () => {
    const f = db('enc')
    const b = writeBatch(f)
    const comun = { fecha: '2027-03-01', vence: '2027-03-01', interes: 0, estado: 'vigente', motivo: '', creado: serverTimestamp(), auditoria: 'q1' }
    b.set(doc(f, 'personas/ana/salidas/y1'), { ...comun, tipo: 'retiro', monto: 9000, prestamo: 0, cumples: { '02': 3000 } })
    b.set(doc(f, 'personas/ana/salidas/y2'), { ...comun, tipo: 'canasta', monto: 1500 })
    b.update(doc(f, 'personas/ana'), { activo: false, soloCanasta: false })
    b.set(doc(f, 'auditoria/q1'), { uid: 'enc', nombre: 'enc', accion: 'x', cuando: serverTimestamp() })
    await assertSucceeds(b.commit())
  })
})

describe('super administrador', () => {
  it('ve la auditoría, edita reglas y maneja accesos', async () => {
    await assertSucceeds(getDocs(collection(db('jefe'), 'auditoria')))
    await assertSucceeds(setDoc(doc(db('jefe'), 'config/reglas'), { cuotaDia: 500 }))
    await assertSucceeds(setDoc(doc(db('jefe'), 'accesos/nuevo'), { rol: 'encargado', activo: true }))
    await assertSucceeds(updateDoc(doc(db('jefe'), 'accesos/enc'), { activo: false }))
  })
  it('solo él cambia el nombre del ahorro, y se lee sin entrar', async () => {
    await assertSucceeds(setDoc(doc(db('jefe'), 'config/publico'), { nombre: 'Ahorro 2028' }))
    await assertFails(setDoc(doc(db('enc'), 'config/publico'), { nombre: 'Otro' }))
    await assertFails(setDoc(doc(db('jefe'), 'config/publico'), { nombre: 'Ahorro 2028', cuotaDia: 500 }))
    const f = env.unauthenticatedContext().firestore() as unknown as Firestore
    await assertSucceeds(getDoc(doc(f, 'config/publico')))
    await assertFails(getDoc(doc(f, 'config/reglas')))
  })
  it('solo él cierra un año, y lo archivado no se toca', async () => {
    const t = { reglas: {}, personas: [], desde: 0, hasta: serverTimestamp() }
    await assertFails(setDoc(doc(db('enc'), 'temporadas/t1'), t))
    await assertFails(setDoc(doc(db('jefe'), 'temporadas/t1'), { ...t, hasta: new Date(0) }))
    await assertSucceeds(setDoc(doc(db('jefe'), 'temporadas/t1'), t))
    await assertSucceeds(getDoc(doc(db('enc'), 'temporadas/t1')))
    await assertFails(getDoc(doc(db('u-ana'), 'temporadas/t1')))
    await assertFails(updateDoc(doc(db('jefe'), 'temporadas/t1'), { desde: 5 }))
    await assertFails(deleteDoc(doc(db('jefe'), 'temporadas/t1')))
  })
  it('cada uno completa su celular y su cumpleaños, y nada más', async () => {
    const mia = (uid: string) => doc(db(uid), 'personas/ana')
    await assertFails(updateDoc(mia('u-ana'), { celular: '123', cumple: '' }))
    await assertFails(updateDoc(mia('u-ana'), { celular: '', cumple: '13-40' }))
    await assertFails(updateDoc(mia('u-ana'), { celular: '900000000', cumple: '', codigos: ['01', '02'] }))
    await assertFails(updateDoc(mia('u-cesta'), { celular: '900000000', cumple: '' }))
    await assertSucceeds(updateDoc(mia('u-ana'), { celular: '900000000', cumple: '' }))
    await assertSucceeds(updateDoc(mia('u-ana'), { celular: '900000000', cumple: '05-20' }))
    await assertFails(updateDoc(mia('u-ana'), { celular: '900000000', cumple: '01-02' }))
    await assertSucceeds(updateDoc(mia('u-ana'), { celular: '911111111', cumple: '05-20' }))
  })
  it('la foto la cambia su dueño o el personal, y otra persona no la ve', async () => {
    const foto = { datos: 'data:image/jpeg;base64,AAAA' }
    await assertSucceeds(setDoc(doc(db('u-ana'), 'personas/ana/perfil/foto'), foto))
    await assertSucceeds(setDoc(doc(db('enc'), 'personas/ana/perfil/foto'), foto))
    await assertSucceeds(getDocs(collectionGroup(db('enc'), 'perfil')))
    await assertFails(getDoc(doc(db('u-baja'), 'personas/ana/perfil/foto')))
    await assertFails(setDoc(doc(db('u-baja'), 'personas/ana/perfil/foto'), foto))
    await assertFails(getDocs(collectionGroup(db('u-ana'), 'perfil')))
    await assertFails(setDoc(doc(db('u-ana'), 'personas/ana/perfil/foto'), { datos: 'https://x' }))
  })
  it('nadie borra ni altera la auditoría', async () => {
    await assertFails(deleteDoc(doc(db('jefe'), 'auditoria/viejo')))
    await assertFails(updateDoc(doc(db('jefe'), 'auditoria/viejo'), { uid: 'x' }))
  })
})

describe('usuarios', () => {
  // Lo mismo que hace darUsuario: cuenta nueva, y la anterior se queda sin acceso
  function dar(quien: string, usuario: string, rol: string, anterior?: string, uid = 'nueva', clave = rol === 'participante' ? 'ana' : '') {
    const f = db(quien)
    const b = writeBatch(f)
    b.set(doc(f, `usuarios/${usuario}`), { correo: 'n@x', uid })
    if (anterior) b.delete(doc(f, `accesos/${anterior}`))
    b.set(doc(f, `accesos/${uid}`), { nombre: 'x', usuario, activo: true, temporal: true, rol, ...(clave ? { clave } : {}) })
    if (clave) b.update(doc(f, `personas/${clave}`), { usuario })
    b.set(doc(f, 'auditoria/u1'), { uid: quien, nombre: quien, accion: 'x', cuando: serverTimestamp() })
    return b.commit()
  }
  it('sin entrar no se ve ninguna cuenta', async () => {
    await assertFails(getDoc(doc(db(), 'personas/ana')))
    await assertFails(getDocs(collection(db(), 'personas/ana/depositos')))
    await assertFails(getDoc(doc(db(), 'personas/ana/imagenes/d1')))
    await assertFails(subir(db(), 'n1'))
    await assertSucceeds(getDoc(doc(db(), 'usuarios/ana')))
    await assertFails(getDocs(collection(db(), 'usuarios')))
  })
  it('cada uno ve solo la suya, y nada si le quitaron el acceso', async () => {
    await assertFails(getDoc(doc(db('u-cesta'), 'personas/ana')))
    await assertFails(getDocs(collection(db('u-cesta'), 'personas/ana/salidas')))
    await assertFails(getDoc(doc(db('u-cesta'), 'personas/ana/imagenes/d1')))
    await assertFails(subir(db('u-cesta'), 'n1'))
    await assertFails(getDoc(doc(db('u-ex'), 'personas/ana')))
  })
  it('un participante no entra al panel ni se cambia el rol o la cuenta', async () => {
    await assertFails(getDocs(collection(db('u-ana'), 'personas')))
    await assertFails(getDocs(collectionGroup(db('u-ana'), 'solicitudes')))
    await assertFails(updateDoc(doc(db('u-ana'), 'accesos/u-ana'), { rol: 'super' }))
    await assertFails(updateDoc(doc(db('u-ana'), 'accesos/u-ana'), { clave: 'cesta' }))
    await assertFails(dar('u-ana', 'otro', 'participante'))
    await assertSucceeds(updateDoc(doc(db('u-ana'), 'accesos/u-ana'), { temporal: false }))
  })
  it('el coordinador crea participantes y les da contraseña nueva', async () => {
    await assertSucceeds(dar('enc', 'nuevo', 'participante'))
  })
  it('al darle contraseña nueva, la cuenta anterior deja de ver', async () => {
    await assertSucceeds(dar('enc', 'ana', 'participante', 'u-ana'))
    await assertFails(getDoc(doc(db('u-ana'), 'personas/ana')))
    await assertSucceeds(getDoc(doc(db('nueva'), 'personas/ana')))
  })
  it('el coordinador no crea ni toca cuentas de coordinador; el super sí', async () => {
    await assertFails(dar('enc', 'otro', 'encargado'))
    await assertFails(dar('enc', 'hermano', 'participante'))
    await assertFails(deleteDoc(doc(db('enc'), 'accesos/jefe')))
    await assertFails(deleteDoc(doc(db('enc'), 'accesos/ex')))
    await assertSucceeds(dar('jefe', 'hermano', 'encargado', 'enc'))
  })
  it('quien coordina y ahorra sube comprobantes solo en su cuenta, y maneja el panel', async () => {
    await assertSucceeds(dar('jefe', 'ana', 'encargado', 'u-ana', 'doble', 'ana'))
    await assertSucceeds(subir(db('doble'), 'n1'))
    await assertFails(subir(db('doble'), 'n2', { estado: 'aprobado' }))
    await assertFails(subir(db('doble'), 'n3', {}, JPG, 'cesta'))
    await assertSucceeds(getDocs(collection(db('doble'), 'personas')))
    await assertSucceeds(cambiar(db('doble'), 'doble', { estado: 'aprobado' }, 'r9', 'n1'))
    await assertFails(getDocs(collection(db('doble'), 'accesos')))
    await assertFails(getDoc(doc(db('u-ana'), 'personas/ana')))
  })
  it('el super que también ahorra hace las dos cosas, y el coordinador no puede tocar su cuenta', async () => {
    await env.withSecurityRulesDisabled(async (c) => {
      const f = c.firestore() as unknown as Firestore
      await setDoc(doc(f, 'accesos/u-ana'), { nombre: 'x', usuario: 'ana', rol: 'super', activo: true, clave: 'ana' })
      await setDoc(doc(f, 'usuarios/ana'), { correo: 'v@x', uid: 'u-ana' })
    })
    await assertSucceeds(subir(db('u-ana'), 'n1'))
    await assertFails(subir(db('u-ana'), 'n3', {}, JPG, 'cesta'))
    await assertSucceeds(getDocs(collection(db('u-ana'), 'accesos')))
    await assertSucceeds(getDocs(collection(db('u-ana'), 'personas')))
    await assertFails(dar('enc', 'ana', 'participante', 'u-ana'))
    await assertFails(dar('enc', 'ana', 'participante'))
    await assertFails(updateDoc(doc(db('enc'), 'accesos/u-ana'), { activo: false }))
  })
  it('solo el super sube el comprobante de otra persona, en revisión y con registro', async () => {
    const por = (uid: string, id: string, cambios: object = {}, clave = 'ana', registro = true) => {
      const f = db(uid)
      const b = writeBatch(f)
      b.set(doc(f, `personas/${clave}/depositos/${id}`), { ...yape, app: 'yape', soporte: true, creado: serverTimestamp(), auditoria: `a-${id}`, ...cambios })
      b.set(doc(f, `personas/${clave}/imagenes/${id}`), { datos: JPG })
      if (registro) b.set(doc(f, `auditoria/a-${id}`), { uid, nombre: uid, accion: 'x', cuando: serverTimestamp() })
      return b.commit()
    }
    await assertSucceeds(por('jefe', 'q1'))
    await assertSucceeds(por('jefe', 'q2', { para: 'canasta' }, 'cesta'))
    await assertFails(por('jefe', 'q3', { estado: 'aprobado' }))
    await assertFails(por('jefe', 'q4', { soporte: false }))
    await assertFails(por('jefe', 'q5', {}, 'ana', false))
    await assertFails(por('jefe', 'q6', {}, 'baja'))
    await assertFails(por('enc', 'q7'))
    await assertFails(por('u-ana', 'q8'))
    await assertFails(subir(db('jefe'), 'q9', {}, null))
  })
  it('un coordinador no se vincula solo a la cuenta de otro', async () => {
    await assertFails(updateDoc(doc(db('enc'), 'accesos/enc'), { clave: 'ana' }))
    await assertFails(subir(db('enc'), 'n1'))
  })
})

describe('pedidos de préstamo', () => {
  const pedir = (f: Firestore, cambios: object = {}, clave = 'ana') =>
    setDoc(doc(f, `personas/${clave}/solicitudes/n1`), { monto: 15000, nota: 'x', estado: 'pendiente', respuesta: '', creado: serverTimestamp(), ...cambios })
  function responder(f: Firestore, uid: string, cambios: object) {
    const b = writeBatch(f)
    b.update(doc(f, 'personas/ana/solicitudes/p1'), { respuesta: '', ...cambios, auditoria: 'z1' })
    b.set(doc(f, 'auditoria/z1'), { uid, nombre: uid, accion: 'x', cuando: serverTimestamp() })
    return b.commit()
  }
  it('pide para su cuenta, con monto válido y sin aprobarse solo', async () => {
    await assertSucceeds(pedir(db('u-ana')))
    await assertFails(pedir(db('u-ana'), { extra: 'x' }, 'ana'))
    await assertFails(pedir(db('u-cesta')))
    await assertFails(pedir(db('u-baja'), {}, 'baja'))
    await assertFails(pedir(db('u-ana'), { estado: 'aprobada' }))
    await assertFails(pedir(db('u-ana'), { monto: 0 }))
  })
  it('puede pedir el extraordinario y en cuotas', async () => {
    await assertFails(pedir(db('u-ana'), { cuotas: 13 }))
    await assertFails(pedir(db('u-ana'), { cuotas: 2.5 }))
    await assertFails(pedir(db('u-ana'), { cuotas: 0 }))
    await assertSucceeds(pedir(db('u-ana'), { extra: true, cuotas: 3 }))
  })
  it('puede cancelar su pedido, pero no aprobarlo ni cambiar el monto', async () => {
    const p1 = doc(db('u-ana'), 'personas/ana/solicitudes/p1')
    await assertFails(responder(db('u-ana'), 'u-ana', { estado: 'aprobada' }))
    await assertFails(updateDoc(p1, { monto: 90000 }))
    await assertSucceeds(updateDoc(p1, { estado: 'cancelada' }))
    await assertFails(responder(db('enc'), 'enc', { estado: 'aprobada' }))
  })
  it('el coordinador responde una sola vez y con motivo si no aprueba', async () => {
    await assertFails(responder(db('enc'), 'enc', { estado: 'rechazada' }))
    await assertFails(responder(db('enc'), 'enc', { estado: 'aprobada', monto: 1 }))
    await assertSucceeds(responder(db('enc'), 'enc', { estado: 'aprobada' }))
    await assertFails(responder(db('enc'), 'enc', { estado: 'rechazada', respuesta: 'x' }))
  })
})
