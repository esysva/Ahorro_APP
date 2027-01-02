import { useState } from 'react'
import { cciValido, cuentasDePago } from '../dominio/fondos'
import type { AppPago, CuentaBanco, Reglas, Sesion } from '../dominio/tipos'
import { Campo, Formulario, mensajeError, useDatos } from './comunes'
import { prepararQr } from './imagen'
import { BANCOS, LogoPago } from './Pagos'

export const nombreBanco = (b: AppPago) => BANCOS.find((x) => x.id === b)?.nombre ?? 'Banco'
const limpio = (t: string) => t.replace(/[\s-]/g, '')

/** El QR no se puede escanear desde el mismo celular: se guarda y se abre desde la galería. */
async function guardarQr(imagen: string) {
  const archivo = new File([await (await fetch(imagen)).blob()], 'qr-ahorro.jpg', { type: 'image/jpeg' })
  // En iPhone una descarga no llega a Fotos; el menú de compartir sí.
  if (/iPhone|iPad/.test(navigator.userAgent) && navigator.canShare?.({ files: [archivo] })) {
    await navigator.share({ files: [archivo] }).catch(() => {})
    return
  }
  const a = document.createElement('a')
  a.href = imagen
  a.download = archivo.name
  a.click()
}

type Via = 'numero' | 'qr' | 'banco'

/** A dónde se paga, con copiar. Solo muestra lo que el grupo tiene. */
export function DondePagar({ r }: { r: Reglas }) {
  const [copiado, setCopiado] = useState('')
  const cuentas = cuentasDePago(r)
  const bancos = r.bancos ?? []
  const vias: [Via, string][] = []
  if (cuentas.length > 0) vias.push(['numero', 'Yape o Plin'])
  if (r.pagoQr?.imagen) vias.push(['qr', 'QR'])
  if (bancos.length > 0) vias.push(['banco', 'Banco'])
  const [elegida, setVia] = useState<Via>()
  const via = elegida ?? vias[0]?.[0]
  if (!via) return null
  const copiar = (texto: string, que: string) => (
    <button type="button" className="boton secundario chico" aria-label={`Copiar ${que}`} onClick={() => navigator.clipboard.writeText(limpio(texto)).then(() => setCopiado(texto), () => {})}>
      <span role="status">{copiado === texto ? 'Copiado' : 'Copiar'}</span>
    </button>
  )
  return (
    <div className="pagar-a">
      {vias.length > 1 && <nav className="pagar-vias" aria-label="Formas de pagar">{vias.map(([v, texto]) => <button type="button" key={v} aria-pressed={via === v} onClick={() => setVia(v)}>{texto}</button>)}</nav>}
      {via === 'numero' && <>
        <small>{cuentas.length > 1 ? 'Paga por Yape o Plin a cualquiera de los dos' : 'Yape o Plin a'}</small>
        {cuentas.map(({ numero, titular }) => (
          <div key={numero}><p><strong>{numero}</strong>{titular && <span>{titular}</span>}</p>{copiar(numero, numero)}</div>
        ))}
      </>}
      {via === 'qr' && r.pagoQr && (
        <div className="pagar-qr">
          <img src={r.pagoQr.imagen} alt={`QR para pagar${r.pagoQr.titular ? ` a ${r.pagoQr.titular}` : ''}`} width="150" height="150" />
          <div>
            {r.pagoQr.titular && <b>{r.pagoQr.titular}</b>}
            <small>Guárdalo y ábrelo desde el lector de QR de tu app, con la opción de elegir una imagen.</small>
            <button type="button" className="boton secundario chico" onClick={() => void guardarQr(r.pagoQr!.imagen)}>Guardar QR</button>
          </div>
        </div>
      )}
      {via === 'banco' && <>
        <small>Desde el mismo banco usa la cuenta. Desde otro banco, el CCI.</small>
        {bancos.map((b, i) => (
          <section key={i}>
            <h4><LogoPago d={{ medio: 'yape', app: b.banco }} /><span><b>{nombreBanco(b.banco)}</b>{b.titular}</span></h4>
            {b.numero && <div><p><small>Cuenta</small><strong>{b.numero}</strong></p>{copiar(b.numero, `cuenta de ${nombreBanco(b.banco)}`)}</div>}
            {b.cci && <div><p><small>CCI</small><strong>{b.cci}</strong></p>{copiar(b.cci, `CCI de ${nombreBanco(b.banco)}`)}</div>}
          </section>
        ))}
      </>}
    </div>
  )
}

const NUEVA: CuentaBanco = { banco: 'interbank', numero: '', cci: '', titular: '' }

