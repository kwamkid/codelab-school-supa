'use client'

// 3D builder UI around BuilderEngine: parts panel, toolbars, keyboard, save/open.
// The model being built is kept in localStorage as a draft, so a reload or a stale page never loses it.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import { toast } from 'sonner'
import {
  Camera, Check, ChevronsDown, ChevronsUp, Copy, FilePlus2, FlipHorizontal2, FlipVertical2, FolderOpen, Link2, ListChecks,
  Maximize, Move, Palette, Plus, Redo2, RotateCw, Save, SaveAll, SkipForward, Trash2, Undo2, X, type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useConfirm } from '@/components/ui/confirm-dialog'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { PageLoading } from '@/components/ui/loading'
import { Tooltip } from '@/components/ui/tooltip'
import { authFetch } from '@/lib/auth-fetch'
import { loadCatalog } from '@/lib/vex/part-files'
import type { BuildData, PartsCatalog, PlacedPart } from '@/lib/vex/parts'
import { PartBrowser } from '../parts/part-browser'
import { ColorPicker } from './color-picker'
import { NameDialog, OpenDialog, PartsListDialog } from './dialogs'
import { BuilderEngine, type BuilderState } from './engine'

const DRAFT_KEY = 'vex-builder-draft'
interface Doc {
  id: string | null
  name: string
  canEdit: boolean
}
interface Draft extends Doc {
  data: BuildData
  dirty: boolean
}
const NEW_DOC: Doc = { id: null, name: '', canEdit: true }

function readDraft(): Draft | null {
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null')
    return Array.isArray(d?.data?.parts) ? d : null
  } catch {
    return null
  }
}

function Tool({ icon: Icon, label, onClick, disabled, danger }: { icon: LucideIcon; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Tooltip label={label} box="inline-flex">
      <Button variant="ghost" size="icon" aria-label={label} onClick={onClick} disabled={disabled} className={danger ? 'text-red-600 hover:text-red-700' : undefined}>
        <Icon className="size-5" />
      </Button>
    </Tooltip>
  )
}

const JOIN_TEXT = { peg: 'ต่อด้วยหมุด', axle: 'เสียบเพลา', ring: 'สวมล้อ', flush: 'วางแนบกัน (ยังไม่มีหมุดยึด)' } as const

