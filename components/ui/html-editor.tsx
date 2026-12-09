'use client'

// Edit an admin-written HTML page two ways (owner 10 Dec 2026, trip info page):
//   • "แก้แบบเห็นหน้าจริง" — WYSIWYG: the page itself is editable (iframe designMode) with a toolbar and
//     a 📱 phone / 🖥 computer width switch (phone first — parents open it in LINE). This IS the preview.
//   • "โค้ด HTML" — the raw code only (a second preview beside it confused the owner)
// Both use the same document look as the read-only HtmlFrame (lib/html-doc.ts), so what you edit is what
// parents see. The editable page lives in a sandboxed iframe: its <style> can't restyle the app and
// nothing in it (scripts, onerror=…) runs. Toolbar uses execCommand on that iframe's document.

import { useEffect, useRef, useState } from 'react'
import {
  Bold, Heading2, Heading3, Image as ImageIcon, Italic, Link2, List, ListOrdered, Monitor, Pilcrow, Redo2, RemoveFormatting, Smartphone, Underline, Undo2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Tooltip } from '@/components/ui/tooltip'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { htmlDocument } from '@/lib/html-doc'
import { cn } from '@/lib/utils'

const EDIT_CSS = `body{min-height:calc(100vh - 32px);outline:none}body:empty:before{content:attr(data-placeholder);color:#9ca3af}`

