'use client'

// 3D builder UI around BuilderEngine: start page (home.tsx) ↔ work page (parts bar, tools, take-apart guide), save/open.
// The model being built is kept in localStorage as a draft; unsaved work that is left for another model moves to
// KEPT_KEY and stays on the start page, so nothing asks before starting or opening.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Blocks, Cable, Camera, Check, ChevronsDown, ChevronsUp, Copy, Ellipsis, Eye, FileInput, Focus, FilePlus2, Flag, FlipHorizontal2, FlipVertical2, Gamepad2, Gauge, Hand, Rotate3d, House, Link2, ListChecks, ListOrdered,
  Move, Pencil, Redo2, RotateCcw, RotateCw, Save, SaveAll, Scissors, SkipForward, Spline, Trash2, Undo2, Wrench, X, ZoomIn, ZoomOut, type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { FormSelect } from '@/components/ui/form-select'
import { Loading, PageLoading } from '@/components/ui/loading'
import { Pill } from '@/components/ui/pill'
import { Progress } from '@/components/ui/progress'
import { Tooltip } from '@/components/ui/tooltip'
import { LanguageSwitcher } from '@/components/ui/language-switcher'
import { usePageLanguage } from '@/hooks/usePageLanguage'
import { authFetch } from '@/lib/auth-fetch'
import { vexApi } from '@/lib/vex/builder-api'
import { LINES } from '@/lib/vex/lines'
import { PartMap } from '@/lib/vex/shape-mods'
import type { RobotStats } from '@/lib/vex/stats'
import { LOOPS } from '@/lib/vex/loops'
import { loadCatalog, loadPictures, onCatalogChange, reloadCatalog } from '@/lib/vex/part-files'
import { partCategories } from '@/lib/vex/part-groups'
import type { RaceRobot } from '@/lib/vex/game/model'
import { MIXED_BUILD, PART_SYSTEMS, PART_SYSTEM_LOGO, USABLE_IN, systemOfBuild, systemOfPart, type BuildData, type PartSystem, type PartsCatalog, type PlacedPart, type TemplateState } from '@/lib/vex/parts'
import { said, tr } from '@/lib/i18n'
import { lineText, NameDialog, PartsListDialog, ReasonDialog, type LineRow } from './dialogs'
import { BuilderEngine, type BuilderState } from './engine'
import { ImportDialog } from './import-dialog'
import { GuideBar } from './guide-bar'
import { BuilderHome, homeOpensMine, renameBuild, type Unfinished } from './home'
import { MotionBar } from './motion-bar'
import { PartsBar } from './parts-bar'
import { ShopBar, shopLabel } from './shop-bar'
import { StatsPanel } from './stats-panel'

const GameView = dynamic(() => import('@/components/vex/game/game-view'), { ssr: false, loading: () => <PageLoading /> })

const STAFF_DRAFT_KEY = 'vex-builder-draft'
const STAFF_KEPT_KEY = 'vex-builder-kept'
interface Doc {
  id: string | null
  name: string
  canEdit: boolean
  system: PartSystem
  /** a template: look and copy only */
  template?: Template | null
}
interface Template {
  state: TemplateState
  by: string | null
}
interface Draft extends Omit<Doc, 'system'> {
  data: BuildData
  dirty: boolean
  thumb?: string | null
  /** last change, ms */
  at?: number
}
const newDoc = (system: PartSystem): Doc => ({ id: null, name: '', canEdit: true, system })

/** set while the page loads again for another language */
const WORKING_KEY = 'vex-builder-working'

function readDraft(key: string): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(key) || 'null')
    return Array.isArray(d?.data?.parts) && d.data.parts.length ? d : null
  } catch {
    return null
  }
}
function writeDraft(key: string, d: Draft | null) {
  try {
    if (d) localStorage.setItem(key, JSON.stringify(d))
    else localStorage.removeItem(key)
  } catch {
    /* storage full or blocked: the model still works, it just has no draft */
  }
}

function Tool({ icon: Icon, label, onClick, disabled, danger, side, on }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean; danger?: boolean; side?: 'left'; on?: boolean }) {
  return (
    <Tooltip label={label} box="inline-flex" side={side}>
      <Button variant={on ? 'default' : 'ghost'} size="icon" aria-label={label} aria-pressed={on} onClick={onClick} disabled={disabled} className={danger ? 'text-red-600 hover:text-red-700' : undefined}>
        <Icon className="size-5" />
      </Button>
    </Tooltip>
  )
}

/** One tool of the rail: picture in its own colour, name under it */
function RailTool({ icon: Icon, name, label, tone, onClick, disabled, on }: { icon: LucideIcon; name: string; label: string; tone: string; onClick: () => void; disabled?: boolean; on?: boolean }) {
  return (
    <Tooltip label={label} side="left">
      <button type="button" className="rail-tool" data-tone={tone} aria-label={label} aria-pressed={on} onClick={onClick} disabled={disabled}>
        <Icon /><span className="rail-name">{name}</span>
      </button>
    </Tooltip>
  )
}

const MODES = [
  { key: 'build', label: tr('ต่อ'), tip: tr('ต่อและแก้โมเดล'), tone: 'orange', icon: Wrench },
  { key: 'motion', label: tr('ลองขยับ'), tip: tr('Preview: ขับรถ ยกแขน หนีบกริปเปอร์'), tone: 'green', icon: Gamepad2 },
  { key: 'guide', label: tr('ทีละสเต็ป'), tip: tr('ดูวิธีประกอบทีละสเต็ป'), tone: 'violet', icon: ListOrdered },
  { key: 'race', label: tr('แข่ง'), tip: tr('พาหุ่นตัวนี้ลงสนามแข่ง'), tone: 'red', icon: Flag },
] as const
type Mode = (typeof MODES)[number]['key']
const WAIT_TEXT = { parts: tr('กำลังโหลดชิ้นส่วน'), preview: tr('กำลังเตรียมหุ่น'), guide: tr('กำลังเรียงสเต็ป') }
const ZOOM_BY = 1.3

