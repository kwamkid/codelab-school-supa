# Phone app redesign (PWA feels like a native app)

Design approved by the owner 30 Dec 2026: https://claude.ai/artifact/ArKPjWLScUxtoP7uAsDYCZ (11 screens, clickable at #play-Main).
Rules of what is built: `.claude/rules/design-system.md` → "Phone app shell".

## Done
- 30 Dec 2026: shell — motion library, bottom tabs, /menu, sheet dialogs, pull to refresh.

## Left
- **Before the next push**: Vercel needs env `NPM_RC` (GitHub Packages token) or `npm install` fails and the build breaks. Owner adds it.
- Re-UI page by page to the design: วันนี้ → ทดลองเรียน → โทรตาม → คลาสเรียน → แชท → teacher pages. Look: warm grey ground, white borderless cards, one filled button per screen (#d92d23), sheet for quick actions.
- Not yet tried on a real iPhone (home bar gap, keyboard under a sheet, pull gesture) nor with a teacher login.
- Next 15+/React 19 upgrade → page slide transitions; then drop `scripts/sync-motion-css.mjs`.
