// A4 mission cards, one page per track, from the plan's own text and drawing.
// Run: npx tsx scripts/marketing/mission-cards.tsx <out.html>  then print the html to PDF with headless Chrome:
//   chrome --headless=new --no-pdf-header-footer --print-to-pdf=public<missionCards> file://<out.html>
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { CatapultSteps } from '../../components/marketing/catapult-steps'
import { MARKETING_PLANS } from '../../lib/marketing/plans'

;(globalThis as { React?: typeof React }).React = React

const pub = (path: string) => `file://${resolve('public')}${path}`
const INK: Record<string, string> = { go: '#0f7b7a', iq: '#1a61c7', v5: '#c4342a' }
const CSS = `
@page{size:A4;margin:0}*{box-sizing:border-box;margin:0;padding:0}
:root{--tone-blue:#257de0;--tone-orange:#f47230;--tone-aqua:#00b894;--tone-yellow:#f2a600;--tone-green:#008a17;--tone-violet:#6a4ce2;--tone-red:#ec4647;--tone-slate:#94a3b8}
body{font-family:"IBM Plex Sans Thai";color:#0e1116;-webkit-print-color-adjust:exact}
.page{width:210mm;height:297mm;padding:13mm 14mm;break-after:page;display:flex;flex-direction:column;gap:5.5mm;overflow:hidden}
.page:last-child{break-after:auto}
header{display:flex;align-items:center;gap:6mm;font-size:16pt;font-weight:600}
header .vex{height:9mm}header .cl{height:8mm;margin-left:auto}
.task{background:var(--ink);color:#fff;border-radius:6mm;padding:5mm 8mm 6mm}
.task small{display:block;font-size:16pt;font-weight:600}.task h1{font-size:28pt;line-height:1.4}
h2{font-size:17pt;color:var(--ink);margin-bottom:2.5mm}
.must li{list-style:none;display:flex;gap:4mm;font-size:17pt;line-height:1.45;margin-bottom:2mm}
.must li::before{content:"";flex:none;width:6.5mm;height:6.5mm;border:.7mm solid var(--ink);border-radius:1.5mm;margin-top:1mm}
.row>div{display:grid;grid-template-columns:repeat(3,1fr);gap:6mm}
.row svg{width:94%;height:auto;display:block}.row figcaption{font-size:13pt;font-weight:600;line-height:1.4;margin-top:1mm}
.foot{margin-top:auto;display:grid;grid-template-columns:1fr 1fr;gap:6mm}
.foot div{border-radius:5mm;padding:5mm 6mm;background:#fff1d6;font-size:15pt;line-height:1.45}
.foot h2{margin-bottom:1mm}.foot .stuck{background:#eef1f5}
table{width:100%;border-collapse:collapse;font-size:14pt}th,td{border:.4mm solid #b8c0cc;height:12.5mm;padding:0 3mm;text-align:left}th{background:#eef1f5}
`

const plan = MARKETING_PLANS.find((p) => p.slug === 'childrens-day-2570')!
const html = renderToStaticMarkup(
  <html lang="th"><head><meta charSet="utf-8" /><title>ใบโจทย์วันเด็ก CodeLab</title><style dangerouslySetInnerHTML={{ __html: CSS }} /></head><body>
    {plan.tracks.map((t) => (
      <section key={t.key} className="page" style={{ '--ink': INK[t.key] } as React.CSSProperties}>
        <header><img className="vex" src={pub(t.logo)} /><span>อายุ {t.ages}</span><img className="cl" src={pub('/logo.svg')} /></header>
        <div className="task"><small>โจทย์</small><h1>{t.mission.task}</h1></div>
        <div><h2>{t.launch.drive ? 'หุ่นต้องทำได้' : 'เครื่องต้องทำได้'}</h2><ul className="must">{t.mission.must.map((m) => <li key={m}>{m}</li>)}</ul></div>
        {t.sample.build && <div className="row"><h2>ต่อ 3 ขั้น</h2><CatapultSteps build={t.sample.build} drive={t.launch.drive} /></div>}
        {t.launch.handLatch
          ? <div className="row"><h2>ยิง 3 จังหวะ</h2><CatapultSteps drive={t.launch.drive} /></div>
          : <div><h2>ตารางจดผลยิง</h2><table><thead><tr><th>ลูกที่</th><th>หนังยางกี่เส้น</th><th>ตำแหน่งแขน</th><th>โดนหรือไม่</th></tr></thead><tbody>{[1, 2, 3, 4, 5].map((n) => <tr key={n}><td>{n}</td><td /><td /><td /></tr>)}</tbody></table></div>}
        <div className="foot"><div><h2>ผ่านเมื่อ</h2>{t.mission.pass}</div><div className="stuck"><h2>ติดตรงไหน</h2>{t.mission.stuck}</div></div>
      </section>
    ))}
  </body></html>,
)
writeFileSync(process.argv[2], `<!DOCTYPE html>${html}`)
