# Competitor ads research (Meta Ad Library → mood board)
> How to collect competitor ads for CodeLab and where they go.
<!-- toc -->
**Contents** (1)
- 2026-12-28 — VEX / robotics course ads board
<!-- /toc -->

---

## 2026-12-28 — VEX / robotics course ads board
- Board = one static file outside git: `~/Projects/codelab/codelab-content/2027-01/moodboard-ads/index.html` (images in `refs/vex-comp/` 01–50, `refs/robotics/` 01–24, `refs/ref-*`). Add to this file, never a new board elsewhere (owner). Open it for the owner in the browser: `open -b com.google.chrome "file://…/index.html#tab=ads"`.
- Tabs: ours · photos · robo · ads · ideas · brand, hash `#tab=<id>` (a hash equal to the panel id makes the browser scroll under the sticky header). Cards in `ads` carry `data-line` (`v5` / `iq` / `other`, may hold two) + `data-place` (`th` / `intl`). The counts on tabs and filter buttons are typed in: update them when adding cards.
- Owner taste: real designed ads that sell a course, foreign ones welcome; VEX IQ and VEX V5 always separated. Choose by looking at a contact sheet of the images, not by caption.
- scrape-creators `facebook_adLibrary_search_ads`: `status=ALL`, `trim=true`, `media_type=IMAGE_AND_MEME` for designed posters. Results are large → parse the saved tool-result files with a script. Long keyword queries often return 0; short ones ("vex v5", "vex robotics camp") work. Image URLs expire → download at once.
- The same picture runs under several ad ids: compare thumbnails (16×16 grey) against the whole board before adding, id/caption checks miss it.
- Ad Library gives no sales or chat numbers: never call an ad "best selling". Keep Thai summaries + the Ad Library link, not full captions.
- V5 ads are scarce: most are team results, schools, events. On 28 Dec 2026 the exact phrase "vex v5" in Thailand returned only CodeLab's own ads.
- This Mac's ffmpeg has no `drawtext`: make contact sheets as HTML + headless Chrome screenshot.
