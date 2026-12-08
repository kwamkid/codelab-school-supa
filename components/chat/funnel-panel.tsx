'use client';

// Course sales funnel in the chat room + "ทักมาจากโฆษณา".
// FunnelCard      = right panel: where this family is (stepper) + the admin-set bits
// AdReferralCard  = top of the thread: which ad brought this chat (like aoo / Page Inbox)
// FunnelPill      = small stage label for the chat list
// Stage registry: lib/chat/funnel.ts · computed in SQL chat_funnel_rows.

import { useEffect, useState } from 'react';
import { Check, Megaphone, Target, X, UserX, PhoneOff, Undo2, ChevronDown, ChevronUp } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Pill } from '@/components/ui/pill';
import { Tooltip } from '@/components/ui/tooltip';
import { PanelSection } from '@/components/ui/panel-section';
import SubjectSearchSelect from '@/components/ui/subject-search-select';
import { getActiveSubjects } from '@/lib/services/subjects';
import type { Subject } from '@/types/models';
import {
  FUNNEL_STAGES, funnelRank, funnelStage,
  type ChatFunnelInfo, type FunnelManual,
} from '@/lib/chat/funnel';

const thDate = (iso?: string | null) =>
  iso ? new Date(iso).toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit', timeZone: 'Asia/Bangkok' }) : '';

// subjects are shared by every room — load once
let subjectCache: Subject[] | null = null;
function useSubjects() {
  const [subjects, setSubjects] = useState<Subject[]>(subjectCache || []);
  useEffect(() => {
    if (subjectCache) return;
    getActiveSubjects().then(s => { subjectCache = s; setSubjects(s); }).catch(() => {});
  }, []);
  return subjects;
}

export function FunnelPill({ info, size, className }: { info?: ChatFunnelInfo; size?: 'md' | 'sm'; className?: string }) {
  if (!info || info.stage === 'new') return null;
  const def = funnelStage(info.stage);
  return <Pill tone={def.tone} size={size} className={className}>{def.label}</Pill>;
}

export function AdBadge({ info, size = 'md' }: { info?: ChatFunnelInfo; size?: 'md' | 'sm' }) {
  if (!info?.adCampaign && !info?.adName) return null;
  return (
    <Tooltip label={`มาจากโฆษณา: ${[info.adCampaign, info.adName].filter(Boolean).join(' · ')}`}>
      <span className={cn('pill bg-pink-50 text-pink-700 dark:bg-pink-900/30 dark:text-pink-300 max-w-[12rem]', size === 'sm' && 'pill-sm')}>
        <Megaphone className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{shortCampaign(info.adCampaign || info.adName || '')}</span>
      </span>
    </Tooltip>
  );
}

/** "CL.Msg | Maker Zero" → "Maker Zero" (campaign prefix is noise in a small badge) */
function shortCampaign(name: string): string {
  const parts = name.split('|').map(s => s.trim()).filter(Boolean);
  return parts.length > 1 ? parts.slice(1).join(' | ') : name;
}

// collapsed/expanded is one choice for every room, kept across reloads
const AD_CARD_KEY = 'chat:ad-card-open';
function useAdCardOpen(): [boolean, () => void] {
  // read on first render (card only renders client-side, after the funnel fetch) — no open→closed flash
  const [open, setOpen] = useState(() => typeof window === 'undefined' || localStorage.getItem(AD_CARD_KEY) !== '0');
  const toggle = () => setOpen(v => {
    localStorage.setItem(AD_CARD_KEY, v ? '0' : '1');
    return !v;
  });
  return [open, toggle];
}

export function AdReferralCard({ info }: { info?: ChatFunnelInfo }) {
  const [open, toggleOpen] = useAdCardOpen();
  if (!info?.adCampaign && !info?.adName && !info?.adTitle) return null;

  return (
    <div className="border-b dark:border-slate-700 bg-pink-50/70 dark:bg-pink-900/10 px-3 py-2 md:px-4">
      <button
        type="button"
        onClick={toggleOpen}
        aria-expanded={open}
        className="press-flat w-full flex items-center gap-2 text-left text-sm font-medium text-pink-700 dark:text-pink-300 hover:text-pink-800"
      >
        <Megaphone className="w-4 h-4 shrink-0" />
        <span className="truncate">ทักมาจากโฆษณา · {shortCampaign(info.adCampaign || info.adName || info.adTitle || '')}</span>
        {info.adCount > 1 && <span className="shrink-0 text-pink-500">(+{info.adCount - 1} แอด)</span>}
        <span className="ml-auto shrink-0">{open ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}</span>
      </button>
      {open && (
        <div className="mt-2 flex gap-3 items-start">
          {info.adPhoto ? (
            /* eslint-disable-next-line @next/next/no-img-element */
            <img src={info.adPhoto} alt="" className="w-16 h-16 rounded-lg object-cover border shrink-0" />
          ) : (
            <div className="w-16 h-16 rounded-lg bg-pink-100 dark:bg-pink-900/30 flex items-center justify-center shrink-0">
              <Megaphone className="w-6 h-6 text-pink-500" />
            </div>
          )}
          <div className="min-w-0 text-base">
            {info.adCampaign && <p className="font-medium text-gray-900 dark:text-white break-words">{info.adCampaign}</p>}
            {(info.adName || info.adTitle) && (
              <p className="text-gray-600 dark:text-gray-300 break-words">แอด: {info.adName || info.adTitle}</p>
            )}
            {info.adFirstAt && <p className="text-sm text-gray-500">กดแอดเข้ามาครั้งแรก {thDate(info.adFirstAt)}</p>}
          </div>
        </div>
      )}
    </div>
  );
}

