// lib/chat/quick-reply-vars.ts — variables inside chat quick replies. ONE registry
// read by both the quick-reply form (insert chips) and the chat composer (resolve).
//
// Resolved when the reply is INSERTED into the composer (or previewed before
// "ส่งเลย"), not at send time — the admin sees the real text and can fix it.
// A variable with no value KEEPS its token ("{{ชื่อเด็ก}}" stands out; an empty
// gap like "สวัสดีค่ะคุณ " slips through unnoticed).

export interface QuickReplyVarContext {
  /** linked parent's name, else the chat contact's display name */
  parentName?: string | null;
  /** linked parent's children — nicknames preferred */
  kidNames?: string[];
  /** branch names tagged on the contact */
  branchNames?: string[];
  /** the admin who is replying */
  adminName?: string | null;
}

export interface QuickReplyVar {
  token: string;
  label: string;
  hint: string;
  resolve: (ctx: QuickReplyVarContext) => string | null | undefined;
}

const joinThai = (xs?: string[]) => {
  const list = (xs || []).filter(Boolean);
  if (list.length <= 1) return list[0];
  return `${list.slice(0, -1).join(', ')} และ ${list[list.length - 1]}`;
};

export const QUICK_REPLY_VARS: QuickReplyVar[] = [
  {
    token: '{{ชื่อผู้ปกครอง}}',
    label: 'ชื่อผู้ปกครอง',
    hint: 'ผูกผู้ปกครองแล้วใช้ชื่อในระบบ ไม่งั้นใช้ชื่อ LINE/Facebook',
    resolve: (c) => c.parentName,
  },
  {
    token: '{{ชื่อเด็ก}}',
    label: 'ชื่อเด็ก',
    hint: 'ชื่อเล่นของลูก (ผูกผู้ปกครองแล้วเท่านั้น) หลายคนต่อด้วย "และ"',
    resolve: (c) => joinThai(c.kidNames),
  },
  {
    token: '{{สาขา}}',
    label: 'สาขา',
    hint: 'สาขาที่ติดไว้กับแชทนี้',
    resolve: (c) => joinThai(c.branchNames),
  },
  {
    token: '{{ชื่อแอดมิน}}',
    label: 'ชื่อแอดมิน',
    hint: 'ชื่อคนที่กำลังตอบแชท',
    resolve: (c) => c.adminName,
  },
];

/** Replace every known token that has a value; leave the rest untouched */
export function resolveQuickReplyVars(text: string, ctx: QuickReplyVarContext): string {
  let out = text;
  for (const v of QUICK_REPLY_VARS) {
    if (!out.includes(v.token)) continue;
    const value = v.resolve(ctx)?.trim();
    if (value) out = out.split(v.token).join(value);
  }
  return out;
}

/** Tokens still unresolved in a text (to warn before sending) */
export function unresolvedVars(text: string): string[] {
  return QUICK_REPLY_VARS.filter((v) => text.includes(v.token)).map((v) => v.label);
}
