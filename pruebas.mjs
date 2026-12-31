// VS Code abre la carpeta como "c:" y Vitest falla en Windows si la letra del disco va en minúscula.
import { spawnSync } from 'node:child_process'
import { realpathSync } from 'node:fs'

const cwd = realpathSync.native('.').replace(/^[a-z]:/, (d) => d.toUpperCase())
const r = spawnSync(process.execPath, ['node_modules/vitest/vitest.mjs', 'run', '--dir', process.argv[2]], { cwd, stdio: 'inherit' })
process.exit(r.status ?? 1)