export function FunnelCard({
  info,
  onSetManual,
}: {
  info?: ChatFunnelInfo;
  onSetManual: (manual: FunnelManual | null, subjectIds?: string[]) => Promise<void>;
}) {
  const subjects = useSubjects();
  const [showAll, setShowAll] = useState(false);
  const stage = info?.stage || 'new';
  const def = funnelStage(stage);
  const rank = funnelRank(stage);
  const interestIds = info?.interestSubjectIds || [];
  const interestSubjects = interestIds.map(id => subjects.find(s => s.id === id)).filter(Boolean) as Subject[];

  // the page applies the change at once and undoes it if the save fails (lib/optimistic.ts) — never block the buttons
  const run = (manual: FunnelManual | null, subjectIds?: string[]) => { onSetManual(manual, subjectIds); };

  const addSubject = (id: string) => {
    if (!id || interestIds.includes(id)) return;
    // picking a subject also means "สนใจคอร์ส" (keeps an exit if the admin set one)
    const manual = info?.manual && info.manual !== 'interested' ? info.manual : 'interested';
    run(manual, [...interestIds, id]);
  };
  const removeSubject = (id: string) => run(info?.manual ?? null, interestIds.filter(x => x !== id));

  // compact stepper: around the current stage unless expanded
  const visible = showAll ? FUNNEL_STAGES : FUNNEL_STAGES.filter((_, i) => Math.abs(i - rank) <= 1 || i === 0);

  return (
    <PanelSection icon={Target} title="กรวยขาย" action={<Pill tone={def.tone}>{def.label}</Pill>}>

      {def.exit && (
        <p className="mb-2 text-sm text-gray-500">
          {def.how}{info?.stageAt ? ` · ${thDate(info.stageAt)}` : ''}{info?.manual && info.manualByName ? ` โดย ${info.manualByName}` : ''}
        </p>
      )}

      <ol className="space-y-1">
        {visible.map(s => {
          const i = FUNNEL_STAGES.indexOf(s);
          const done = i < rank || (i === rank && !def.exit && i > 0);
          const current = i === rank && !def.exit;
          return (
            <li key={s.key}>
              <Tooltip label={s.how}>
                <div className={cn(
                  'flex items-center gap-2 rounded-md px-2 py-1 text-base',
                  current ? 'bg-primary/10 text-primary font-medium' : done ? 'text-gray-700 dark:text-gray-200' : 'text-gray-400',
                )}>
                  <span className={cn(
                    'flex w-5 h-5 shrink-0 items-center justify-center rounded-full border text-sm',
                    current ? 'border-primary bg-primary text-white' : done ? 'border-green-500 bg-green-500 text-white' : 'border-gray-300',
                  )}>
                    {done || current ? <Check className="w-3.5 h-3.5" /> : null}
                  </span>
                  <span className="flex-1">{s.label}</span>
                  {current && info?.stageAt && <span className="text-sm text-gray-500 font-normal">{thDate(info.stageAt)}</span>}
                  {s.manual ? null : <span className="text-sm text-gray-400 font-normal">อัตโนมัติ</span>}
                </div>
              </Tooltip>
            </li>
          );
        })}
      </ol>
      <button type="button" onClick={() => setShowAll(v => !v)} className="mt-1 text-sm text-gray-500 hover:text-gray-700">
        {showAll ? 'ย่อ' : 'ดูทุกขั้น'}
      </button>

      {/* interest */}
      <div className="mt-3 space-y-2">
        <p className="text-base font-medium text-gray-700 dark:text-gray-300">สนใจวิชา</p>
        {interestSubjects.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {interestSubjects.map(s => (
              <span key={s.id} className="pill bg-blue-50 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300">
                {s.name}
                <button type="button" aria-label="เอาออก" onClick={() => removeSubject(s.id)} className="hover:opacity-70">
                  <X className="w-3.5 h-3.5" />
                </button>
              </span>
            ))}
          </div>
        )}
        <SubjectSearchSelect
          subjects={subjects.filter(s => !interestIds.includes(s.id))}
          value=""
          onValueChange={addSubject}
          placeholder="+ เลือกวิชาที่สนใจ"
         
        />
      </div>

      {/* admin-set stages */}
      <div className="mt-3 flex flex-wrap gap-2">
        {info?.manual !== 'interested' && rank < 1 && !def.exit && (
          <Button variant="outline" size="sm" onClick={() => run('interested', interestIds)}>
            <Check className="w-4 h-4" /> สนใจคอร์ส
          </Button>
        )}
        {info?.manual !== 'not_interested' && (
          <Button variant="outline" size="sm" onClick={() => run('not_interested')}>
            <UserX className="w-4 h-4" /> ไม่สนใจ
          </Button>
        )}
        {info?.manual !== 'unreachable' && (
          <Button variant="outline" size="sm" onClick={() => run('unreachable')}>
            <PhoneOff className="w-4 h-4" /> ติดต่อไม่ได้
          </Button>
        )}
        {info?.manual && (
          <Tooltip label={info.manualByName ? `ตั้งโดย ${info.manualByName}` : 'ล้างสถานะที่แอดมินตั้งเอง'}>
            <Button variant="ghost" size="sm" onClick={() => run(null)}>
              <Undo2 className="w-4 h-4" /> ล้างที่ตั้งเอง
            </Button>
          </Tooltip>
        )}
      </div>
    </PanelSection>
  );
}
