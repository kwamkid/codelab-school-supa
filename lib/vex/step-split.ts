// lib/vex/step-split.ts — one big STEP file → several small ones that can be read side by side. Pure, no browser, no wasm.
// Every piece keeps the whole tree of the file (names, positions, colours); the solids that belong to another piece are
// swapped for one tiny tetrahedron, so the trees and mesh numbers of all pieces are the same and can be laid over each other.

const [HASH, SEMI, QUOTE, EQUALS, ZERO, NINE] = [35, 59, 39, 61, 48, 57]
const NOBODY = -1
const SHARED = -2
/** Loose geometry that other things may use too; anything else inside a solid (a face …) is only pointed at to paint it */
const LOOSE = /^(CARTESIAN_POINT|DIRECTION|VECTOR|AXIS|PLACEMENT)/

/** A tetrahedron as STEP text; `face` and `shell` are its numbers. */
function speck(from: number) {
  const lines: string[] = []
  const add = (text: string) => {
    lines.push(`#${from + lines.length}=${text};`)
    return from + lines.length - 1
  }
  const at = [[0, 0, 0], [0.1, 0, 0], [0, 0.1, 0], [0, 0, 0.1]]
  const fix = (v: number[]) => v.map((x) => x.toFixed(9)).join(',')
  const less = (a: number[], b: number[]) => a.map((x, i) => x - b[i])
  const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v))
  const point = at.map((p) => add(`CARTESIAN_POINT('',(${fix(p)}))`))
  const corner = point.map((p) => add(`VERTEX_POINT('',#${p})`))
  const edges = new Map<string, number>()
  const edge = (a: number, b: number) => {
    const [i, j] = a < b ? [a, b] : [b, a]
    let e = edges.get(`${i}${j}`)
    if (e === undefined) {
      const along = add(`DIRECTION('',(${fix(unit(less(at[j], at[i])))}))`)
      const line = add(`LINE('',#${point[i]},#${add(`VECTOR('',#${along},1.)`)})`)
      e = add(`EDGE_CURVE('',#${corner[i]},#${corner[j]},#${line},.T.)`)
      edges.set(`${i}${j}`, e)
    }
    return add(`ORIENTED_EDGE('',*,*,#${e},${a < b ? '.T.' : '.F.'})`)
  }
  const faces = [[0, 2, 1], [0, 1, 3], [0, 3, 2], [1, 2, 3]].map(([a, b, c]) => {
    const [u, v] = [less(at[b], at[a]), less(at[c], at[a])]
    const n = add(`DIRECTION('',(${fix(unit([u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]))}))`)
    const x = add(`DIRECTION('',(${fix(unit(u))}))`)
    const plane = add(`PLANE('',#${add(`AXIS2_PLACEMENT_3D('',#${point[a]},#${n},#${x})`)})`)
    const loop = add(`EDGE_LOOP('',(${[edge(a, b), edge(b, c), edge(c, a)].map((e) => `#${e}`).join()}))`)
    return add(`ADVANCED_FACE('',(#${add(`FACE_OUTER_BOUND('',#${loop},.T.)`)}),#${plane},.T.)`)
  })
  const shell = add(`CLOSED_SHELL('',(${faces.map((f) => `#${f}`).join()}))`)
  return { text: lines.join('\n') + '\n', face: faces[0], shell }
}

class Ints {
  data = new Int32Array(1 << 16)
  size = 0
  push(v: number) {
    if (this.size === this.data.length) {
      const more = new Int32Array(this.size * 2)
      more.set(this.data)
      this.data = more
    }
    this.data[this.size++] = v
  }
}

/** Pieces of about `aim` bytes, or null when the file is small or cannot be split. `rest` is awaited now and then. */
export async function splitStep(bytes: Uint8Array, aim: number, rest: () => Promise<void> = async () => {}): Promise<Uint8Array[] | null> {
  if (bytes.length < aim * 1.5) return null
  // 1. the statements: number, place in the file, the numbers they point at
  const [ids, from, to, first, refs] = [new Ints(), new Ints(), new Ints(), new Ints(), new Ints()]
  const n = bytes.length
  let top = 0
  const digits = (i: number) => {
    let v = 0
    while (bytes[i] >= ZERO && bytes[i] <= NINE) v = v * 10 + bytes[i++] - ZERO
    return [v, i]
  }
  for (let i = 0, fresh = true, seen = 0; i < n; ) {
    const c = bytes[i]
    if (c === QUOTE) {
      i++
      while (i < n && bytes[i] !== QUOTE) i++
      i++
      fresh = false
    } else if (c === SEMI) {
      if (to.size < ids.size) to.push(i + 1)
      fresh = true
      i++
    } else if (c === HASH) {
      const start = i
      const [v, end] = digits(i + 1)
      i = end
      if (fresh) {
        while (bytes[i] <= 32) i++
        if (bytes[i] !== EQUALS) return null
        ids.push(v)
        from.push(start)
        first.push(refs.size)
        top = Math.max(top, v)
        if (++seen % 50_000 === 0) await rest()
      } else refs.push(v)
      fresh = false
    } else {
      if (c > 32) {
        if (c === 47 && bytes[i + 1] === 42) { // a comment
          i += 2
          while (i < n && !(bytes[i] === 42 && bytes[i + 1] === 47)) i++
          i += 2
          continue
        }
        fresh = false
      }
      i++
    }
  }
  const count = ids.size
  if (!count || to.size !== count || top > 50_000_000) return null
  first.push(refs.size)
  const row = new Int32Array(top + 1).fill(NOBODY)
  for (let k = 0; k < count; k++) row[ids.data[k]] = k
  const latin = new TextDecoder('latin1')
  const typeOf = (k: number) => latin.decode(bytes.subarray(from.data[k], Math.min(to.data[k], from.data[k] + 80))).replace(/^#\d+\s*=\s*/, '')

  // 2. what belongs to which solid
  const solids: number[] = []
  for (let k = 0; k < count; k++) {
    let i = from.data[k] + 1
    while (bytes[i] !== EQUALS) i++
    while (bytes[++i] <= 32);
    if ((bytes[i] === 77 || bytes[i] === 66) && /^(MANIFOLD_SOLID_BREP|BREP_WITH_VOIDS)\b/.test(typeOf(k))) solids.push(k) // M, B
  }
  if (solids.length < 2) return null
  const owner = new Int32Array(count).fill(NOBODY)
  const weight = new Float64Array(solids.length)
  const stack: number[] = []
  const share = (k: number) => {
    stack.push(k)
    while (stack.length) {
      const x = stack.pop()!
      if (owner[x] === SHARED) continue
      owner[x] = SHARED
      for (let r = first.data[x]; r < first.data[x + 1]; r++) {
        const y = row[refs.data[r]]
        if (y >= 0) stack.push(y)
      }
    }
  }
  for (let s = 0; s < solids.length; s++) {
    const again: number[] = []
    const walk = [solids[s]]
    while (walk.length) {
      const x = walk.pop()!
      if (owner[x] === s || owner[x] === SHARED) continue
      if (owner[x] !== NOBODY) {
        again.push(x)
        continue
      }
      owner[x] = s
      weight[s] += to.data[x] - from.data[x]
      for (let r = first.data[x]; r < first.data[x + 1]; r++) {
        const y = row[refs.data[r]]
        if (y >= 0) walk.push(y)
      }
    }
    again.forEach(share)
    await rest()
  }
  if (solids.some((k) => owner[k] === SHARED)) return null
  // outside the solids: points and directions they lend out stay everywhere, the rest is pointed at the speck when its solid is not there
  const painted: number[] = []
  for (let k = 0; k < count; k++) {
    if (owner[k] !== NOBODY) continue
    let paints = false
    for (let r = first.data[k]; r < first.data[k + 1]; r++) {
      const y = row[refs.data[r]]
      if (y < 0 || owner[y] < 0 || y === solids[owner[y]]) continue
      if (LOOSE.test(typeOf(y))) share(y)
      else paints = true
    }
    if (paints) painted.push(k)
  }

  // 3. fair shares: the heaviest solid first, always to the lightest piece
  const heavy = weight.reduce((a, b) => a + b, 0)
  const pieces = Math.min(solids.length, Math.ceil(heavy / aim))
  if (pieces < 2) return null
  const load = new Float64Array(pieces)
  const pieceOf = new Int32Array(solids.length)
  Array.from(solids.keys()).sort((a, b) => weight[b] - weight[a]).forEach((s) => {
    const p = load.indexOf(Math.min(...Array.from(load)))
    pieceOf[s] = p
    load[p] += weight[s]
  })

  // 4. write them
  const utf = new TextEncoder()
  const dot = speck(top + 1)
  const isPainted = new Set(painted)
  const isSolid = new Set(solids)
  const out: Uint8Array[] = []
  for (let p = 0; p < pieces; p++) {
    const parts: Uint8Array[] = [bytes.subarray(0, from.data[0]), utf.encode(dot.text)]
    let start = -1 // of a run that is copied as it is
    let end = 0
    const flush = () => {
      if (start >= 0) parts.push(bytes.subarray(start, end), utf.encode('\n'))
      start = -1
    }
    for (let k = 0; k < count; k++) {
      const mine = owner[k] < 0 || pieceOf[owner[k]] === p
      if (mine && !isPainted.has(k)) {
        if (start < 0) start = from.data[k]
        end = to.data[k]
        continue
      }
      flush()
      if (!mine) {
        if (isSolid.has(k)) parts.push(utf.encode(`#${ids.data[k]}=MANIFOLD_SOLID_BREP('',#${dot.shell});\n`))
        continue
      }
      const text = latin.decode(bytes.subarray(from.data[k], to.data[k])).replace(/#(\d+)/g, (all, id) => {
        const y = row[+id] ?? NOBODY
        return y >= 0 && owner[y] >= 0 && y !== solids[owner[y]] && pieceOf[owner[y]] !== p ? `#${dot.face}` : all
      })
      parts.push(Uint8Array.from(text + '\n', (c) => c.charCodeAt(0)))
    }
    flush()
    parts.push(bytes.subarray(to.data[count - 1]))
    const whole = new Uint8Array(parts.reduce((s, x) => s + x.length, 0))
    let at = 0
    for (const x of parts) {
      whole.set(x, at)
      at += x.length
    }
    out.push(whole)
    await rest()
  }
  return out
}
