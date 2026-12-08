// One-off: copy every ad's picture to our storage (ad_referrals.photo_url).
// Run: npx tsx --env-file=.env.local scripts/backfill-ad-images.ts
import { createServiceClient } from '@/lib/supabase/server'
import { persistAdImage } from '@/lib/fb/ad-referral'

async function main() {
  const supabase = createServiceClient() as any
  const { data } = await supabase.from('ad_referrals').select('ad_id, photo_url, raw')
  const byAd = new Map<string, any>()
  const own = (u?: string | null) => !!u && u.includes('/storage/v1/object/public/')
  // one entry per ad that still has a row without our own copy
  for (const r of data || []) if (!own(r.photo_url) && !byAd.has(r.ad_id)) byAd.set(r.ad_id, r)
  let ok = 0
  for (const [adId, r] of byAd) {
    const src = r.raw?.ads_context_data?.photo_url || r.raw?.ads_context_data?.video_url
    const url = await persistAdImage(adId, src)
    if (url) {
      await supabase.from('ad_referrals').update({ photo_url: url }).eq('ad_id', adId)
      ok++
    }
    console.log(adId, url ? 'OK' : 'no image')
  }
  console.log(`done: ${ok}/${byAd.size} ads that were missing a stored picture now have one`)
}
main()