export function HtmlEditor({ value, onChange, placeholder = 'พิมพ์เนื้อหาที่นี่…' }: {
  value: string; onChange: (html: string) => void; placeholder?: string
}) {
  const [mode, setMode] = useState<'visual' | 'code'>('visual')
  const [device, setDevice] = useState<'mobile' | 'desktop'>('mobile')
  const frame = useRef<HTMLIFrameElement>(null)
  const last = useRef(value) // what the editable page last reported — avoids reloading it while typing
  const [doc0, setDoc0] = useState(() => htmlDocument(value, EDIT_CSS)) // srcDoc, set only on (re)load

  // the value changed from outside (code tab, revert …) → reload the editable page
  useEffect(() => {
    if (value !== last.current) { last.current = value; setDoc0(htmlDocument(value, EDIT_CSS)) }
  }, [value])

  const onLoad = () => {
    const d = frame.current?.contentDocument
    if (!d) return
    d.designMode = 'on'
    d.body.dataset.placeholder = placeholder
    // the browser re-serialises the HTML on load (whitespace, <tbody> …): only a real edit counts,
    // so clicking / arrow keys don't mark the form "unsaved"
    let seen = d.body.innerHTML
    const emit = () => {
      if (d.body.innerHTML === seen) return
      seen = d.body.innerHTML
      const html = seen === '<br>' ? '' : seen
      last.current = html
      onChange(html)
    }
    d.addEventListener('input', emit)
    d.addEventListener('keyup', emit) // some execCommand changes fire no input event
  }

  const exec = (cmd: string, arg?: string) => {
    const w = frame.current?.contentWindow, d = frame.current?.contentDocument
    if (!w || !d) return
    w.focus()
    d.execCommand(cmd, false, arg)
    const html = d.body.innerHTML
    last.current = html
    onChange(html)
  }

  const Tool = ({ label, icon: Icon, onClick }: { label: string; icon: typeof Bold; onClick: () => void }) => (
    <Tooltip label={label}>
      {/* mousedown preventDefault keeps the selection inside the page */}
      <Button type="button" variant="ghost" size="icon" className="html-editor-tool" onMouseDown={(e) => e.preventDefault()} onClick={onClick} aria-label={label}>
        <Icon />
      </Button>
    </Tooltip>
  )

  return (
    <Tabs value={mode} onValueChange={(v) => setMode(v as 'visual' | 'code')}>
      <TabsList variant="line">
        <TabsTrigger value="visual">แก้แบบเห็นหน้าจริง</TabsTrigger>
        <TabsTrigger value="code">โค้ด HTML</TabsTrigger>
      </TabsList>

      <TabsContent variant="line" value="visual" forceMount className="data-[state=inactive]:hidden">
        <div className="html-editor">
          <div className="html-editor-toolbar">
            <Tool label="ตัวหนา" icon={Bold} onClick={() => exec('bold')} />
            <Tool label="ตัวเอียง" icon={Italic} onClick={() => exec('italic')} />
            <Tool label="ขีดเส้นใต้" icon={Underline} onClick={() => exec('underline')} />
            <span className="html-editor-sep" />
            <Tool label="หัวข้อใหญ่" icon={Heading2} onClick={() => exec('formatBlock', '<h2>')} />
            <Tool label="หัวข้อย่อย" icon={Heading3} onClick={() => exec('formatBlock', '<h3>')} />
            <Tool label="ย่อหน้าปกติ" icon={Pilcrow} onClick={() => exec('formatBlock', '<p>')} />
            <span className="html-editor-sep" />
            <Tool label="รายการแบบจุด" icon={List} onClick={() => exec('insertUnorderedList')} />
            <Tool label="รายการแบบตัวเลข" icon={ListOrdered} onClick={() => exec('insertOrderedList')} />
            <span className="html-editor-sep" />
            <UrlTool label="ใส่ลิงก์ (เลือกข้อความก่อน)" icon={Link2} placeholder="https://…" onSubmit={(url) => exec('createLink', url)} />
            <UrlTool label="ใส่รูปจากลิงก์" icon={ImageIcon} placeholder="https://…/รูป.jpg" onSubmit={(url) => exec('insertImage', url)} />
            <Tool label="ล้างรูปแบบตัวอักษร" icon={RemoveFormatting} onClick={() => exec('removeFormat')} />
            <span className="html-editor-sep" />
            <Tool label="ย้อนกลับ" icon={Undo2} onClick={() => exec('undo')} />
            <Tool label="ทำซ้ำ" icon={Redo2} onClick={() => exec('redo')} />
            <div className="html-editor-devices">
              {([['mobile', 'ดูแบบมือถือ', Smartphone], ['desktop', 'ดูแบบคอมพิวเตอร์', Monitor]] as const).map(([d, label, Icon]) => (
                <Tooltip key={d} label={label}>
                  <Button type="button" variant="ghost" size="icon" className="html-editor-tool" data-active={device === d} onClick={() => setDevice(d)} aria-label={label} aria-pressed={device === d}><Icon /></Button>
                </Tooltip>
              ))}
            </div>
          </div>
          <div className="html-editor-stage">
            <iframe
              ref={frame}
              title="แก้ไขเนื้อหา"
              sandbox="allow-same-origin"
              srcDoc={doc0}
              onLoad={onLoad}
              className={cn('html-editor-page', device === 'mobile' && 'is-mobile')}
            />
          </div>
        </div>
      </TabsContent>

      <TabsContent variant="line" value="code">
        <Textarea value={value} onChange={(e) => onChange(e.target.value)} rows={22} className="font-mono text-sm" spellCheck={false} placeholder="<h2>ข้อมูลงาน</h2> …" />
      </TabsContent>
    </Tabs>
  )
}

/** toolbar button that asks for a URL in a small popover (no native prompt()) */
function UrlTool({ label, icon: Icon, placeholder, onSubmit }: { label: string; icon: typeof Bold; placeholder: string; onSubmit: (url: string) => void }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const done = () => {
    const u = url.trim()
    if (u) onSubmit(/^(https?:|mailto:|tel:)/i.test(u) ? u : `https://${u}`)
    setUrl('')
    setOpen(false)
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip label={label}>
        <PopoverTrigger asChild>
          <Button type="button" variant="ghost" size="icon" className="html-editor-tool" onMouseDown={(e) => e.preventDefault()} aria-label={label}><Icon /></Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent className="w-80 space-y-2">
        <p className="font-medium">{label}</p>
        <div className="flex gap-2">
          <Input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), done())} placeholder={placeholder} autoComplete="off" />
          <Button type="button" onClick={done}>ใส่</Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
