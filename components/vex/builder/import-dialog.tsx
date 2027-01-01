'use client'

// "Import a 3D file" of the builder: read → show what was recognised → add to this model or open as a new one.
// Knows nothing about the 3D view: it hands over placed parts.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FileBox, FilePlus2, ListPlus, Upload } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { FormSelect } from '@/components/ui/form-select'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Switch } from '@/components/ui/switch'
import { formatNumber } from '@/lib/format'
import type { Recognised } from '@/lib/vex/import-file'
import { MAX_BUILD_PARTS, PART_SYSTEMS, USABLE_IN, type PartSystem, type PlacedPart, type VexPart } from '@/lib/vex/parts'
import { tr } from '@/lib/i18n'
import { PartRows } from './dialogs'

export const CAD_ACCEPT = '.step,.stp,.iges,.igs,.brep,.stl,.obj,.3mf,.glb'
const MAX_OWN = 60
const UNITS = [{ value: '1', label: tr('มิลลิเมตร') }, { value: '10', label: tr('เซนติเมตร') }, { value: '25.4', label: tr('นิ้ว') }, { value: '1000', label: tr('เมตร') }]
const SETS = (Object.keys(PART_SYSTEMS) as PartSystem[]).map((value) => ({ value, label: PART_SYSTEMS[value] }))

interface ImportDialogProps {
  open: boolean
  /** a file dropped on the page: read at once */
  file: File | null
  parts: VexPart[]
  /** the model on the table; null on the start page */
  model: { system: PartSystem; count: number } | null
  onClose: () => void
  onInsert: (parts: PlacedPart[]) => void
  onNew: (system: PartSystem, name: string, parts: PlacedPart[]) => void
}