/** El super administrador escribe a dónde se paga. No toca las cuentas de nadie. */
export type PartePagos = 'yape' | 'qr' | 'bancos' | 'grupo'
export function FormPagos({ sesion, reglas, parte, listo }: { sesion: Sesion; reglas: Reglas; parte: PartePagos; listo: () => void }) {
  const datos = useDatos()
  const [numero, setNumero] = useState(reglas.pagoNumero)
  const [titular, setTitular] = useState(reglas.pagoTitular)
  const [numero2, setNumero2] = useState(reglas.pagoNumero2 ?? '')
  const [titular2, setTitular2] = useState(reglas.pagoTitular2 ?? '')
  const [qr, setQr] = useState(reglas.pagoQr ?? { imagen: '', titular: '' })
  const [grupo, setGrupo] = useState(reglas.grupo ?? { nombre: '', enlace: '' })
  const [avisoQr, setAvisoQr] = useState('')
  const [bancos, setBancos] = useState<CuentaBanco[]>(reglas.bancos ?? [])
  const cambiar = (i: number, x: Partial<CuentaBanco>) => setBancos(bancos.map((b, n) => (n === i ? { ...b, ...x } : b)))

  async function elegirQr(archivo?: File) {
    if (!archivo) return
    setAvisoQr('Buscando el QR…')
    try {
      const imagen = await prepararQr(archivo)
      setQr((q) => ({ ...q, imagen }))
      setAvisoQr('')
    } catch (e) {
      setAvisoQr(mensajeError(e))
    }
  }

  async function guardar() {
    if ([numero, numero2].some((n) => n.trim() && !/^9\d{8}$/.test(n.replace(/\s/g, '')))) throw new Error('El número de Yape o Plin debe tener 9 dígitos y empezar con 9.')
    const llenas = bancos.map((b) => ({ ...b, numero: b.numero.trim(), cci: b.cci.trim(), titular: b.titular.trim() })).filter((b) => b.numero || b.cci)
    for (const b of llenas) {
      if (b.numero && !/^\d{8,20}$/.test(limpio(b.numero))) throw new Error(`Revisa el número de cuenta de ${nombreBanco(b.banco)}: solo lleva números y guiones.`)
      if (b.cci && !cciValido(b.cci)) throw new Error(`El CCI de ${nombreBanco(b.banco)} no es válido. Son 20 dígitos: revisa que no falte ni cambie ninguno.`)
    }
    const enlace = grupo.enlace.trim()
    if (enlace && !/^https:\/\/chat\.whatsapp\.com\/[\w?=&/-]+$/.test(enlace)) throw new Error('El enlace del grupo debe empezar con https://chat.whatsapp.com/')
    const { desde: _, sinMoraHasta: __, ...iguales } = reglas
    await datos.guardarReglas(sesion, {
      ...iguales, pagoNumero: numero.trim(), pagoTitular: titular.trim(), pagoNumero2: numero2.trim(), pagoTitular2: titular2.trim(),
      pagoQr: { imagen: qr.imagen, titular: qr.titular.trim() }, bancos: llenas,
      grupo: { nombre: grupo.nombre.trim(), enlace },
    })
    listo()
  }

  return (
    <Formulario enviar={guardar} boton="Guardar" enviando="Guardando…">
      {parte !== 'grupo' && <p className="nota">Cada persona lo ve al subir su comprobante.</p>}
      {parte === 'yape' && <div className="par">
        <Campo etiqueta="Número"><input type="tel" maxLength={12} value={numero} onChange={(e) => setNumero(e.target.value)} /></Campo>
        <Campo etiqueta="A nombre de"><input maxLength={60} value={titular} onChange={(e) => setTitular(e.target.value)} /></Campo>
        <Campo etiqueta="Otro número (opcional)"><input type="tel" maxLength={12} value={numero2} onChange={(e) => setNumero2(e.target.value)} /></Campo>
        <Campo etiqueta="A nombre de"><input maxLength={60} value={titular2} onChange={(e) => setTitular2(e.target.value)} /></Campo>
      </div>}
      {parte === 'qr' && <><div className="poner-qr">
        {qr.imagen && <img src={qr.imagen} alt="QR guardado" width="110" height="110" />}
        <div>
          <label className="boton secundario chico">{qr.imagen ? 'Cambiar QR' : 'Elegir la captura del QR'}
            <input className="oculto" type="file" accept="image/*" onChange={(e) => { void elegirQr(e.target.files?.[0]); e.target.value = '' }} />
          </label>
          {qr.imagen && <button type="button" className="enlace rojo" onClick={() => setQr({ ...qr, imagen: '' })}>Quitar QR</button>}
          <small role="status">{avisoQr || (qr.imagen ? '' : 'Sube la captura completa: se recorta sola.')}</small>
        </div>
      </div>
      {qr.imagen && <Campo etiqueta="El QR es de"><input maxLength={60} value={qr.titular} onChange={(e) => setQr({ ...qr, titular: e.target.value })} /></Campo>}</>}
      {parte === 'bancos' && <>{bancos.map((b, i) => (
        <fieldset className="cuenta-banco" key={i}>
          <legend className="oculto">Cuenta {i + 1}</legend>
          <div className="par">
            <Campo etiqueta="Banco"><select value={b.banco} onChange={(e) => cambiar(i, { banco: e.target.value as AppPago })}>{BANCOS.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}</select></Campo>
            <Campo etiqueta="A nombre de"><input maxLength={60} value={b.titular} onChange={(e) => cambiar(i, { titular: e.target.value })} /></Campo>
          </div>
          <Campo etiqueta="Número de cuenta"><input inputMode="numeric" maxLength={30} value={b.numero} onChange={(e) => cambiar(i, { numero: e.target.value })} /></Campo>
          <Campo etiqueta="CCI"><input inputMode="numeric" maxLength={30} value={b.cci} onChange={(e) => cambiar(i, { cci: e.target.value })} /></Campo>
          <button type="button" className="enlace rojo" onClick={() => setBancos(bancos.filter((_, n) => n !== i))}>Quitar esta cuenta</button>
        </fieldset>
      ))}
      {bancos.length < 4 && <button type="button" className="boton secundario" onClick={() => setBancos([...bancos, NUEVA])}>Agregar cuenta bancaria</button>}</>}
      {parte === 'grupo' && <><Campo etiqueta="Nombre del grupo" ayuda="Ahí se envía el reporte de cada mes."><input maxLength={60} value={grupo.nombre} onChange={(e) => setGrupo({ ...grupo, nombre: e.target.value })} /></Campo>
      <Campo etiqueta="Enlace del grupo (opcional)" ayuda="En WhatsApp: Info. del grupo > Enlace de invitación > Copiar. Sirve para abrirlo con un toque."><input type="url" maxLength={120} value={grupo.enlace} onChange={(e) => setGrupo({ ...grupo, enlace: e.target.value })} /></Campo></>}
    </Formulario>
  )
}