const TURN_STEPS = [45, 90] as const
type TurnStep = (typeof TURN_STEPS)[number]

/** Turn left / right by the chosen angle */
function Turner({ step, onStep, onTurn }: { step: TurnStep; onStep: (s: TurnStep) => void; onTurn: (way: 1 | -1) => void }) {
  return (
    <div className="builder-turn">
      <Tool icon={RotateCcw} label={tr('หมุนซ้าย {0}° (←)', step)} onClick={() => onTurn(-1)} />
      {TURN_STEPS.map((s) => <Button key={s} variant="ghost" className="builder-angle" aria-pressed={s === step} onClick={() => onStep(s)}>{s}°</Button>)}
      <Tool icon={RotateCw} label={tr('หมุนขวา {0}° (→)', step)} onClick={() => onTurn(1)} />
    </div>
  )
}

const JOIN_TEXT = { peg: tr('ต่อด้วยหมุด'), axle: tr('เสียบเพลา'), ring: tr('สวมล้อ'), flush: tr('วางแนบกัน (ยังไม่มีหมุดยึด)'), dock: tr('เสียบเข้าที่') } as const

interface BuilderProps {
  /** a student is building (/3d): own drafts on a shared computer, no import of files */
  student?: { id: string }
  /** the race is being tried out: shown to who may see it */
  game?: boolean
  /** over the start page */
  top?: React.ReactNode
}

