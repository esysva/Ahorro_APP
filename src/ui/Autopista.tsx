import { useEffect, useRef } from 'react'

export type Marcha = 'crucero' | 'listo' | 'acelera' | 'arranca' | 'error'

const VERTICE = 'attribute vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }'

/**
 * Autopista de noche en larga exposición. Cada estela vive en un plano a cierta altura:
 * para cada pixel se calcula a qué distancia lo cruza, así no hace falta geometría.
 */
const FRAGMENTO = `
precision highp float;
uniform vec2 res, foco, mira;
uniform float t, dist, luz, warp, alerta;

float hash(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float ruido(vec2 p) {
  vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
const vec3 AZUL = vec3(0., .56, 1.), HIELO = vec3(.55, .88, 1.), ROJO = vec3(1., .05, .07);

float curva(float z) { z = min(z, 70.); return z * z * .0036 * sin(t * .13) + mira.x * .5 * z * .05; }

// k: carril; alto: altura de la luz (negativa para su reflejo en el asfalto)
vec3 estela(vec2 p, float k, float alto, float turbio) {
  float lado = k < 5. ? -1. : 1.;
  float r = hash(vec2(k, 7.));
  float z = (1. - alto) / max(-p.y, 1e-4);
  if (z > 140.) return vec3(0.);
  float x = lado * (.42 + mod(k, 5.) * .47 + r * .22);
  float aqui = p.x * z - curva(z) + turbio * (ruido(vec2(p.x * z * 5., z * 1.6 + dist * .8)) - .5) * .5;
  float d = abs(aqui - x) / z;
  float s = (z + dist * (lado < 0. ? 1. + r * .5 : .35 + r * .3)) / (26. + r * 22.) + r * 9.;
  float f = fract(s);
  float tramo = mix(smoothstep(0., .04, f) * smoothstep(.75, .2, f), 1., warp * .8);
  float w = (.0011 + .011 / z) * (1. + turbio * 4. + warp * 1.6);
  float brillo = w * w / (d * d + w * w) + .16 * w / (d + w * 3.);
  vec3 c = lado < 0. ? mix(AZUL, HIELO, r) : mix(ROJO, vec3(1., .3, .12), r * .5);
  return c * brillo * tramo * exp(-z * .016) * (turbio > 0. ? .3 : 1.2);
}

void main() {
  float u = sqrt(res.x * res.y);
  vec2 p = (gl_FragCoord.xy - vec2(foco.x, 1. - foco.y) * res) / u;
  p.y -= mira.y * .02;
  p *= 1. - warp * .35;
  vec3 col = vec3(0.);
  float lejos = exp(-abs(p.y) * 7.) * exp(-abs(p.x) * 1.5);
  vec3 resplandor = mix(vec3(.0, .23, .5), vec3(.5, .02, .04), alerta);
  col += resplandor * lejos * (.55 + warp);

  if (p.y > 0.) {
    col += vec3(.004, .014, .032) * (1. - p.y);
    vec2 e = p * 95.; vec2 c = floor(e);
    float h = hash(c);
    col += step(.985, h) * smoothstep(.28, 0., length(fract(e) - .5)) * (.35 + .4 * sin(t * 1.5 + h * 90.)) * smoothstep(.05, .5, p.y) * vec3(.7, .85, 1.);
    // Cerros y luces de la ciudad
    float cerro = .035 + .06 * ruido(vec2(p.x * 3.2 + 4., 1.)) + .018 * ruido(vec2(p.x * 13., 5.));
    if (p.y < cerro) {
      col = mix(col, vec3(.0, .012, .026), .82);
      vec2 g = vec2(p.x, p.y) * 130.; vec2 m = floor(g); float q = hash(m + 3.);
      float baja = smoothstep(cerro, 0., p.y);
      vec3 tono = q > .94 ? vec3(1., .62, .3) : HIELO;
      col += step(.80, q) * baja * smoothstep(.45, .05, length(fract(g) - .5)) * tono * (.45 + .25 * sin(t * 2. + q * 60.));
    }
    // Postes que pasan a los lados
    for (int i = 0; i < 7; i++) {
      float z = float(i + 1) * 11. - mod(dist * .55, 11.);
      float ap = smoothstep(77., 45., z) * smoothstep(.8, 3., z);
      for (int j = 0; j < 2; j++) {
        float l = j == 0 ? -1. : 1.;
        vec2 o = vec2((l * 3.3 + curva(z)) / z, 1.7 / z);
        vec2 q = p - o; q.y *= 1. / (1. + warp * 5.); 
        float a = .035 / z;
        col += ap * (a * a / (dot(q, q) + a * a) * 1.3 + .25 * a / (length(q) + a * 6.)) * mix(HIELO, vec3(1.), .4);
      }
    }
  } else {
    float z = 1. / max(-p.y, 1e-4);
    float x = p.x * z - curva(z);
    float s = z + dist * .55;
    float n = ruido(vec2(x * 26., s * 26.)) * .6 + ruido(vec2(x * 3., s * 1.3)) * .7;
    float via = smoothstep(2.9, 2.7, abs(x));
    col += vec3(.012, .02, .032) * n * exp(-z * .03) * via;
    float cerca = exp(-z * .035);
    float linea = smoothstep(.035, .02, abs(x)) * step(.5, fract(s / 3.2)) + smoothstep(.03, .015, abs(abs(x) - 2.62));
    col += linea * vec3(.62, .75, .88) * .42 * cerca;
    // Charcos: el horizonte se refleja en el asfalto
    float charco = smoothstep(.45, .85, ruido(vec2(x * 1.1, s * .35)));
    col += resplandor * charco * exp(p.y * 4.5) * .5 * via;
  }
  if (p.y < 0.) for (int i = 0; i < 10; i++) {
    float k = float(i);
    col += estela(p, k, .22 + .5 * hash(vec2(k, 2.)), 0.) * luz;
    col += estela(p, k, -.25 - .4 * hash(vec2(k, 3.)), 1.) * luz;
  }
  // Al arrancar, las estrellas se estiran hacia afuera
  float ang = atan(p.y, p.x) * 60.;
  float rayo = pow(hash(vec2(floor(ang), 4.)), 9.) * smoothstep(.5, .1, abs(fract(ang) - .5));
  col += warp * rayo * smoothstep(.02, .6, length(p)) * step(.5, fract(1.2 / (length(p) + .05) + dist * .06 + hash(vec2(floor(ang), 9.)))) * HIELO * 1.6;

  col = mix(col, vec3(dot(col, vec3(.6))) * vec3(1., .08, .1), alerta * .55);
  col *= .12 + .88 * luz;
  col *= 1. - .35 * dot(p, p);
  col = 1. - exp(-col * 1.55);
  col += (hash(gl_FragCoord.xy + fract(t)) - .5) / 160.;
  gl_FragColor = vec4(col, 1.);
}`

