"use client"

import { useEffect, useRef } from "react"
import { isDarkNow, THEME_CHANGE_EVENT } from "@/lib/theme"

/**
 * Full-screen animated dot grid used behind the landing and auth pages.
 *
 * Plain WebGL2 (no Three.js, nothing loaded from a CDN). Dots fade in from the
 * centre, then flicker slowly. One dot colour in six is the blue accent. Dots are
 * white on the dark theme and grey on the light one.
 * - prefers-reduced-motion: draws a single still frame and stops.
 * - No WebGL2: renders nothing, leaving the plain page behind it.
 */

const VERTEX_SHADER = `#version 300 es
precision mediump float;
in vec2 a_position;
uniform vec2 u_resolution;
out vec2 fragCoord;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
  fragCoord = (a_position + 1.0) * 0.5 * u_resolution;
  fragCoord.y = u_resolution.y - fragCoord.y;
}`

const FRAGMENT_SHADER = `#version 300 es
precision mediump float;
in vec2 fragCoord;

uniform float u_time;
uniform float u_opacities[10];
uniform vec3 u_colors[6];
uniform float u_total_size;
uniform float u_dot_size;
uniform vec2 u_resolution;

out vec4 fragColor;

const float PHI = 1.61803398874989484820459;
float random(vec2 xy) {
  return fract(tan(distance(xy * PHI, xy) * 0.5) * xy.x);
}

void main() {
  vec2 st = fragCoord.xy;
  st.x -= abs(floor((mod(u_resolution.x, u_total_size) - u_dot_size) * 0.5));
  st.y -= abs(floor((mod(u_resolution.y, u_total_size) - u_dot_size) * 0.5));

  float opacity = step(0.0, st.x) * step(0.0, st.y);
  vec2 st2 = vec2(int(st.x / u_total_size), int(st.y / u_total_size));

  float frequency = 5.0;
  float show_offset = random(st2);
  float rand = random(st2 * floor((u_time / frequency) + show_offset + frequency));
  opacity *= u_opacities[int(rand * 10.0)];
  opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.x / u_total_size));
  opacity *= 1.0 - step(u_dot_size / u_total_size, fract(st.y / u_total_size));

  vec3 color = u_colors[int(show_offset * 6.0)];

  // Intro: dots appear outwards from the centre
  float animation_speed_factor = 3.0;
  vec2 center_grid = u_resolution / 2.0 / u_total_size;
  float dist_from_center = distance(center_grid, st2);
  float timing_offset = dist_from_center * 0.01 + (random(st2) * 0.15);
  opacity *= step(timing_offset, u_time * animation_speed_factor);
  opacity *= clamp((1.0 - step(timing_offset + 0.1, u_time * animation_speed_factor)) * 1.25, 1.0, 1.25);

  fragColor = vec4(color, opacity);
  fragColor.rgb *= fragColor.a;
}`

const OPACITIES = [0.3, 0.3, 0.3, 0.5, 0.5, 0.5, 0.8, 0.8, 0.8, 1.0]
// Five white dot colours and one blue (#3b82f6) accent
const DARK_COLORS = [1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 1, 0.231, 0.51, 0.965]
// Light theme: grey dots (softer than black on white) and the darker blue (#2563eb)
const LIGHT_COLORS = [0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.4, 0.145, 0.388, 0.922]

function compile(gl: WebGL2RenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)
  if (!shader) return null
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    console.error(gl.getShaderInfoLog(shader))
    gl.deleteShader(shader)
    return null
  }
  return shader
}

export default function DotMatrixBackground() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const gl = canvas?.getContext("webgl2", { alpha: true, antialias: false, premultipliedAlpha: true })
    if (!canvas || !gl) return

    const vs = compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER)
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER)
    const program = gl.createProgram()
    if (!vs || !fs || !program) return
    gl.attachShader(program, vs)
    gl.attachShader(program, fs)
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
      console.error(gl.getProgramInfoLog(program))
      return
    }
    gl.useProgram(program)

    // Full-screen quad (two triangles)
    const buffer = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW)
    const position = gl.getAttribLocation(program, "a_position")
    gl.enableVertexAttribArray(position)
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0)

    const u = (name: string) => gl.getUniformLocation(program, name)
    const uTime = u("u_time")
    const uResolution = u("u_resolution")
    gl.uniform1fv(u("u_opacities"), OPACITIES)
    const uColors = u("u_colors")
    const setColors = () => gl.uniform3fv(uColors, isDarkNow() ? DARK_COLORS : LIGHT_COLORS)
    setColors()
    gl.uniform1f(u("u_total_size"), 20)
    gl.uniform1f(u("u_dot_size"), 6)

    // Additive blending, as in the original design
    gl.enable(gl.BLEND)
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE)

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      const { clientWidth: w, clientHeight: h } = canvas
      canvas.width = Math.round(w * dpr)
      canvas.height = Math.round(h * dpr)
      gl.viewport(0, 0, canvas.width, canvas.height)
      // The grid is laid out in a space twice the CSS size (dots ~3px apart by 10px)
      gl.uniform2f(uResolution, w * 2, h * 2)
    }

    const draw = (seconds: number) => {
      gl.clearColor(0, 0, 0, 0)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.uniform1f(uTime, seconds)
      gl.drawArrays(gl.TRIANGLES, 0, 6)
    }

    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let frame = 0
    const start = performance.now()

    const loop = () => {
      draw((performance.now() - start) / 1000)
      frame = requestAnimationFrame(loop)
    }

    const startOrStill = () => {
      cancelAnimationFrame(frame)
      if (reducedMotion.matches) {
        // A single still frame with every dot already visible
        draw(10)
      } else {
        loop()
      }
    }

    const onResize = () => {
      resize()
      if (reducedMotion.matches) draw(10)
    }

    // The theme can change while the page is open: from the device ("system") or another tab
    const systemDark = window.matchMedia("(prefers-color-scheme: dark)")
    const onThemeChange = () => {
      setColors()
      if (reducedMotion.matches) draw(10)
    }

    resize()
    startOrStill()
    window.addEventListener("resize", onResize)
    reducedMotion.addEventListener("change", startOrStill)
    systemDark.addEventListener("change", onThemeChange)
    window.addEventListener(THEME_CHANGE_EVENT, onThemeChange)

    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener("resize", onResize)
      reducedMotion.removeEventListener("change", startOrStill)
      systemDark.removeEventListener("change", onThemeChange)
      window.removeEventListener(THEME_CHANGE_EVENT, onThemeChange)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(program)
      gl.deleteShader(vs)
      gl.deleteShader(fs)
    }
  }, [])

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 bg-background">
      <canvas ref={canvasRef} className="absolute inset-0 size-full" />
      {/* Vignette: fades the dots in the centre so the card stays readable */}
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,color-mix(in_srgb,var(--background)_75%,transparent)_0%,transparent_100%)]" />
    </div>
  )
}
