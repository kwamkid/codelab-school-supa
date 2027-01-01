'use client'

// Panel of the bench (workshop.ts): cut, bend or resize the one selected part.
// Folding is done on the part itself (bend-joint.ts); the panel shows the angle and takes exact figures.

import { useState } from 'react'
import { ArrowUpDown, ChevronLeft, ChevronRight, CornerDownRight, Link2, Link2Off, Minus, Plus, RefreshCw, Rotate3d, Ruler, Scissors, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NumberInput } from '@/components/ui/number-input'
import { Tooltip } from '@/components/ui/tooltip'

import type { BuilderEngine } from './engine'
import { NOTCH_FROM } from '@/lib/vex/shape-mods'
import { tr } from '@/lib/i18n'
import type { ShopState, ShopTool } from './workshop'

const TOOLS: Record<ShopTool, { label: string; icon: typeof Scissors; tone: string; done: string; hint: string }> = {
  cut: { label: tr('ตัด'), icon: Scissors, tone: 'red', done: tr('ตัดเลย'), hint: tr('แตะหรือลากบนชิ้น เพื่อเลือกจุดตัด') },
  bend: { label: tr('งอ'), icon: CornerDownRight, tone: 'blue', done: tr('ใช้มุมนี้'), hint: tr('แตะตรงที่จะงอ แล้วดึงปลายขึ้นหรือลง') },
  size: { label: tr('ขนาด'), icon: Ruler, tone: 'violet', done: tr('ใช้ขนาดนี้'), hint: tr('พิมพ์ขนาดที่อยากได้') },
}
/** Name of the button that opens the bench, for the tools a part has. */
export const shopLabel = (tools: ShopTool[]) => tools.filter((t) => t !== 'size' || tools.length === 1).map((t) => (t === 'size' ? tr('ปรับขนาด') : TOOLS[t].label)).join(' / ')
const ANGLES = [15, 30, 45, 90, 135]
/** shaft lengths VEX sells, inch */
const SHAFTS = [2, 3, 4, 6, 8, 12, 18, 24]
const mm = (v: number) => String(Math.round(v * 10) / 10)

/** The fold from the side: the half that stays, the half that moves, and the angle between. */
function FoldDial({ deg }: { deg: number }) {
  const at = (d: number, r: number) => `${(r * Math.cos((d * Math.PI) / 180)).toFixed(2)} ${(-r * Math.sin((d * Math.PI) / 180)).toFixed(2)}`
  return (
    <svg viewBox="-34 -32 68 64" className="fold-dial" aria-hidden>
      <path className="fold-dial-swing" d={`M ${at(-135, 27)} A 27 27 0 1 0 ${at(135, 27)}`} />
      {deg !== 0 && <path className="fold-dial-fill" d={`M 0 0 L ${at(0, 21)} A 21 21 0 0 ${deg > 0 ? 0 : 1} ${at(deg, 21)} Z`} />}
      <path className="fold-dial-still" d="M -28 0 L 0 0" />
      <path className="fold-dial-moves" d={`M 0 0 L ${at(deg, 27)}`} />
      <circle className="fold-dial-pin" r="4.5" />
    </svg>
  )
}