const META: Record<Marcha, { velocidad: number; warp: number; alerta: number }> = {
  crucero: { velocidad: 9, warp: 0, alerta: 0 },
  listo: { velocidad: 17, warp: 0, alerta: 0 },
  acelera: { velocidad: 42, warp: .3, alerta: 0 },
  arranca: { velocidad: 120, warp: 1, alerta: 0 },
  error: { velocidad: 2, warp: 0, alerta: 1 },
}

/** Si el equipo no tiene WebGL queda el fondo de estilos.css, que ya funciona solo. */
export function Autopista({ marcha, encendida }: { marcha: Marcha; encendida: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null)
  const actual = useRef(marcha)
  actual.current = marcha
  useEffect(() => {
    const c = lienzo.current!
    const gl = c.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' })
    if (!gl) return
    const parte = (tipo: number, fuente: string) => {
      const s = gl.createShader(tipo)!
      gl.shaderSource(s, fuente)
      gl.compileShader(s)
      return s
    }
    const prog = gl.createProgram()!
    gl.attachShader(prog, parte(gl.VERTEX_SHADER, VERTICE))
    gl.attachShader(prog, parte(gl.FRAGMENT_SHADER, FRAGMENTO))
    gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return
    gl.useProgram(prog)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const p = gl.getAttribLocation(prog, 'p')
    gl.enableVertexAttribArray(p)
    gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0)
    const u = Object.fromEntries(['res', 'foco', 'mira', 't', 'dist', 'luz', 'warp', 'alerta'].map((n) => [n, gl.getUniformLocation(prog, n)]))

    const quieto = matchMedia('(prefers-reduced-motion: reduce)').matches
    let escala = Math.min(devicePixelRatio, 1.5)
    let foco = [.5, .5]
    const medir = () => {
      const caja = c.getBoundingClientRect()
      c.width = Math.max(1, Math.round(caja.width * escala))
      c.height = Math.max(1, Math.round(caja.height * escala))
      gl.viewport(0, 0, c.width, c.height)
      const e = getComputedStyle(c)
      foco = [parseFloat(e.getPropertyValue('--eje')) / 100, parseFloat(e.getPropertyValue('--horizonte')) / 100]
    }
    const e = { dist: 40, velocidad: 9, warp: 0, alerta: 0, luz: quieto || !encendida ? 1 : 0, x: 0, y: 0 }
    const mira = { x: 0, y: 0 }
    const mover = (ev: PointerEvent) => { mira.x = (ev.clientX / innerWidth - .5) * 2; mira.y = (ev.clientY / innerHeight - .5) * 2 }
    const pintar = (seg: number) => {
      gl.uniform2f(u.res, c.width, c.height)
      gl.uniform2f(u.foco, foco[0], foco[1])
      gl.uniform2f(u.mira, e.x, e.y)
      gl.uniform1f(u.t, seg)
      gl.uniform1f(u.dist, e.dist)
      gl.uniform1f(u.luz, e.luz)
      gl.uniform1f(u.warp, e.warp)
      gl.uniform1f(u.alerta, e.alerta)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    medir()
    c.classList.add('lista')
    const tamano = new ResizeObserver(() => { medir(); if (quieto) pintar(20) })
    tamano.observe(c)
    if (quieto) { pintar(20); return () => tamano.disconnect() }

    let id = 0
    let antes = performance.now()
    const t0 = antes
    let lentos = 0
    const cuadro = (ahora: number) => {
      const bruto = (ahora - antes) / 1000
      const dt = Math.min(bruto, .05)
      antes = ahora
      // En equipos modestos baja la resolución hasta que el movimiento sea fluido.
      lentos = bruto > .026 && bruto < .5 ? lentos + 1 : Math.max(0, lentos - .5)
      if (lentos > 14 && escala > .45) { escala *= .72; lentos = 0; medir() }
      const meta = META[actual.current]
      const hacia = (v: number, m: number, ritmo: number) => v + (m - v) * (1 - Math.exp(-dt * ritmo))
      e.velocidad = hacia(e.velocidad, meta.velocidad, 3)
      e.warp = hacia(e.warp, meta.warp, 3.5)
      e.alerta = hacia(e.alerta, meta.alerta, 5)
      e.x = hacia(e.x, mira.x, 2)
      e.y = hacia(e.y, mira.y, 2)
      if (ahora - t0 > 700) e.luz = hacia(e.luz, 1, 2.2)
      e.dist += e.velocidad * dt
      pintar((ahora - t0) / 1000 + 8)
      id = requestAnimationFrame(cuadro)
    }
    id = requestAnimationFrame(cuadro)
    addEventListener('pointermove', mover)
    return () => { cancelAnimationFrame(id); tamano.disconnect(); removeEventListener('pointermove', mover); gl.deleteProgram(prog) }
  }, [encendida])
  return <canvas ref={lienzo} className="autopista" aria-hidden="true" />
}
