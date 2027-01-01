// lib/billing/bank-holder.ts — is a bank account in the name of the company that issues the papers?

const bare = (name: string) => name.toLowerCase()
  .replace(/บริษัท|บจก\.?|บมจ\.?|หจก\.?|จำกัด|\(มหาชน\)|มหาชน|company|co\.?,?\s*ltd\.?|limited/g, '').replace(/[^\p{L}\p{M}\p{N}]/gu, '')
const script = (s: string) => (/[\u0E00-\u0E7F]/.test(s) ? 'th' : 'en')

/** accounts in another name; a Thai and an English name cannot be compared, so those pass */
export function wrongHolders<T extends { accountName: string }>(companyName: string | null | undefined, accounts: T[]): T[] {
  const company = bare(companyName || '')
  if (!company) return []
  return accounts.filter((a) => {
    const holder = bare(a.accountName || '')
    return !!holder && script(holder) === script(company) && !holder.includes(company) && !company.includes(holder)
  })
}