export function ShopBar({ shop, name, engine }: { shop: ShopState; name: string; engine: () => BuilderEngine }) {
  const [ratio, setRatio] = useState(true)
  const bench = () => engine().bench
  const { tool, busy } = shop
  const now = TOOLS[tool]
  const sign = shop.deg < 0 ? -1 : 1
  const turn = (by: number) => bench()?.setDeg(Math.round((shop.deg + by) / 5) * 5)
  return (
    <div className="shop-card" data-tone={now.tone} aria-busy={busy}>
      <div className="shop-head">
        {shop.tools.length > 1 && (
          <div className="shop-tools">
            {shop.tools.map((t) => {
              const { label, icon: Icon, tone } = TOOLS[t]
              return <Button key={t} variant="ghost" className="shop-tool px-2 sm:px-3" data-tone={tone} aria-pressed={t === tool} onClick={() => bench()?.setTool(t)} disabled={busy}><Icon /> {label}</Button>
            })}
          </div>
        )}
        <p className="shop-name"><span className="font-semibold text-foreground">{name}</span><br />{shop.notched ? tr('งอเกิน {0}° บากขอบตรงจุดงอให้แล้ว', NOTCH_FROM) : now.hint}</p>
        <Tooltip label={tr('เลิก (Esc)')}><Button variant="ghost" size="icon" aria-label={tr('เลิกตัดหรืองอ')} onClick={() => engine().stopShop()} disabled={busy}><X /></Button></Tooltip>
      </div>

      {tool === 'bend' && (
        <div className="shop-fold">
          <FoldDial deg={shop.deg} />
          <div className="shop-fold-set">
            <div className="shop-row">
              <Tooltip label={tr('ลง 5°')}><Button variant="outline" size="icon" aria-label={tr('งอลง 5 องศา')} onClick={() => turn(-5)} disabled={busy || shop.deg <= -shop.maxDeg}><Minus /></Button></Tooltip>
              <NumberInput className="w-20 font-bold" aria-label={tr('องศา')} value={Math.abs(shop.deg)} min={0} max={shop.maxDeg} suffix="°" onValueChange={(v) => v !== null && v !== Math.abs(shop.deg) && bench()?.setDeg(v * sign)} disabled={busy} />
              <Tooltip label={tr('ขึ้น 5°')}><Button variant="outline" size="icon" aria-label={tr('งอขึ้น 5 องศา')} onClick={() => turn(5)} disabled={busy || shop.deg >= shop.maxDeg}><Plus /></Button></Tooltip>
              <Button variant="ghost" className="shop-side px-2 sm:px-3" aria-label={tr('งอกลับทาง')} onClick={() => bench()?.setDeg(-shop.deg)} disabled={busy || !shop.deg}><ArrowUpDown /> <span>{tr('กลับทาง')}</span></Button>
              {shop.ways > 1 && <Button variant="ghost" className="shop-side px-2 sm:px-3" aria-label={tr('งออีกด้าน')} onClick={() => bench()?.turnWay()} disabled={busy}><RefreshCw /> <span>{tr('อีกด้าน')}</span></Button>}
            </div>
            <div className="shop-row">
              {ANGLES.filter((a) => a <= shop.maxDeg).map((a) => <Button key={a} variant="ghost" className="shop-chip px-1.5 sm:px-3" aria-pressed={Math.abs(shop.deg) === a} onClick={() => bench()?.setDeg(a * sign)} disabled={busy}>{a}°</Button>)}
            </div>
          </div>
        </div>
      )}

      {tool !== 'size' && (
        <div className="shop-place">
          <Tooltip label={tr('เลื่อนจุด (←)')}><Button variant="outline" size="icon" aria-label={tr('เลื่อนจุดไปทางซ้าย')} onClick={() => bench()?.nudge(-1)} disabled={busy}><ChevronLeft /></Button></Tooltip>
          <NumberInput className="w-28" aria-label={tr('ระยะจากปลาย')} value={shop.at} decimals={1} suffix={tr('มม.')} onValueChange={(v) => v !== null && v !== shop.at && bench()?.setAt(v)} disabled={busy} />
          <svg className="shop-ruler" viewBox={`0 0 ${shop.length} 10`} preserveAspectRatio="none" aria-hidden>
            <rect className="shop-ruler-a" width={shop.at} height="10" />
            <rect className="shop-ruler-b" x={shop.at} width={Math.max(0, shop.length - shop.at)} height="10" />
          </svg>
          <span className="shop-rest">{mm(shop.length - shop.at)} {tr('มม.')}</span>
          <Tooltip label={tr('เลื่อนจุด (→)')}><Button variant="outline" size="icon" aria-label={tr('เลื่อนจุดไปทางขวา')} onClick={() => bench()?.nudge(1)} disabled={busy}><ChevronRight /></Button></Tooltip>
          {tool === 'cut' && shop.ways > 1 && <Tooltip label={tr('ตัดอีกแนว')}><Button variant="ghost" size="icon" aria-label={tr('ตัดอีกแนว')} onClick={() => bench()?.turnWay()} disabled={busy}><Rotate3d /></Button></Tooltip>}
        </div>
      )}

      {tool === 'size' && (
        <div className="shop-row">
          {shop.size.map((v, i) => (
            <NumberInput key={i} className="w-36" aria-label={shop.size.length > 1 ? tr('ขนาดด้าน {0}', 'XYZ'[i]) : tr('ความยาว')} prefix={shop.size.length > 1 ? 'XYZ'[i] : tr('ยาว')} value={v} decimals={1} suffix={tr('มม.')} onValueChange={(n) => n && n !== v && bench()?.setSize(i, n, ratio)} disabled={busy} />
          ))}
          {shop.size.length > 1
            ? <Button variant="ghost" className="shop-chip px-1.5 sm:px-3" aria-pressed={ratio} onClick={() => setRatio(!ratio)} disabled={busy}>{ratio ? <Link2 /> : <Link2Off />} {tr('คงสัดส่วน')}</Button>
            : SHAFTS.filter((n) => shop.max && n * 25.4 <= shop.max + 0.1).map((n) => <Button key={n} variant="ghost" className="shop-chip px-1.5 sm:px-3" aria-pressed={Math.abs(shop.size[0] - n * 25.4) < 0.1} onClick={() => bench()?.setSize(0, n * 25.4, false)} disabled={busy}>{n} {tr('นิ้ว')}</Button>)}
        </div>
      )}

      <Button size="lg" className="tone-solid w-full" onClick={() => bench()?.apply()} disabled={busy || (tool !== 'cut' && !shop.changed)}>
        {tool === 'bend' && !shop.changed ? <><ArrowUpDown /> {tr('ดึงปลายขึ้นหรือลงก่อน')}</> : <><now.icon /> {now.done}{tool === 'bend' && ` ${Math.abs(shop.deg)}°`}</>}
      </Button>
    </div>
  )
}