export function ImportDialog({ open, file: dropped, parts, model, onClose, onInsert, onNew }: ImportDialogProps) {
  const [busy, setBusy] = useState<{ text: string; share?: number } | null>(null)
  const [error, setError] = useState('')
  const [result, setResult] = useState<Recognised | null>(null)
  const [withOwn, setWithOwn] = useState(true)
  const [system, setSystem] = useState<PartSystem>('iq')
  const [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  /** closing or picking another file drops what is still running */
  const turn = useRef(0)
  const ctx = useRef({ parts, model })
  ctx.current = { parts, model }

  const run = useCallback(async (work: (tell: (text: string, share?: number) => void) => Promise<void>) => {
    const mine = ++turn.current
    const live = () => mine === turn.current
    setError('')
    try {
      await work((text, share) => live() && setBusy({ text, share }))
    } catch (e) {
      if (live()) setError(e instanceof Error ? e.message : tr('เปิดไฟล์ไม่สำเร็จ'))
    } finally {
      if (live()) setBusy(null)
    }
  }, [])

  const look = useCallback((source: File | Recognised['file'], unit = 1) => run(async (tell) => {
    const mine = turn.current
    tell(tr('กำลังอ่านไฟล์ ไฟล์ใหญ่อาจใช้เวลาเป็นนาที'))
    const { readCad, recognise } = await import('@/lib/vex/import-file')
    const cad = source instanceof File ? await readCad(source, tell) : source
    if (mine !== turn.current) return
    const { parts: all, model: m } = ctx.current
    const found = await recognise(cad, all, { prefer: m?.system, unit, tell })
    if (mine !== turn.current) return
    setResult(found)
    setSystem(found.found.length ? found.system : m?.system ?? 'iq')
  }), [run])

  useEffect(() => {
    if (!open) return
    setResult(null)
    setError('')
    setBusy(null)
    setWithOwn(true)
    if (dropped) look(dropped)
    return () => { turn.current++ }
  }, [open, dropped, look])

  const rows = useMemo(() => {
    const n = new Map<VexPart, number>()
    result?.found.forEach(({ part }) => n.set(part, (n.get(part) ?? 0) + 1))
    return Array.from(n, ([part, count]) => ({ part, count })).sort((a, b) => b.count - a.count)
  }, [result])
  const own = result?.own ?? []
  const total = (result?.found.length ?? 0) + (withOwn ? own.slice(0, MAX_OWN).reduce((s, o) => s + o.copies.length, 0) : 0)
  const wrongSet = !!model && !!result?.found.length && !USABLE_IN[model.system].includes(result.system)
  const tooMany = total > MAX_BUILD_PARTS ? 'new' : model && total + model.count > MAX_BUILD_PARTS ? 'insert' : null

  const finish = (into: 'model' | 'new') => result && run(async (tell) => {
    const mine = turn.current
    tell(tr('กำลังวางชิ้นส่วน'))
    const { toParts } = await import('@/lib/vex/import-file')
    const target = into === 'model' ? model!.system : result.found.length ? result.system : system
    const placed = await toParts(result, { system: target, withOwn, tell })
    if (mine !== turn.current) return
    if (into === 'model') onInsert(placed)
    else onNew(target, result.file.name, placed)
    onClose()
  })

  const pick = (list: FileList | null) => {
    const f = list?.[0]
    if (!f) return
    setResult(null)
    look(f)
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{tr('นำเข้าไฟล์ 3D')}</DialogTitle>
          <DialogDescription className="text-base">{result ? result.file.name : tr('ชิ้น VEX ที่ตรงกับในคลังจะกลายเป็นชิ้นจริง ต่อและถอดได้')}</DialogDescription>
        </DialogHeader>
        <input ref={input} type="file" accept={CAD_ACCEPT} className="hidden" onChange={(e) => { pick(e.target.files); e.target.value = '' }} />

        {!busy && !result && (
          <button
            type="button"
            className="press-flat file-drop"
            data-over={over}
            onClick={() => input.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setOver(true) }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); pick(e.dataTransfer.files) }}
          >
            <Upload className="size-8" />
            <span className="font-semibold text-foreground">{tr('เลือกไฟล์ หรือลากมาวาง')}</span>
            <span>{tr('STEP, IGES, STL, OBJ, 3MF, GLB ไม่เกิน 200 MB')}</span>
            <span>{tr('Onshape และ Fusion: ส่งออกเป็น STEP จะแม่นที่สุด')}</span>
          </button>
        )}
        {error && <p role="alert" className="text-base text-red-600">{error}</p>}
        {busy && (
          <div className="space-y-3 py-6" role="status">
            <p className="text-base">{busy.text}</p>
            <Progress value={(busy.share ?? 0) * 100} className={busy.share === undefined ? 'animate-pulse' : undefined} />
          </div>
        )}

        {!busy && result && (
          <div className="space-y-5">
            {result.file.unitless && (
              <div className="space-y-2">
                <Label>{tr('หน่วยในไฟล์')}</Label>
                <FormSelect value={String(result.unit)} onValueChange={(v) => look(result.file, Number(v))} options={UNITS} />
              </div>
            )}
            {rows.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-base font-semibold">{tr('ตรงกับในคลัง {0} ชิ้น จาก {1} แบบ', formatNumber(result.found.length), formatNumber(rows.length))}</h3>
                <PartRows rows={rows} />
              </section>
            )}
            {own.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-base font-semibold">{tr('ไม่มีในคลัง {0} แบบ', formatNumber(own.length))}</h3>
                <label className="flex items-center gap-3 text-base">
                  <Switch checked={withOwn} onCheckedChange={setWithOwn} />
                  {tr('เอามาด้วย และเก็บไว้ในหมวด “ชิ้นของเรา”')}
                </label>
                {withOwn && own.length > MAX_OWN && <p className="text-base text-muted-foreground">{tr('เก็บได้ครั้งละ {0} แบบ จะเอาชิ้นใหญ่ที่สุดก่อน', MAX_OWN)}</p>}
                <ul className="space-y-1">
                  {own.slice(0, withOwn ? MAX_OWN : own.length).map((o, i) => (
                    <li key={i} className="flex items-baseline gap-3 text-base">
                      <FileBox className="size-4 shrink-0 self-center text-muted-foreground" />
                      <span className="min-w-0 flex-1 truncate">{o.name || tr('ไม่มีชื่อ')}</span>
                      <span className="num shrink-0 text-muted-foreground">{o.size.map((v) => formatNumber(Math.round(v))).join(' × ')} {tr('มม.')}</span>
                      <span className="num shrink-0 font-semibold">×{o.copies.length}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {!rows.length && (
              <div className="space-y-2">
                <Label>{tr('ถ้าเปิดเป็นโมเดลใหม่ ใช้กับชุด')}</Label>
                <FormSelect value={system} onValueChange={(v) => setSystem(v as PartSystem)} options={SETS} />
              </div>
            )}
            {wrongSet && <p className="text-base text-muted-foreground">{tr('ไฟล์นี้เป็นชิ้นส่วน {0} แทรกในโมเดล {1} ไม่ได้', PART_SYSTEMS[result.system], PART_SYSTEMS[model!.system])}</p>}
            {tooMany && <p className="text-base text-red-600">{tr('มี {0} ชิ้น โมเดลหนึ่งมีได้ไม่เกิน {1} ชิ้น', formatNumber(total), formatNumber(MAX_BUILD_PARTS))}</p>}
          </div>
        )}
        {!busy && result && (
          <DialogFooter>
            <Button variant={model ? 'outline' : 'default'} disabled={!total || tooMany === 'new'} onClick={() => finish('new')}><FilePlus2 /> {tr('เปิดเป็นโมเดลใหม่')}</Button>
            {model && <Button disabled={!total || wrongSet || !!tooMany} onClick={() => finish('model')}><ListPlus /> {tr('แทรกในโมเดลนี้')}</Button>}
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  )
}
