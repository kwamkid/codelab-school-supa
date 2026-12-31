# VEX builder: central templates + own workspace (owner asked for a design, 1 Jan 2027) — NOT BUILT, waits for his go

Owner's wish: two kinds of models. Central ones made by CodeLab / teachers, which children cannot change and must copy into their own workspace; private ones. Anybody can publish their own to the centre. A template is changed only by its owner.

## Design offered
- Start screen = two shelves. **แม่แบบส่วนกลาง**: seen by staff and entitled students; open = look, turn, Preview, stats; button "คัดลอกไปงานของฉัน". **งานของฉัน**: owner sees and changes; admins can open.
- A copy is a model of its own, labelled "คัดลอกจาก … ของครู …".
- Publishing stores a snapshot: the owner goes on working on the original, "อัปเดตแม่แบบ" when ready. Removing a template leaves the copies alone.
- Teachers / admins publish at once. Students send in ("ส่งเข้าส่วนกลาง"), a teacher approves first; only the nickname is shown.
- Templates are changed by their owner and admins. The sample robots become the first templates.

## Data
Snapshot row in `vex.builds`: `is_template`, `source_id` (the original), `copied_from`, status `pending | live | rejected` + who / when. Staff list today shows every staff model to all staff: that becomes "mine" + templates.

## Open for the owner
- Go / no go.
- Students' work: teacher approves first (offered) or straight to the centre?
