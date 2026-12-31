// Open the school's LINE chat with a message already typed (the parent still presses send).
// Used by: renew a course, transfer slip, book a makeup day, link an account, contact rows.

export const OA_BASIC_ID = '@265lryrv'

export const oaChatUrl = (text: string) =>
  `https://line.me/R/oaMessage/${encodeURIComponent(OA_BASIC_ID)}/?${encodeURIComponent(text)}`

/** Call straight from the click (no await before it), else browsers block the new tab. */
export function openOaChat(liff: { isInClient?: () => boolean } | null | undefined, text: string) {
  if (liff?.isInClient?.()) window.location.href = oaChatUrl(text)
  else window.open(oaChatUrl(text), '_blank', 'noopener')
}