export default function Builder() {
  const params = useSearchParams()
  const confirm = useConfirm()
  const [catalog, setCatalog] = useState<PartsCatalog | null>(null)
  const byId = useMemo(() => new Map((catalog?.parts ?? []).map((p) => [p.id, p])), [catalog])
  const box = useRef<HTMLDivElement>(null)
  const engine = useRef<BuilderEngine | null>(null)
  const [state, setState] = useState<BuilderState | null>(null)
  const [doc, setDoc] = useState<Doc>(NEW_DOC)
  const [dirty, setDirty] = useState(false)
  const [dialog, setDialog] = useState<'parts' | 'open' | 'name' | 'list' | null>(null)
  const [list, setList] = useState<PlacedPart[]>([])
  const [saving, setSaving] = useState(false)
  const savingRef = useRef(false)
  const revision = state?.revision ?? 0

  useEffect(() => {
    loadCatalog().then(setCatalog).catch((e) => toast.error(e.message))
  }, [])

  const openBuild = useCallback(async (id: string) => {
    const res = await authFetch(`/api/admin/vex/builds/${id}`)
    const json = await res.json().catch(() => ({}))
    if (!res.ok) {
      toast.error(json.error || 'เปิดโมเดลไม่สำเร็จ')
      return
    }
    if (!(await engine.current?.open(json.build.data))) return
    setDoc({ id, name: json.build.name, canEdit: json.build.canEdit })
    setDirty(false)
  }, [])

  // Engine + what to start with: ?id= (unless its draft is newer) → draft → empty; then ?part= in hand
  const startId = params.get('id')
  const startPart = params.get('part')
  const start = useRef({ startId, startPart })
  useEffect(() => {
    if (!catalog || !box.current) return
    const eng = new BuilderEngine(box.current, byId, setState, (m) => toast.error(m))
    engine.current = eng
    ;(async () => {
      const draft = readDraft()
      const { startId: id, startPart: part } = start.current
      if (id && !(draft?.id === id && draft.dirty) && !(draft?.dirty && draft.data.parts.length)) await openBuild(id)
      else if (draft?.data.parts.length && (await eng.open(draft.data))) {
        setDoc({ id: draft.id, name: draft.name, canEdit: draft.canEdit })
        setDirty(draft.dirty)
        if (id && draft.id !== id) {
          toast.info('ยังมีโมเดลที่ไม่ได้บันทึกค้างอยู่', { duration: 15_000, action: { label: 'ทิ้งแล้วเปิดจากลิงก์', onClick: () => openBuild(id) } })
        }
      }
      if (part && engine.current === eng) await eng.take(part)
    })()
    return () => {
      eng.dispose()
      if (engine.current === eng) engine.current = null
    }
  }, [catalog, byId, openBuild])

  // Every change → unsaved
  useEffect(() => {
    if (revision) setDirty(true)
  }, [revision])
  useEffect(() => {
    const eng = engine.current
    if (!eng || !state || state.loading) return
    const draft: Draft = { ...doc, dirty, data: eng.data() }
    try {
      if (draft.data.parts.length || draft.id) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft))
      else if (revision) localStorage.removeItem(DRAFT_KEY)
    } catch {
      /* storage full or blocked: the model still works, it just has no draft */
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- state changes on every pointer move; only these matter
  }, [revision, dirty, doc])

  const save = async (name: string, asNew: boolean) => {
    const eng = engine.current
    if (!eng || savingRef.current) return
    savingRef.current = true
    setSaving(true)
    try {
      const target = asNew ? null : doc.id
      const res = await authFetch(target ? `/api/admin/vex/builds/${target}` : '/api/admin/vex/builds', {
        method: target ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, data: eng.data() }),
      })
      const json = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(json.error || 'บันทึกไม่สำเร็จ')
      setDoc({ id: target ?? json.id, name, canEdit: true })
      setDirty(false)
      setDialog(null)
      toast.success('บันทึกโมเดลแล้ว')
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'บันทึกไม่สำเร็จ')
    } finally {
      savingRef.current = false
      setSaving(false)
    }
  }

  const leaveOk = async () =>
    !dirty || !state?.count || confirm({ title: 'โมเดลนี้ยังไม่ได้บันทึก', description: 'ถ้าทำต่อ ส่วนที่ยังไม่บันทึกจะหายไป', confirmText: 'ทิ้งแล้วทำต่อ', destructive: true })

  /** Blank model at once, without saving or asking; the toast brings the old one back. */
  const startNew = async () => {
    const eng = engine.current
    if (!eng) return
    const left = { doc, data: eng.data() }
    const unsaved = dirty && left.data.parts.length > 0
    if (!(await eng.open({ v: 1, parts: [] }))) return
    setDoc(NEW_DOC)
    setDirty(false)
    localStorage.removeItem(DRAFT_KEY)
    if (!unsaved) return
    toast('เริ่มโมเดลใหม่แล้ว อันเดิมไม่ได้บันทึก', {
      duration: 15_000,
      action: {
        label: 'เอาอันเดิมกลับมา',
        onClick: async () => {
          if (!(await engine.current?.open(left.data))) return
          setDoc(left.doc)
          setDirty(true)
        },
      },
    })
  }

  const openSaved = async (id: string) => {
    if (!(await leaveOk())) return
    setDialog(null)
    await openBuild(id)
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

  // Keyboard, off while a dialog is open or something is typed
  const keys = useRef<(e: KeyboardEvent) => void>(() => {})
  keys.current = (e) => {
    const eng = engine.current
    const el = e.target as HTMLElement
    if (!eng || dialog || el.closest('input, textarea, [contenteditable], [role="dialog"], [role="alertdialog"], [role="listbox"]')) return
    const mod = e.metaKey || e.ctrlKey
    const act: Record<string, () => void> = mod
      ? { KeyZ: () => (e.shiftKey ? eng.redo() : eng.undo()), KeyY: () => eng.redo(), KeyS: quickSave, KeyA: () => eng.selectAll(), KeyD: () => eng.carry(true) }
      : {
          KeyR: () => eng.turn(e.shiftKey ? 15 : 90), KeyF: () => eng.tip('x'), KeyG: () => eng.tip('z'), KeyN: () => eng.nextJoint(e.shiftKey ? -1 : 1),
          BracketLeft: () => eng.slide(-1), BracketRight: () => eng.slide(1), KeyM: () => eng.carry(false), KeyD: () => eng.carry(true), KeyJ: () => eng.selectJoined(),
          Delete: () => eng.remove(), Backspace: () => eng.remove(), Enter: () => eng.confirm(),
          Escape: () => (state?.placing ? eng.cancel() : eng.clearSelection()),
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

  if (!catalog) return <PageLoading />

  const eng = () => engine.current!
  const placing = state?.placing
  const selected = state?.selected.length ?? 0
  const label = (ids: string[]) => (ids.length === 1 ? byId.get(ids[0])?.name ?? 'ชิ้นส่วน' : `${ids.length} ชิ้น`)
  const take = (id: string) => {
    setDialog(null)
    ;(document.activeElement as HTMLElement | null)?.blur() // else Enter presses the tile again instead of placing
    eng().take(id)
  }

  return (
    <div className="builder">
      <aside className="builder-side" aria-label="ชิ้นส่วน">
        <PartBrowser catalog={catalog} compact initialSystem="iq" activeId={placing && !placing.moving && placing.ids.length === 1 ? placing.ids[0] : undefined} onPick={(p) => take(p.id)} />
      </aside>

      <div className="builder-main">
        <div ref={box} className="builder-canvas" data-placing={!!placing} />
        {state?.count === 0 && !placing && !state.loading && (
          <div className="builder-empty"><p className="max-w-sm">เลือกชิ้นส่วน แล้วแตะตรงที่จะวาง<br />ชี้ที่รูหรือหมุดของชิ้นอื่น ชิ้นใหม่จะต่อเข้าให้เอง</p></div>
        )}

        <div className="builder-top">
          <div className="builder-bar">
            <span className="builder-title">{doc.name || 'โมเดลใหม่'}{dirty && state?.count ? ' *' : ''}</span>
            <Tool icon={Save} label="บันทึก (Ctrl+S)" onClick={quickSave} disabled={!state?.count || saving} />
            {doc.id && <Tool icon={SaveAll} label="บันทึกเป็นโมเดลใหม่" onClick={() => setDialog('name')} disabled={!state?.count || saving} />}
            <Tool icon={FolderOpen} label="เปิดโมเดล" onClick={() => setDialog('open')} />
            <Tooltip label="เริ่มโมเดลเปล่า ไม่บันทึกอันเดิม" box="inline-flex">
              <Button variant="ghost" className="px-3" onClick={startNew}><FilePlus2 /> ใหม่</Button>
            </Tooltip>
          </div>
          <div className="builder-bar">
            <Tool icon={Undo2} label="ย้อนกลับ (Ctrl+Z)" onClick={() => eng().undo()} disabled={!state?.canUndo} />
            <Tool icon={Redo2} label="ทำซ้ำ (Ctrl+Shift+Z)" onClick={() => eng().redo()} disabled={!state?.canRedo} />
            <Tool icon={Maximize} label="ดูทั้งโมเดล" onClick={() => eng().fit()} />
            <Tool icon={ListChecks} label="ชิ้นส่วนที่ใช้" onClick={() => { setList(eng().data().parts); setDialog('list') }} disabled={!state?.count} />
            <Tool icon={Camera} label="บันทึกเป็นรูป" onClick={picture} disabled={!state?.count} />
          </div>
        </div>

        <div className="builder-bottom">
          {state?.loading && <p className="builder-hint">กำลังโหลดชิ้นส่วน...</p>}
          {placing && (
            <>
              <p className="builder-hint">
                <span className="font-semibold">{label(placing.ids)}</span>{' · '}
                {!placing.ready ? 'แตะตรงที่จะวางชิ้นต่อไป' : placing.joined ? JOIN_TEXT[placing.joined] : 'วางบนพื้น'}
                {placing.ready && placing.options > 1 && ` · จุดต่อ ${placing.pick + 1}/${placing.options}`}
              </p>
              <div className="builder-bar">
                <Button onClick={() => eng().confirm()} disabled={!placing.ready}><Check /> วาง</Button>
                <Tool icon={RotateCw} label="หมุน 90° (R) · ทีละ 15° (Shift+R)" onClick={() => eng().turn(90)} />
                <Tool icon={FlipVertical2} label="พลิกหน้า-หลัง (F)" onClick={() => eng().tip('x')} />
                <Tool icon={FlipHorizontal2} label="พลิกซ้าย-ขวา (G)" onClick={() => eng().tip('z')} />
                <Tool icon={SkipForward} label="ใช้รูหรือหมุดถัดไป (N)" onClick={() => eng().nextJoint(1)} disabled={placing.options < 2} />
                <Tool icon={ChevronsDown} label="เลื่อนเข้า ( [ )" onClick={() => eng().slide(-1)} disabled={!placing.joined || placing.joined === 'flush'} />
                <Tool icon={ChevronsUp} label="เลื่อนออก ( ] )" onClick={() => eng().slide(1)} disabled={!placing.joined || placing.joined === 'flush'} />
                <ColorPicker icon={Palette} value={state.color} disabled={!state.canPaint} onPick={(c) => eng().paint(c)} />
                {placing.moving && <Tool icon={Trash2} label="ลบ (Delete)" danger onClick={() => eng().remove()} />}
                <Tool icon={X} label={placing.moving ? 'คืนที่เดิม (Esc)' : 'เลิกวาง (Esc)'} onClick={() => eng().cancel()} />
              </div>
            </>
          )}
          {!placing && selected > 0 && (
            <>
              <p className="builder-hint"><span className="font-semibold">เลือก {label(state!.selectedIds)}</span></p>
              <div className="builder-bar">
                <Tool icon={Move} label="ย้าย (M)" onClick={() => eng().carry(false)} />
                <Tool icon={RotateCw} label="หมุน 90° (R)" onClick={() => eng().turn(90)} />
                <ColorPicker icon={Palette} value={state!.color} disabled={!state!.canPaint} onPick={(c) => eng().paint(c)} />
                <Tool icon={Copy} label="ทำสำเนา (D)" onClick={() => eng().carry(true)} />
                <Tool icon={Link2} label="เลือกทุกชิ้นที่ต่อกันอยู่ (J)" onClick={() => eng().selectJoined()} />
                <Tool icon={Trash2} label="ลบ (Delete)" danger onClick={() => eng().remove()} />
                <Tool icon={X} label="เลิกเลือก (Esc)" onClick={() => eng().clearSelection()} />
              </div>
            </>
          )}
          <Button className="pointer-events-auto shadow-lg lg:hidden" variant={placing || selected ? 'secondary' : 'default'} onClick={() => setDialog('parts')}><Plus /> เลือกชิ้นส่วน</Button>
        </div>
      </div>

      <Dialog open={dialog === 'parts'} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent className="flex h-[85vh] flex-col gap-3 overflow-hidden">
          <DialogHeader><DialogTitle>เลือกชิ้นส่วน</DialogTitle></DialogHeader>
          <PartBrowser catalog={catalog} compact initialSystem="iq" onPick={(p) => take(p.id)} />
        </DialogContent>
      </Dialog>
      <NameDialog open={dialog === 'name'} initial={doc.id ? `${doc.name} (สำเนา)` : doc.name} saving={saving} onClose={() => setDialog(null)} onSave={(name) => save(name, true)} />
      <OpenDialog open={dialog === 'open'} onClose={() => setDialog(null)} onOpen={openSaved} onDeleted={(id) => { if (id === doc.id) { setDoc({ ...doc, id: null, canEdit: true }); setDirty(true) } }} />
      <PartsListDialog open={dialog === 'list'} parts={list} catalog={byId} onClose={() => setDialog(null)} />
    </div>
  )
}