export default function Builder({ student, game, top }: BuilderProps) {
  const DRAFT_KEY = student ? `${STAFF_DRAFT_KEY}:${student.id}` : STAFF_DRAFT_KEY
  const KEPT_KEY = student ? `${STAFF_KEPT_KEY}:${student.id}` : STAFF_KEPT_KEY
  const params = useSearchParams()
  const [catalog, setCatalog] = useState<PartsCatalog | null>(null)
  /** filled in place and never replaced: the engine holds on to it while parts of our own are added */
  const [byId] = useState(() => new PartMap())
  const loaded = !!catalog
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<BuilderEngine | null>(null)
  const eng = useCallback(() => engine.current!, [])
  const [state, setState] = useState<BuilderState | null>(null)
  const [view, setView] = useState<'home' | 'work'>('home')
  usePageLanguage()
  const [ready, setReady] = useState(false)
  const [doc, setDoc] = useState<Doc>(() => newDoc('iq'))
  const [dirty, setDirty] = useState(false)
  const [kept, setKept] = useState<Draft | null>(null)
  const [thumb, setThumb] = useState<string | null>(null)
  /** changes with every model started or opened: the parts bar starts over */
  const [round, setRound] = useState(0)
  const [dialog, setDialog] = useState<'name' | 'rename' | 'list' | 'import' | 'reason' | null>(null)
  const [dropped, setDropped] = useState<File | null>(null)
  /** when the model on the table was last changed */
  const [editedAt, setEditedAt] = useState<number | null>(null)
  const [lines, setLines] = useState<LineRow[]>([])
  const [list, setList] = useState<PlacedPart[]>([])
  /** the floating stats: null = closed */
  const [stats, setStats] = useState<{ of: RobotStats | null } | null>(null)
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const revision = state?.revision ?? 0
  const live = useRef({ doc, dirty, kept, editedAt })
  live.current = { doc, dirty, kept, editedAt }

  useEffect(() => {
    const accept = (c: PartsCatalog) => {
      c.parts.forEach((p) => byId.set(p.id, p))
      setCatalog(c)
    }
    loadCatalog().then(accept).catch((e) => toast.error(e.message))
    return onCatalogChange(accept)
  }, [byId])

  // Part pictures of the set in use first, the others while nothing else is going on
  useEffect(() => {
    if (!catalog || !ready) return
    const order: PartSystem[] = [...USABLE_IN[doc.system], 'go', 'iq', 'v5']
    order.reduce((before, s) => before.then(() => loadPictures(s)), Promise.resolve())
    // and the 3D files nearly every model needs
    if (view === 'work') loadPictures(doc.system).then(() => partCategories(catalog, doc.system)[0].groups.forEach((g) => g.parts.forEach((p) => engine.current?.prefetch(p.id))))
  }, [catalog, ready, doc.system, view])

  // Working: the app's top bar gives its room to the model (html.builder-open, like an open chat room)
  useEffect(() => {
    document.documentElement.classList.toggle('builder-open', view === 'work')
    return () => document.documentElement.classList.remove('builder-open')
  }, [view])

  const keep = useCallback((d: Draft | null) => {
    writeDraft(KEPT_KEY, d)
    setKept(d)
  }, [])

  /** Put a model on the table. False = could not be loaded, nothing changed. */
  const show = useCallback(async (d: Draft) => {
    // somebody else's new part: this page does not know it yet
    if (d.data.parts.some((p) => !p.on && !byId.get(p.id))) await reloadCatalog().catch(() => {})
    if (!(await engine.current?.open(d.data))) return false
    const { system, mixed } = systemOfBuild(d.data)
    if (mixed) toast.warning(MIXED_BUILD, { duration: 10_000 })
    if (engine.current) engine.current.locked = !!d.template
    setDoc({ id: d.id, name: d.name, canEdit: d.canEdit, system, template: d.template ?? null })
    setDirty(d.dirty)
    setEditedAt(d.at ?? null)
    setRound((n) => n + 1)
    if (!d.data.parts.length) writeDraft(DRAFT_KEY, null)
    return true
  }, [byId])

  /** Leave the current model for another one; unsaved work is kept and one press brings it back. */
  const swap = useCallback(async (next: Draft) => {
    const e = engine.current
    if (!e) return false
    const { doc: d, dirty: unsaved, editedAt: at } = live.current
    const left: Draft = { ...d, dirty: true, data: { ...e.data(), s: d.system }, thumb: unsaved ? e.snapshot() : null, at: at ?? undefined }
    if (!(await show(next))) return false
    setView('work')
    if (unsaved && left.data.parts.length) {
      keep(left)
      toast(tr('เก็บโมเดลที่ยังไม่บันทึกไว้ให้แล้ว'), { description: tr('กลับมาทำต่อได้จากหน้าแรก'), duration: 10_000, action: { label: tr('เอากลับมา'), onClick: () => resume.current() } })
    }
    return true
  }, [keep, show])

  const resume = useRef(() => {})
  resume.current = async () => {
    const back = live.current.kept
    if (!back) return
    keep(null)
    if (!(await swap(back))) keep(back)
  }

  /** `work` = go on working in a template itself (its owner, admins) */
  const fetchBuild = useCallback(async (id: string, work = false): Promise<Draft | null> => {
    const res = await authFetch(vexApi(`/builds/${id}`))
    const json = await res.json().catch(() => ({}))
    if (res.ok) return { id, name: json.build.name, canEdit: json.build.canEdit, dirty: false, data: json.build.data, template: json.build.template && !(work && json.build.canEdit) ? { state: json.build.template, by: json.build.by } : null }
    toast.error(said(json.error) || tr('เปิดโมเดลไม่สำเร็จ'))
    return null
  }, [])

  // Engine + what to start with: ?id= → that model · ?part= → that part in hand · otherwise the start page
  const start = useRef({ id: params.get('id'), part: params.get('part') })
  useEffect(() => {
    if (!loaded || !box.current) return
    const e = new BuilderEngine(box.current, byId, setState, (m) => toast.error(m))
    engine.current = e
    ;(async () => {
      const { id, part } = start.current
      const draft = readDraft(DRAFT_KEY)
      setKept(readDraft(KEPT_KEY))
      if (draft && (await show(draft))) {
        live.current = { ...live.current, doc: { ...draft, system: systemOfBuild(draft.data).system }, dirty: draft.dirty }
        setThumb(e.snapshot())
      }
      if (engine.current !== e) return
      // the page was loaded again for another language: back to the model, not to the start page
      if (sessionStorage.getItem(WORKING_KEY)) {
        sessionStorage.removeItem(WORKING_KEY)
        if (draft) setView('work')
      }
      if (id && !(draft?.id === id && draft.dirty)) {
        const build = await fetchBuild(id)
        if (build && engine.current === e) await swap(build)
      } else if (id) setView('work')
      if (part && engine.current === e) {
        const s = systemOfPart(part)
        if (!USABLE_IN[live.current.doc.system].includes(s)) await swap({ ...newDoc(s), dirty: false, data: { v: 1, s, parts: [] } })
        setView('work')
        await e.take(part)
      }
      if (engine.current === e) setReady(true)
    })()
    return () => {
      e.dispose()
      if (engine.current === e) engine.current = null
    }
  }, [loaded, byId, fetchBuild, show, swap])

  // Every change → unsaved
  useEffect(() => {
    if (!revision) return
    setDirty(true)
    setEditedAt(Date.now())
  }, [revision])
  useEffect(() => {
    const e = engine.current
    if (!e || !ready) return
    const { system, ...rest } = doc
    const draft: Draft = { ...rest, dirty, data: { ...e.data(), s: system }, at: editedAt ?? undefined }
    writeDraft(DRAFT_KEY, draft.data.parts.length ? draft : null)
  }, [ready, revision, dirty, doc, editedAt])

  // Open stats follow the model: worked out again once the hand rests
  const showStats = !!stats
  useEffect(() => {
    if (!showStats || state?.loading) return
    const t = setTimeout(() => engine.current && setStats((s) => s && { of: engine.current!.stats() }), 400)
    return () => clearTimeout(t)
  }, [showStats, revision, round, state?.loading])

  // The address follows the model, so a reload or a copied link opens it again
  useEffect(() => {
    if (ready) window.history.replaceState(null, '', `${window.location.pathname}${view === 'work' && doc.id ? `?id=${doc.id}` : ''}`)
  }, [ready, view, doc.id])

  const save = async (name: string, asNew: boolean) => {
    if (!engine.current || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const target = asNew ? null : doc.id
      const res = await authFetch(vexApi(target ? `/builds/${target}` : '/builds'), {
        method: target ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, data: { ...eng().data(), s: doc.system }, thumb: eng().snapshot(), stats: eng().statsToSave() }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(said(json.error) || tr('บันทึกไม่สำเร็จ'))
      setDoc({ ...doc, id: target ?? json.id, name, canEdit: true, template: null })
      setDirty(false)
      setDialog(null)
      toast.success(tr('บันทึกโมเดลแล้ว'))
    } catch (e) {
      toast.error(e instanceof Error ? e.message : tr('บันทึกไม่สำเร็จ'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  /** New name, model untouched: a saved one at once on the server, an unsaved one with its first save. */
  const rename = async (name: string) => {
    if (doc.id) {
      if (savingRef.current) return
      savingRef.current = true
      setSaving(true)
      const ok = await renameBuild(doc.id, name)
      savingRef.current = false
      setSaving(false)
      if (!ok) return
    }
    setDoc({ ...doc, name })
    setDialog(null)
  }
  /** A model was renamed from the start page. */
  const renamed = (id: string, name: string) => {
    if (id === doc.id) setDoc({ ...doc, name })
    if (kept?.id === id) keep({ ...kept, name })
  }
  const discard = async (key: Unfinished['key']) => {
    if (key === 'kept') return keep(null)
    await show({ ...newDoc(doc.system), dirty: false, data: { v: 1, s: doc.system, parts: [] } })
  }

  const startNew = (system: PartSystem) => {
    homeOpensMine()
    return swap({ ...newDoc(system), dirty: false, data: { v: 1, s: system, parts: [] } })
  }
  const startImport = (file: File | null) => {
    setDropped(file)
    setDialog('import')
  }
  const openImported = async (system: PartSystem, name: string, parts: PlacedPart[]) => {
    if (!(await swap({ ...newDoc(system), name, dirty: true, data: { v: 1, s: system, parts } }))) return
    setEditedAt(Date.now())
  }
  const openSaved = async (id: string, work = false) => {
    if (id === doc.id && state?.count && !(work && doc.template)) return setView('work') // already on the table, maybe with newer changes
    if (id === kept?.id) return resume.current()
    const build = await fetchBuild(id, work)
    if (build) await swap(build)
  }
  /** One request at a time for the buttons of a template. */
  const ask = async (path: string, body: object = {}) => {
    if (savingRef.current) return null
    savingRef.current = true
    setSaving(true)
    try {
      const res = await authFetch(vexApi(path), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const json = await res.json().catch(() => ({}))
      if (res.ok) return json
      toast.error(said(json.error) || tr('ทำรายการไม่สำเร็จ'))
    } catch {
      toast.error(tr('ทำรายการไม่สำเร็จ เช็คอินเทอร์เน็ตแล้วลองใหม่'))
    } finally {
      savingRef.current = false
      setSaving(false)
    }
    return null
  }
  const copyTemplate = async (id: string) => {
    const made = await ask(`/builds/${id}/copy`)
    if (!made) return
    homeOpensMine()
    const build = await fetchBuild(made.id)
    if (build && (await swap(build))) toast.success(tr('คัดลอกมาไว้ในงานของฉันแล้ว แก้ได้เลย'))
  }
  const review = async (ok: boolean, reason?: string) => {
    if (!doc.id || !(await ask(`/builds/${doc.id}/review`, { ok, reason }))) return
    toast.success(ok ? tr('ขึ้นแม่แบบส่วนกลางแล้ว') : tr('ส่งกลับให้เด็กแล้ว'))
    setDialog(null)
    window.dispatchEvent(new Event('vex-models-changed'))
    goHome()
    await show({ ...newDoc(doc.system), dirty: false, data: { v: 1, s: doc.system, parts: [] } })
  }
  const goHome = () => {
    eng().stopShop()
    eng().stopGuide()
    eng().stopMotion()
    eng().cancel()
    setThumb(eng().snapshot())
    setView('home')
  }

  const quickSave = () => (doc.id && doc.canEdit ? save(doc.name, false) : setDialog('name'))

  const picture = () => {
    const url = engine.current?.picture()
    if (!url) return
    const a = document.createElement('a')
    a.href = url
    a.download = `${doc.name || 'vex-model'}.png`
    a.click()
  }

  const [hand, setHand] = useState(false)
  /** racing with the model on the table; robot undefined = being prepared, null = it cannot drive */
  const [race, setRace] = useState<{ robot?: RaceRobot | null } | null>(null)
  const [step, setStep] = useState<TurnStep>(90)
  // Keyboard, off while a dialog is open or something is typed
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    const eng = engine.current
    const el = e.target as HTMLElement
    if (!eng || race || dialog || view === 'home' || el.closest('input, textarea, [contenteditable], [role="dialog"], [role="alertdialog"], [role="listbox"]')) return
    if (!e.metaKey && !e.ctrlKey && !e.altKey) {
      // motion mode uses A for its first control: there H switches both ways
      if (e.code === 'KeyH') return setHand(state?.motion ? !hand : true)
      if (e.code === 'KeyA' && !state?.motion) return setHand(false)
      if (e.key === '+' || e.key === '=') return eng.zoom(ZOOM_BY)
      if (e.key === '-') return eng.zoom(1 / ZOOM_BY)
      if (e.key === '0') return eng.fit()
    }
    if (state?.guide) {
      const step: Record<string, () => void> = { ArrowLeft: () => eng.stepGuide(-1), ArrowRight: () => eng.stepGuide(1), Home: () => eng.showStep(0), End: () => eng.showStep(state.guide!.total), Escape: () => eng.stopGuide() }
      if (!step[e.code]) return
      e.preventDefault()
      return step[e.code]()
    }
    if (state?.wiring && (e.code === 'Backspace' || e.code === 'Delete')) {
      e.preventDefault()
      return eng.backLine()
    }
    if (state?.motion) {
      if (e.code === 'Escape') eng.stopMotion() // the other keys: motion-bar.tsx
      return
    }
    if (doc.template) return
    if (state?.shop) {
      const run: Record<string, () => void> = { ArrowLeft: () => eng.bench?.nudge(-1), ArrowRight: () => eng.bench?.nudge(1), Enter: () => eng.bench?.apply(), Escape: () => eng.stopShop() }
      if (!run[e.code] || (e.code === 'Enter' && el.closest('button'))) return
      e.preventDefault()
      return run[e.code]()
    }
    const mod = e.metaKey || e.ctrlKey
    const act: Record<string, () => void> = mod
      ? { KeyZ: () => (e.shiftKey ? eng.redo() : eng.undo()), KeyY: () => eng.redo(), KeyS: quickSave, KeyA: () => eng.selectAll(), KeyD: () => eng.carry(true) }
      : {
          KeyR: () => eng.turn(e.shiftKey ? 15 : 90), KeyF: () => eng.tip('x'), KeyG: () => eng.tip('z'), KeyN: () => eng.nextJoint(e.shiftKey ? -1 : 1),
          ArrowLeft: () => eng.spin(-1, e.shiftKey ? 15 : step), ArrowRight: () => eng.spin(1, e.shiftKey ? 15 : step),
          KeyC: () => eng.centre(), KeyX: () => eng.startShop(), BracketLeft: () => eng.slide(-1), BracketRight: () => eng.slide(1), ArrowDown: () => eng.slide(-1), ArrowUp: () => eng.slide(1), KeyM: () => eng.carry(false), KeyD: () => eng.carry(true), KeyJ: () => eng.selectJoined(),
          Delete: () => eng.remove(), Backspace: () => eng.remove(), Enter: () => eng.confirm(),
          Escape: () => (state?.placing || state?.looping || state?.wiring ? eng.cancel() : eng.clearSelection()),
        }
    const run = act[e.code]
    if (!run || (e.code === 'Enter' && el.closest('button'))) return
    e.preventDefault()
    run()
  }
  useEffect(() => {
    const on = (e: KeyboardEvent) => keys.current(e)
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])

  // Hand: a drag slides the view instead of turning it. Space held down does the same for as long as it is held.
  const [space, setSpace] = useState(false)
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.code !== 'Space' || (e.target as HTMLElement).closest('button, a, input, textarea, [contenteditable], [role="dialog"], [role="listbox"]')) return
      e.preventDefault()
      setSpace(true)
    }
    const up = (e: KeyboardEvent) => { if (e.code === 'Space') setSpace(false) }
    const drop = () => setSpace(false)
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', drop)
    return () => {
      window.removeEventListener('keydown', down)
      window.removeEventListener('keyup', up)
      window.removeEventListener('blur', drop)
    }
  }, [])
  useEffect(() => { engine.current?.setHand(hand || space) }, [hand, space, state])

  const take = useCallback((id: string) => {
    ;(document.activeElement as HTMLElement | null)?.blur() // else Enter presses the tile again instead of placing
    engine.current?.take(id)
  }, [])
  const hint = useCallback((id: string) => engine.current?.prefetch(id), [])

  /** a mode that only shows the model */
  const showing = !!state?.guide || !!state?.motion || !!state?.shop
  const bottom = useRef<HTMLDivElement>(null)
  // The guide / motion panel covers part of the view: the camera keeps the model above it
  useLayoutEffect(() => {
    const panel = bottom.current
    if (!showing || !panel) return
    const measure = () => engine.current?.setFoot(panel.offsetHeight)
    measure()
    const watch = new ResizeObserver(measure)
    watch.observe(panel)
    return () => { watch.disconnect(); engine.current?.setFoot(0) }
  }, [showing])
  if (!catalog) return <PageLoading />

  const placing = state?.placing
  const guide = state?.guide
  const motion = state?.motion
  const looping = state?.looping
  const wiring = state?.wiring
  const line = state?.line
  const shop = state?.shop
  const count = state?.count ?? 0
  const selected = state?.selected.length ?? 0
  const label = (ids: string[]) => (ids.length === 1 ? byId.get(ids[0])?.name ?? tr('ชิ้นส่วน') : tr('{0} ชิ้น', ids.length))
  const unfinished: Unfinished[] = []
  if (count && (dirty || !doc.id)) unfinished.push({ key: 'now', id: doc.id, name: doc.name, system: doc.system, count, thumb, at: editedAt, open: () => setView('work') })
  if (kept) unfinished.push({ key: 'kept', id: kept.id, name: kept.name, system: systemOfBuild(kept.data).system, count: kept.data.parts.length, thumb: kept.thumb ?? null, at: kept.at ?? null, open: () => resume.current() })

  const mode: Mode = race ? 'race' : motion ? 'motion' : guide ? 'guide' : 'build'
  const setMode = (to: Mode) => {
    if (to === mode) return
    if (guide) eng().stopGuide()
    if (motion) eng().stopMotion()
    if (to === 'race') {
      setRace({})
      // the first frame of the loading card, then the slow part
      eng().racer().catch(() => null).then((robot) => setRace((r) => r && { robot }))
    }
    if (to === 'motion') void eng().startMotion()
    if (to === 'guide') void eng().startGuide()
  }
  const saved = !!doc.id && !dirty
  /** Another language = the page loads again, and the draft brings the model back. */
  const beforeLanguage = () => {
    if (count && dirty && !readDraft(DRAFT_KEY)) {
      toast.error(tr('บันทึกโมเดลก่อน แล้วค่อยเปลี่ยนภาษา'))
      return false
    }
    if (view === 'work') sessionStorage.setItem(WORKING_KEY, '1')
    return true
  }

  return (
    <div
      className="builder"
      onDragOver={(e) => { if (!student && e.dataTransfer.types.includes('Files')) e.preventDefault() }}
      onDrop={(e) => {
        const file = e.dataTransfer.files[0]
        if (!file || student) return
        e.preventDefault()
        if (!dialog && !showing) startImport(file)
      }}
    >
      <header className="builder-head">
        <Tooltip label={tr('หน้าแรก: เลือกชุด เปิดโมเดล')} box="inline-flex">
          <Button variant="ghost" className="px-3" aria-label={tr('หน้าแรก')} onClick={goHome}><House /><img className="builder-logo" src={PART_SYSTEM_LOGO[doc.system]} alt={PART_SYSTEMS[doc.system]} /></Button>
        </Tooltip>
        <div className="builder-title">
          <Tooltip label={doc.canEdit ? tr('เปลี่ยนชื่อ') : ''} box="inline-flex">
            <Button variant="ghost" className="max-w-full px-2" aria-label={tr('เปลี่ยนชื่อโมเดล {0}', doc.name || tr('โมเดลใหม่'))} onClick={() => setDialog('rename')} disabled={!doc.canEdit || showing || !!doc.template}>
              <span className="truncate font-semibold">{doc.name || tr('โมเดลใหม่')}{dirty && count ? ' *' : ''}</span>{!doc.template && <Pencil className="text-muted-foreground" />}
            </Button>
          </Tooltip>
          {doc.template && <Pill tone={doc.template.state === 'live' ? 'blue' : 'amber'} className="ml-1 hidden shrink-0 self-center sm:inline-flex">{doc.template.state === 'live' ? tr('แม่แบบ') : doc.template.state === 'pending' ? tr('รออนุมัติ') : tr('ยังไม่ผ่าน')}{doc.template.by && ` · ${doc.template.by}`}</Pill>}
        </div>
        <nav className="builder-modes" aria-label={tr('โหมด')}>
          {MODES.filter((m) => m.key !== 'race' || game).map((m) => (
            <Tooltip key={m.key} label={m.tip} box="inline-flex">
              <button type="button" className="builder-mode" data-tone={m.tone} aria-pressed={mode === m.key} aria-label={m.label} onClick={() => setMode(m.key)} disabled={m.key !== 'build' && mode !== m.key && (count < 2 || state?.loading)}>
                {m.key === 'build' && doc.template ? <Eye /> : <m.icon />}<span className="builder-mode-name">{m.key === 'build' && doc.template ? tr('ดู') : m.label}</span>
              </button>
            </Tooltip>
          ))}
        </nav>
        <div className="builder-actions">
          {motion && <Tooltip label={tr('กลับท่าเริ่มต้น')} box="inline-flex"><Button variant="ghost" className="px-3" aria-label={tr('กลับท่าเริ่มต้น')} onClick={() => eng().resetMotion()}><RotateCcw /><span className="hidden lg:inline">{tr('เริ่มใหม่')}</span></Button></Tooltip>}
          {!showing && !doc.template && (
            <Tooltip label={saved ? tr('บันทึกครบแล้ว') : tr('บันทึก (Ctrl+S)')} box="inline-flex">
              <Button className="tone-solid px-3 lg:px-5" data-tone="blue" aria-label={tr('บันทึก')} onClick={quickSave} disabled={!count || saving || saved}>{saved ? <Check /> : <Save />}<span className="hidden lg:inline">{saved ? tr('บันทึกแล้ว') : tr('บันทึก')}</span></Button>
            </Tooltip>
          )}
          <LanguageSwitcher className="max-sm:hidden" before={beforeLanguage} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild><Button variant="ghost" size="icon" aria-label={tr('เมนูเพิ่มเติม')}><Ellipsis /></Button></DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="builder-menu">
              {!showing && <DropdownMenuItem onSelect={() => startNew(doc.system)}><span className="builder-menu-icon" data-tone="green"><FilePlus2 /></span>{tr('เริ่มโมเดลใหม่')}</DropdownMenuItem>}
              {!showing && !doc.template && doc.id && <DropdownMenuItem disabled={!count || saving} onSelect={() => setDialog('name')}><span className="builder-menu-icon" data-tone="blue"><SaveAll /></span>{tr('บันทึกแยกเป็นอีกโมเดล')}</DropdownMenuItem>}
              {!showing && !student && !doc.template && <DropdownMenuItem onSelect={() => startImport(null)}><span className="builder-menu-icon" data-tone="violet"><FileInput /></span>{tr('นำเข้าไฟล์ 3D')}</DropdownMenuItem>}
              <DropdownMenuItem disabled={!count} onSelect={picture}><span className="builder-menu-icon" data-tone="magenta"><Camera /></span>{tr('บันทึกเป็นรูป')}</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </header>

      {race && <GameView catalog={byId} buildId={doc.id} robot={race.robot} name={doc.name || tr('โมเดลใหม่')} who={student?.id ?? 'staff'} onClose={() => setRace(null)} />}

      <div className="builder-main">
        {!showing && !doc.template && view === 'work' && <PartsBar key={round} catalog={catalog} system={doc.system} activeId={placing && !placing.moving && placing.ids.length === 1 ? placing.ids[0] : undefined} startOpen={!count && !placing} onPick={take} onHint={hint} />}
        <div className="builder-stage">
          <div ref={box} className="builder-canvas" data-hand={hand || space} data-placing={!!placing} />
          {count === 0 && !placing && !state?.loading && (
            <div className="builder-empty"><p className="max-w-sm">{tr('เลือกหมวดด้านบน กดชิ้นส่วน แล้วแตะตรงที่จะวาง')}<br />{tr('ชี้ที่รูหรือหมุดของชิ้นอื่น ชิ้นใหม่จะต่อเข้าให้เอง')}</p></div>
          )}

          {state?.wait && (
            <div className="builder-wait" role="status">
              <div className="builder-wait-card">
                <Loading text={WAIT_TEXT[state.wait.for]} />
                {state.wait.for !== 'guide' && <Progress value={Math.round(state.wait.done * 100)} className="builder-wait-bar" aria-label={tr('คืบหน้า')} />}
              </div>
            </div>
          )}

          <div className="builder-side">
            <div className="builder-tools">
              {!showing && !doc.template && <RailTool tone="slate" icon={Undo2} name={tr('ย้อน')} label={tr('ย้อนกลับ (Ctrl+Z)')} onClick={() => eng().undo()} disabled={!state?.canUndo} />}
              {!showing && !doc.template && <RailTool tone="slate" icon={Redo2} name={tr('ทำซ้ำ')} label={tr('ทำซ้ำ (Ctrl+Shift+Z)')} onClick={() => eng().redo()} disabled={!state?.canRedo} />}
              <RailTool tone="orange" icon={Rotate3d} name={tr('หมุน')} on={!hand && !space} label={tr('ลากเพื่อหมุนมุมมอง (A)')} onClick={() => setHand(false)} />
              <RailTool tone="aqua" icon={Hand} name={tr('เลื่อน')} on={hand || space} label={tr('ลากเพื่อเลื่อนมุมมอง (H) หรือกด Space ค้าง')} onClick={() => setHand(true)} />
              <RailTool tone="violet" icon={ListChecks} name={tr('ชิ้นส่วน')} label={tr('ชิ้นส่วนที่ใช้')} onClick={() => { setList(eng().data().parts); setLines(eng().lineLengths()); setDialog('list') }} disabled={!count} />
              {!showing && <RailTool tone="green" icon={Gauge} name={tr('สแตท')} label={tr('ค่าสแตทหุ่น')} on={!!stats} onClick={() => setStats(stats ? null : { of: eng().stats() })} disabled={count < 2 || state?.loading} />}
            </div>
            <div className="builder-tools" aria-label={tr('ซูม')}>
              <RailTool tone="magenta" icon={Focus} name={tr('กึ่งกลาง')} label={selected ? tr('เอาชิ้นที่เลือกมาไว้กลางจอ กดอีกทีซูมเข้าใกล้ (C)') : tr('เอาทั้งโมเดลมาไว้กลางจอ (C)')} onClick={() => eng().centre()} disabled={!count} />
              <Tool side="left" icon={ZoomIn} label={tr('ซูมเข้า (+) หรือหมุนล้อเมาส์')} onClick={() => eng().zoom(ZOOM_BY)} />
              <Tooltip label={tr('ดูทั้งโมเดล (0)')} side="left"><button type="button" className="num builder-zoom" aria-label={tr('ดูทั้งโมเดล')} onClick={() => eng().fit()}>{state?.zoom ?? 100}%</button></Tooltip>
              <Tool side="left" icon={ZoomOut} label={tr('ซูมออก (-) หรือหมุนล้อเมาส์')} onClick={() => eng().zoom(1 / ZOOM_BY)} />
            </div>
          </div>

          {!showing && doc.template && doc.id && (
            <div className="builder-cta">
              {doc.template.state === 'pending' && !student && (
                <>
                  <Button size="lg" variant="outline" className="shadow-lg" onClick={() => setDialog('reason')} disabled={saving}><X /> {tr('ยังไม่ผ่าน')}</Button>
                  <Button size="lg" className="tone-solid shadow-lg" data-tone="green" onClick={() => review(true)} disabled={saving}><Check /> {tr('อนุมัติ')}</Button>
                </>
              )}
              {doc.template.state === 'live' && <Tooltip label={tr('คัดลอกไปไว้ในงานของฉัน แล้วแก้ต่อได้เลย')} box="inline-flex"><Button size="lg" className="shadow-lg" onClick={() => copyTemplate(doc.id!)} disabled={saving}><Blocks /> {tr('ใช้ชิ้นงานนี้')}</Button></Tooltip>}
            </div>
          )}

          {stats && !showing && count > 1 && <StatsPanel stats={stats.of} onClose={() => setStats(null)} onShow={doc.template ? undefined : (uids) => eng().point(uids)} />}

          <div ref={bottom} className="builder-bottom">
            {state?.loading && !state.wait && <p className="builder-hint">{tr('กำลังโหลดชิ้นส่วน...')}</p>}
            {guide && <GuideBar guide={guide} catalog={byId} engine={eng} />}
            {motion && <MotionBar motion={motion} engine={eng} />}
            {shop && <ShopBar shop={shop} name={byId.get(shop.id)?.name ?? tr('ชิ้นส่วน')} engine={eng} />}
            {looping && (
              <div className="builder-bar px-3">
                <span className="py-2 text-base"><span className="font-semibold">{byId.get(looping.id)?.name}</span> {tr('· แตะ{0}{1}', LOOPS[looping.id].kind === 'chain' ? tr('เฟืองโซ่') : tr('รอก'), looping.picked ? tr('ตัวที่สอง') : tr('ตัวแรก'))}</span>
                <Tool icon={X} label={tr('เลิกคล้อง (Esc)')} onClick={() => eng().cancel()} />
              </div>
            )}
            {wiring && (
              <>
                <p className="builder-hint">
                  <span className="font-semibold">{LINES[wiring.id].label}</span>{' · '}
                  {!wiring.from ? tr('แตะช่องเสียบต้นทาง (จุดกลม)') : <>{tr('จาก {0} · แตะช่องปลายทาง หรือแตะผิวชิ้นส่วนที่อยากให้สายพาดผ่าน', wiring.from)}{wiring.via > 0 && tr(' ({0} จุด)', wiring.via)}</>}
                </p>
                <div className="builder-bar">
                  <Tool icon={Undo2} label={tr('ถอยหนึ่งจุด (Backspace)')} onClick={() => eng().backLine()} disabled={!wiring.from} />
                  <Tool icon={X} label={tr('เลิกเดินสาย (Esc)')} onClick={() => eng().cancel()} />
                </div>
              </>
            )}
            {line && (
              <>
                <p className="builder-hint"><span className="font-semibold">{LINES[line.id].label}</span> · {line.from} → {line.to} · {lineText(line)}<br />{tr('ลากสายเพื่ออ้อมไปทางอื่น')}{line.bends > 0 && tr(' · แตะจุดเพื่อเอาจุดนั้นออก')}</p>
                <div className="builder-bar">
                  {line.ports.length > 0 && <FormSelect className="w-44" value={String(line.port)} onValueChange={(v) => eng().setPort(Number(v))} options={line.ports.map((p) => ({ value: String(p.index), label: p.label }))} />}
                  {line.bends > 0 && <Tool icon={Spline} label={tr('ดึงสายกลับให้ตรง')} onClick={() => eng().straighten()} />}
                  <Tool icon={Trash2} label={tr('ถอดสาย (Delete)')} danger onClick={() => eng().remove()} />
                  <Tool icon={X} label={tr('เลิกเลือก (Esc)')} onClick={() => eng().clearSelection()} />
                </div>
              </>
            )}
            {placing && (
              <>
                <p className="builder-hint">
                  <span className="font-semibold">{label(placing.ids)}</span>{' · '}
                  {placing.full ? <span className="font-semibold text-red-600">{tr('สกรูไม่เหลือเกลียวให้ต่อแล้ว')}</span> : placing.blocked ? <span className="font-semibold text-red-600">{tr('ทับกับ {0} วางตรงนี้ไม่ได้', placing.blocked)}</span> : placing.joined ? JOIN_TEXT[placing.joined] : placing.lift ? tr('ลอยสูง {0} มม.', placing.lift) : tr('วางบนพื้น')}
                  {placing.options > 1 && tr(' · จุดต่อ {0}/{1}', placing.pick + 1, placing.options)}
                </p>
                <div className="builder-bar">
                  <Button onClick={() => eng().confirm()} disabled={!!placing.blocked || placing.full}><Check /> {tr('วาง')}</Button>
                  <Turner step={step} onStep={setStep} onTurn={(way) => eng().spin(way, step)} />
                  <Tool icon={FlipVertical2} label={tr('พลิกหน้า-หลัง (F)')} onClick={() => eng().tip('x')} />
                  <Tool icon={FlipHorizontal2} label={tr('พลิกซ้าย-ขวา (G)')} onClick={() => eng().tip('z')} />
                  <Tool icon={SkipForward} label={tr('ใช้รูหรือหมุดถัดไป (N)')} onClick={() => eng().nextJoint(1)} disabled={placing.options < 2} />
                  <Tool icon={ChevronsDown} label={placing.joined ? tr('เลื่อนเข้า (↓)') : tr('ลดลง (↓)')} onClick={() => eng().slide(-1)} disabled={placing.joined ? placing.joined === 'flush' : !placing.lift} />
                  <Tool icon={ChevronsUp} label={placing.joined ? tr('เลื่อนออก (↑)') : tr('ยกขึ้น (↑)')} onClick={() => eng().slide(1)} disabled={placing.joined === 'flush'} />
                  {placing.moving && <Tool icon={Trash2} label={tr('ลบ (Delete)')} danger onClick={() => eng().remove()} />}
                  <Tool icon={X} label={placing.moving ? tr('คืนที่เดิม (Esc)') : tr('เลิกวาง (Esc)')} onClick={() => eng().cancel()} />
                </div>
              </>
            )}
            {!placing && !looping && !wiring && !line && !showing && selected > 0 && (
              <>
                <p className="builder-hint"><span className="font-semibold">{tr('เลือก')} {label(state!.selectedIds)}</span> {tr('· ลากลูกศรเพื่อเลื่อนหรือยกขึ้น')}</p>
                <div className="builder-bar">
                  <Tool icon={Move} label={tr('ย้าย (M)')} onClick={() => eng().carry(false)} />
                  <Turner step={step} onStep={setStep} onTurn={(way) => eng().spin(way, step)} />
                  <Tooltip label={tr('หยิบชิ้นเหมือนกันอีกชิ้นมาวาง (D)')} box="inline-flex"><Button variant="ghost" className="px-3" onClick={() => eng().carry(true)}><Copy /> {tr('ทำสำเนา')}</Button></Tooltip>
                  {state?.canLoop && <Button variant="ghost" className="px-3" onClick={() => eng().startLoop(state.canLoop!)}><Cable /> {LOOPS[state.canLoop].kind === 'chain' ? tr('คล้องโซ่') : tr('คล้องสายพาน')}</Button>}
                  {state?.canShop && <Tooltip label={tr('{0}ชิ้นนี้ (X)', shopLabel(state.canShop))} box="inline-flex"><Button variant="ghost" className="px-3" onClick={() => eng().startShop()}><Scissors /> {shopLabel(state.canShop)}</Button></Tooltip>}
                  <Tool icon={Focus} label={tr('ดูชิ้นนี้กลางจอ กดอีกทีซูมเข้า (C)')} onClick={() => eng().centre()} />
                  <Tool icon={Link2} label={tr('เลือกทุกชิ้นที่ต่อกันอยู่ (J)')} onClick={() => eng().selectJoined()} />
                  <Tool icon={Trash2} label={tr('ลบ (Delete)')} danger onClick={() => eng().remove()} />
                  <Tool icon={X} label={tr('เลิกเลือก (Esc)')} onClick={() => eng().clearSelection()} />
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {view === 'home' && (ready ? (
        <BuilderHome top={top} beforeLanguage={beforeLanguage} unfinished={unfinished} onStart={startNew} onImport={() => startImport(null)} onOpen={openSaved} onCopy={copyTemplate} onRenamed={renamed} onDiscard={discard} onDeleted={(id) => {
          if (id === doc.id) { setDoc({ ...doc, id: null, canEdit: true }); setDirty(true) }
          if (kept?.id === id) keep({ ...kept, id: null, canEdit: true })
        }} />
      ) : <div className="builder-home"><PageLoading /></div>)}

      <NameDialog open={dialog === 'name'} initial={doc.id ? tr('{0} (สำเนา)', doc.name) : doc.name} saving={saving} onClose={() => setDialog(null)} onSave={(name) => save(name, true)} />
      <NameDialog open={dialog === 'rename'} rename initial={doc.name} saving={saving} onClose={() => setDialog(null)} onSave={rename} />
      <ImportDialog open={dialog === 'import'} file={dropped} parts={catalog.parts} model={view === 'work' ? { system: doc.system, count } : null} onClose={() => setDialog(null)} onInsert={(parts) => eng().insert(parts)} onNew={openImported} />
      <PartsListDialog open={dialog === 'list'} parts={list} lines={lines} catalog={byId} onClose={() => setDialog(null)} />
      <ReasonDialog open={dialog === 'reason'} saving={saving} onClose={() => setDialog(null)} onSend={(reason) => review(false, reason)} />
    </div>
  )
}
