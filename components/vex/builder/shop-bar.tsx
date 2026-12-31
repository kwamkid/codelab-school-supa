'use client'

// Panel of the bench (workshop.ts): cut, bend or resize the one selected part.

import { useState } from 'react'
import { ChevronLeft, ChevronRight, CornerDownRight, FlipVertical2, Link2, Link2Off, Rotate3d, Ruler, Scissors, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { NumberInput } from '@/components/ui/number-input'
import { Tooltip } from '@/components/ui/tooltip'

import type { BuilderEngine } from './engine'
import type { ShopState, ShopTool } from './workshop'

const TOOLS: Record<ShopTool, { label: string; icon: typeof Scissors }> = {
  cut: { label: 'ตัด', icon: Scissors },
  bend: { label: 'งอ', icon: CornerDownRight },
  size: { label: 'ขนาด', icon: Ruler },
}
const ANGLES = [15, 30, 45, 90, 135]
/** shaft lengths VEX sells, inch */
const SHAFTS = [2, 3, 4, 6, 8, 12, 18, 24]
const mm = (v: number) => String(Math.round(v * 10) / 10)

export function ShopBar({ shop, name, engine }: { shop: ShopState; name: string; engine: () => BuilderEngine }) {
  const [ratio, setRatio] = useState(true)
  const bench = () => engine().bench
  const { tool, busy } = shop
  const sign = shop.deg < 0 ? -1 : 1
  return (
    <div className="shop-card" aria-busy={busy}>
      <div className="shop-head">
        <div className="shop-tools">
          {shop.tools.map((t) => {
            const { label, icon: Icon } = TOOLS[t]
            return <Button key={t} variant="ghost" className="shop-tool" aria-pressed={t === tool} onClick={() => bench()?.setTool(t)} disabled={busy}><Icon /> {label}</Button>
          })}
        </div>
        <Tooltip label="เลิก (Esc)"><Button variant="ghost" size="icon" aria-label="เลิกตัดหรืองอ" onClick={() => engine().stopShop()} disabled={busy}><X /></Button></Tooltip>
      </div>
      <p className="shop-name">{name}</p>

      {tool !== 'size' && (
        <div className="shop-row">
          <Tooltip label="เลื่อนเส้น (←)"><Button variant="outline" size="icon" aria-label="เลื่อนเส้นไปทางซ้าย" onClick={() => bench()?.nudge(-1)} disabled={busy}><ChevronLeft /></Button></Tooltip>
          <NumberInput className="w-36" aria-label="ระยะจากปลาย" value={shop.at} decimals={1} suffix="มม." onValueChange={(v) => v !== null && v !== shop.at && bench()?.setAt(v)} disabled={busy} />
          <Tooltip label="เลื่อนเส้น (→)"><Button variant="outline" size="icon" aria-label="เลื่อนเส้นไปทางขวา" onClick={() => bench()?.nudge(1)} disabled={busy}><ChevronRight /></Button></Tooltip>
          <span className="shop-note">อีกฝั่ง {mm(shop.length - shop.at)} มม.</span>
          {shop.ways > 1 && <Button variant="ghost" className="px-3" onClick={() => bench()?.turnWay()} disabled={busy}><Rotate3d /> {tool === 'cut' ? 'ตัดอีกแนว' : 'งออีกด้าน'}</Button>}
        </div>
      )}

      {tool === 'bend' && (
        <div className="shop-row">
          {ANGLES.filter((a) => a <= shop.maxDeg).map((a) => <Button key={a} variant="ghost" className="shop-tool" aria-pressed={Math.abs(shop.deg) === a} onClick={() => bench()?.setDeg(a * sign)} disabled={busy}>{a}°</Button>)}
          <NumberInput className="w-24" aria-label="องศา" value={Math.abs(shop.deg)} min={0} max={shop.maxDeg} suffix="°" onValueChange={(v) => v !== null && v !== Math.abs(shop.deg) && bench()?.setDeg(v * sign)} disabled={busy} />
          <Tooltip label="งอกลับทาง"><Button variant="outline" size="icon" aria-label="งอกลับทาง" onClick={() => bench()?.setDeg(-shop.deg)} disabled={busy || !shop.deg}><FlipVertical2 /></Button></Tooltip>
        </div>
      )}

      {tool === 'size' && (
        <div className="shop-row">
          {shop.size.map((v, i) => (
            <NumberInput key={i} className="w-36" aria-label={shop.size.length > 1 ? `ขนาดด้าน ${'XYZ'[i]}` : 'ความยาว'} prefix={shop.size.length > 1 ? 'XYZ'[i] : 'ยาว'} value={v} decimals={1} suffix="มม." onValueChange={(n) => n && n !== v && bench()?.setSize(i, n, ratio)} disabled={busy} />
          ))}
          {shop.size.length > 1
            ? <Button variant="ghost" className="shop-tool" aria-pressed={ratio} onClick={() => setRatio(!ratio)} disabled={busy}>{ratio ? <Link2 /> : <Link2Off />} คงสัดส่วน</Button>
            : SHAFTS.filter((n) => shop.max && n * 25.4 <= shop.max + 0.1).map((n) => <Button key={n} variant="ghost" className="shop-tool" aria-pressed={Math.abs(shop.size[0] - n * 25.4) < 0.1} onClick={() => bench()?.setSize(0, n * 25.4, false)} disabled={busy}>{n} นิ้ว</Button>)}
        </div>
      )}

      <div className="shop-row">
        {tool === 'cut'
          ? <Button size="lg" onClick={() => bench()?.apply()} disabled={busy}><Scissors /> ตัดเลย</Button>
          : <Button size="lg" onClick={() => bench()?.apply()} disabled={busy || !shop.changed}>{tool === 'bend' ? <><CornerDownRight /> งอเลย</> : <><Ruler /> ใช้ขนาดนี้</>}</Button>}
      </div>
    </div>
  )
}
