import { ENLACE } from '../rutas'
import { useState } from 'react'
import type { Persona, Sesion } from '../dominio/tipos'
import { Campo, Formulario, useDatos } from './comunes'
import { nuevaClave } from './imagen'

/** Primer nombre sin tildes, y un número si ya está tomado. */
export function sugerirUsuario(nombre: string, usados: string[]): string {
  const limpio = nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/\s+/)[0].replace(/[^a-z0-9]/g, '')
  const base = limpio.length >= 3 ? limpio.slice(0, 17) : `${limpio}esysva`
  let u = base
  for (let n = 2; usados.includes(u); n++) u = `${base}${n}`
  return u
}

/** Crea el usuario, o le da una contraseña nueva si ya lo tiene, y muestra la contraseña temporal una sola vez. */
export function DarUsuario(p: { sesion: Sesion; nombre: string; usuario: string; sugerido?: string; persona?: Persona; coordina?: boolean; listo: () => void }) {
  const datos = useDatos()
  const nuevo = !p.usuario
  const [usuario, setUsuario] = useState(p.usuario || p.sugerido || '')
  const [creado, setCreado] = useState<{ usuario: string; contrasena: string }>()
  const [copiado, setCopiado] = useState('')
  if (creado) {
    const mensaje = `Hola ${p.nombre.split(' ')[0]}, ya puedes entrar al ahorro ESYSVA.\n\nEntra aquí: ${ENLACE}\nUsuario: ${creado.usuario}\nContraseña temporal: ${creado.contrasena}\n\nAl entrar vas a crear tu propia contraseña. No compartas este mensaje.`
    return (
      <>
        <dl className="datos">
          <div><dt>Usuario</dt><dd>{creado.usuario}</dd></div>
          <div><dt>Contraseña temporal</dt><dd>{creado.contrasena}</dd></div>
        </dl>
        <p className="nota">Envíasela ahora: no se vuelve a mostrar. Al entrar, {p.nombre.split(' ')[0]} creará la suya.</p>
        <div className="acciones">
          <a className="boton" target="_blank" rel="noreferrer" href={`https://wa.me/${p.persona?.celular ? '51' + p.persona.celular : ''}?text=${encodeURIComponent(mensaje)}`}>Enviar por WhatsApp</a>
          <button className="boton secundario" onClick={() => navigator.clipboard.writeText(mensaje).then(() => setCopiado('Mensaje copiado'), () => setCopiado(mensaje))}>Copiar mensaje</button>
          <button className="boton secundario" onClick={p.listo}>Listo</button>
        </div>
        {copiado && <p role="status" className="nota">{copiado}</p>}
      </>
    )
  }
  return (
    <Formulario boton={nuevo ? 'Crear usuario' : 'Dar contraseña nueva'} enviando="Creando…" enviar={async () => {
      const u = usuario.trim().toLowerCase()
      if (!/^[a-z0-9.]{3,20}$/.test(u)) throw new Error('El usuario lleva de 3 a 20 letras sin tilde, números o puntos.')
      const contrasena = nuevaClave().slice(0, 8)
      await datos.darUsuario(p.sesion, { nombre: p.nombre, usuario: u, contrasena, persona: p.persona, coordina: p.coordina, nuevo })
      setCreado({ usuario: u, contrasena })
    }}>
      {nuevo
        ? <Campo etiqueta="Usuario" ayuda="Con esto entrará a la app. La contraseña temporal se genera sola."><input autoCapitalize="none" spellCheck={false} maxLength={20} value={usuario} onChange={(e) => setUsuario(e.target.value)} required /></Campo>
        : <p>La contraseña actual de <strong>{usuario}</strong> dejará de servir y se generará una temporal.{p.coordina && ' Con ese mismo usuario coordinará y verá su ahorro.'}</p>}
    </Formulario>
  )
}
