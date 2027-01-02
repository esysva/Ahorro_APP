import writeExcelFile from 'write-excel-file/browser'
import { cuotaEn } from '../dominio/dinero'
import { balance, canastaDe, cierre, cumplesDe, mesesDe, nombreCodigo, pagadoCumple, reglasDe, tieneCanasta } from '../dominio/fondos'
import { diasDelMes, estadoDia, nombreMes, type Todo } from './Cuentas'

type Celda = { value: string | number; type?: typeof Number | typeof String; format?: string; fontWeight?: 'bold'; backgroundColor?: string; textColor?: string; align?: 'center' } | null
const S = (centimos: number, extra = {}): Celda => ({ value: centimos / 100, type: Number, format: '"S/" #,##0.00', ...extra })
const T = (value: string, extra = {}): Celda => ({ value, type: String, ...extra })
const C = (value: string): Celda => T(value, { fontWeight: 'bold', backgroundColor: '#00B0F0', align: 'center' })
const COLOR = { pagado: '#FFFF00', mora: '#000000', debe: '#FF0000' }

/** El mismo orden de hojas que llevaba el encargado: un mes por hoja y luego los consolidados. */
export function hojas({ filas, reglas, depositos, salidas, hoy }: Todo) {
  const personas = filas.map((f) => f.p)
  const b = balance(reglas, personas, depositos, salidas, hoy)
  const activos = filas.filter((f) => f.p.activo)
  const codigos = activos.reduce((t, f) => t + f.p.codigos.length, 0)
  const z = cierre(b, reglas.comisionPct, codigos)
  const meses = mesesDe(reglas)
  const conNivelar = filas.some((f) => f.c.nivelar.total > 0)
  const mensuales = meses.filter((m) => m <= hoy.slice(0, 7)).map((mes) => ({
    sheet: `${nombreMes(mes)} ${mes.slice(0, 4)}`,
    columns: [{ width: 8 }, { width: 24 }, ...diasDelMes(mes).map(() => ({ width: 8 })), ...(conNivelar ? [{ width: 13 }] : []), { width: 13 }],
    data: [
      [C('Código'), C('Nombre'), ...diasDelMes(mes).map((d) => C(String(Number(d.slice(8))))), ...(conNivelar ? [C('Nivelación')] : []), C('Total')],
      ...filas.map((f) => {
        let total = 0
        const suyas = reglasDe(reglas, f.p)
        const dias = diasDelMes(mes).map((d): Celda => {
          const e = estadoDia(f, reglas, d)
          if (!e) return null
          const { cuotaDia, moraDia } = cuotaEn(suyas, d)
          const monto = e === 'debe' ? 0 : cuotaDia + (e === 'mora' ? moraDia : 0)
          total += monto
          return S(monto, { backgroundColor: COLOR[e], ...(e === 'mora' ? { textColor: '#FFFFFF' } : {}) })
        })
        const nivela = f.c.pagos.filter((x) => x.fecha.startsWith(mes)).reduce((t, x) => t + x.nivela, 0)
        total += nivela
        return [T(nombreCodigo(f.p)), T(f.p.nombre), ...dias, ...(conNivelar ? [nivela ? S(nivela) : null] : []), S(total, { fontWeight: 'bold' })]
      }),
    ],
  }))
  const cumples = cumplesDe(reglas, personas)
  return [
    ...mensuales,
    {
      sheet: 'Balance', columns: Array(6).fill({ width: 16 }),
      data: [
        ['Mes', 'Aportes', 'Moras', 'Intereses', 'Canastas', 'Cumpleaños'].map(C),
        ...b.meses.map((m) => [T(nombreMes(m.mes)), S(m.aportes), S(m.moras), S(m.intereses), S(m.canastas), S(m.cumples)]),
        [T('Total', { fontWeight: 'bold' }), S(b.aportes), S(b.moras), S(b.intereses), S(b.canastas), S(b.cumples)],
        [], [T('Devuelto por retiros'), S(b.retiros)], [T('Préstamos por cobrar'), S(b.porCobrarPrestamos)],
        [T('Debe haber en caja', { fontWeight: 'bold' }), S(b.caja, { fontWeight: 'bold' })],
      ],
    },
    {
      sheet: 'Préstamos', columns: [{ width: 8 }, { width: 24 }, ...Array(9).fill({ width: 13 })],
      data: [
        ['Código', 'Nombre', 'Fecha', 'Cuotas', 'Vence', 'Prestado', 'Interés', 'Recargo', 'Pagado', 'Debe', 'Estado'].map(C),
        ...filas.flatMap((f) => f.prestamos.lista.map((x) => [T(nombreCodigo(f.p)), T(f.p.nombre), T(x.s.fecha), T(String(x.cuotas.length)), T(x.s.vence), S(x.s.monto), S(x.s.interes), S(x.recargo), S(x.pagado), S(x.debe), T(x.estado)])),
      ],
    },
    {
      sheet: 'Canastas', columns: [{ width: 8 }, { width: 24 }, { width: 12 }, ...mesesDe(reglas).map(() => ({ width: 12 })), { width: 14 }],
      data: [
        ['Código', 'Nombre', 'Canastas', ...mesesDe(reglas).map(nombreMes), 'Total'].map(C),
        ...filas.filter((f) => tieneCanasta(f.p)).map((f) => {
          const k = canastaDe(reglas, f.p, depositos.filter((d) => d.clave === f.p.clave), salidas.filter((s) => s.clave === f.p.clave))
          return [T(nombreCodigo(f.p)), T(f.p.nombre), { value: f.p.canastas, type: Number } as Celda, ...k.meses.map((m) => S(m.monto)), S(k.pagado)]
        }),
      ],
    },
    {
      sheet: 'Cumpleaños', columns: [{ width: 24 }, ...cumples.map(() => ({ width: 18 }))],
      data: [
        [C('Aporta'), ...cumples.map((c) => C(`${c.nombre} ${c.fecha.slice(8)}/${c.fecha.slice(5, 7)}`))],
        ...activos.map((f) => [T(f.p.nombre), ...cumples.map((c) => f.p.codigos[0] === c.codigo ? T('Festejado') : S(pagadoCumple(depositos.filter((d) => d.clave === f.p.clave), c.codigo)))]),
        [T('Total', { fontWeight: 'bold' }), ...cumples.map((c) => S(pagadoCumple(depositos, c.codigo, salidas), { fontWeight: 'bold' }))],
      ],
    },
    {
      sheet: 'Cierre', columns: Array(4).fill({ width: 20 }),
      data: [
        ['Fondo', 'Suma', `Comisión ${reglas.comisionPct}%`, 'Queda'].map(C),
        ...([['Moras', z.moras], ['Intereses', z.intereses], ['Dejaron los retiros', z.retiros], ['Aportes', z.aportes]] as const).map(([n, x]) => [T(n), S(x.monto), S(x.comision), S(x.neto)]),
        [T('Total', { fontWeight: 'bold' }), S(z.neto + z.comision), S(z.comision), S(z.neto)],
        [], [T(`Por código (${codigos})`), S(z.porCodigo, { fontWeight: 'bold' })], [],
        ['Código', 'Nombre', 'Le corresponde', 'Canastas'].map(C),
        ...activos.map((f) => [T(nombreCodigo(f.p)), T(f.p.nombre), S(z.porCodigo * f.p.codigos.length), { value: f.p.canastas, type: Number } as Celda]),
      ],
    },
  ]
}

export const descargarExcel = (t: Todo) =>
  writeExcelFile(hojas(t) as Parameters<typeof writeExcelFile>[0]).toFile(`ahorro-esysva-${t.hoy}.xlsx`)
