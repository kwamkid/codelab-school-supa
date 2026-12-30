'use client';

import { useState, useMemo, useEffect } from 'react';
import { Search, Loader2, Database } from 'lucide-react';
import { cn } from '@/lib/utils';
import { Input } from '@/components/ui/input';
import { SectionLoading } from '@/components/ui/loading';
import { ChatConversation, Branch } from '@/types/models';
import { searchConversations, getConversationsByTags, getConversationsWithPending, getConversationsByFunnel, getChatAdCampaigns } from '@/lib/services/chat';
import type { ChatFunnelInfo } from '@/lib/chat/funnel';
import { ConversationItem } from './conversation-item';
import { ConversationFiltersPhone } from './conversation-filters-phone';
import { ConversationFilters, ChatFilters, DEFAULT_FILTERS } from './conversation-filters';

// Apply all non-text filters + free-text search + sort (newest first).
function filterAndSort(
  list: ChatConversation[],
  filters: ChatFilters,
  search: string,
  funnelMap: Record<string, ChatFunnelInfo>,
  funnelDbIds: Set<string> | null,
  topBranchId: string | null,
): ChatConversation[] {
  let result = list;

  // Branch picked in the app's top bar: hide chats that belong only to another branch.
  // Most chats have no branch yet, so those stay visible in every branch.
  if (topBranchId) {
    result = result.filter((c) => {
      const ids = c.contact?.branchIds;
      return !ids?.length || ids.includes(topBranchId);
    });
  }

  // funnel stage / ad campaign: a row matches if its loaded funnel info matches,
  // or (info not loaded yet) the DB query returned it
  if (filters.funnelStage || filters.adCampaign) {
    result = result.filter((c) => {
      const f = funnelMap[c.id];
      if (!f) return !!funnelDbIds?.has(c.id);
      if (filters.funnelStage && f.stage !== filters.funnelStage) return false;
      if (filters.adCampaign && f.adCampaign !== filters.adCampaign) return false;
      return true;
    });
  }

  if (filters.platform === 'line') {
    result = result.filter((c) => c.channel?.type === 'line');
  } else if (filters.platform === 'facebook_instagram') {
    result = result.filter(
      (c) => c.channel?.type === 'facebook' || c.channel?.type === 'instagram'
    );
  }

  if (filters.branchId) {
    result = result.filter((c) => c.contact?.branchIds?.includes(filters.branchId!));
  }

  if (filters.tags.length > 0) {
    result = result.filter((c) => filters.tags.some((t) => c.contact?.tags?.includes(t)));
  }

  if (filters.linkStatus === 'linked') {
    result = result.filter((c) => !!c.contact?.parentId);
  } else if (filters.linkStatus === 'unlinked') {
    result = result.filter((c) => !c.contact?.parentId);
  }

  if (filters.unreadOnly) {
    result = result.filter((c) => c.unreadCount > 0);
  }

  if (filters.pendingOnly) {
    result = result.filter((c) => (c.openPendingCount || 0) > 0);
  }

  if (search.trim()) {
    const q = search.trim().toLowerCase();
    result = result.filter((c) => {
      const name = c.contact?.displayName?.toLowerCase() || '';
      const preview = c.lastMessagePreview?.toLowerCase() || '';
      const phone = c.contact?.phone?.toLowerCase() || '';
      const tags = c.contact?.tags?.join(' ').toLowerCase() || '';
      return name.includes(q) || preview.includes(q) || phone.includes(q) || tags.includes(q);
    });
  }

  // "รอคำตอบ" view: longest wait first
  if (filters.pendingOnly) {
    return [...result].sort(
      (a, b) => (a.oldestPendingAt?.getTime() || 0) - (b.oldestPendingAt?.getTime() || 0)
    );
  }

  return [...result].sort((a, b) => {
    const aTime = a.lastMessageAt?.getTime() || 0;
    const bTime = b.lastMessageAt?.getTime() || 0;
    return bTime - aTime;
  });
}

interface ConversationListProps {
  conversations: ChatConversation[];
  selectedId?: string | null;
  activeConversationId?: string | null;
  onSelect: (id: string) => void;
  /** hover on a row → page prefetches its messages */
  onPrefetch?: (id: string) => void;
  loading: boolean;
  branches: Branch[];
  /** branch picked in the app's top bar (null = all) */
  topBranchId?: string | null;
  onLoadMore?: () => void;
  hasMore?: boolean;
  loadingMore?: boolean;
  /** funnel stage + ad source per conversation id */
  funnelMap?: Record<string, ChatFunnelInfo>;
  /** ask the page to load funnel info for rows it has not seen (DB search/filter results) */
  onNeedFunnel?: (ids: string[]) => void;
}

export default function ConversationList({
  conversations,
  selectedId,
  activeConversationId,
  onSelect,
  onPrefetch,
  loading,
  branches,
  topBranchId = null,
  onLoadMore,
  hasMore,
  loadingMore,
  funnelMap = {},
  onNeedFunnel,
}: ConversationListProps) {
  const activeId = selectedId ?? activeConversationId ?? null;
  const [search, setSearch] = useState('');
  const [filters, setFilters] = useState<ChatFilters>(DEFAULT_FILTERS);

  // DB augmentation pools (merged with the loaded conversations for display)
  const [tagResults, setTagResults] = useState<ChatConversation[]>([]);   // tag filter → auto from DB
  const [textResults, setTextResults] = useState<ChatConversation[]>([]); // name/phone → on-demand button
  const [pendingResults, setPendingResults] = useState<ChatConversation[]>([]); // "รอคำตอบ" → auto from DB
  const [pendingLoading, setPendingLoading] = useState(false);
  const [funnelResults, setFunnelResults] = useState<ChatConversation[]>([]); // stage/campaign → auto from DB
  const [funnelLoading, setFunnelLoading] = useState(false);
  const [campaigns, setCampaigns] = useState<{ name: string; chats: number }[]>([]);

  useEffect(() => {
    getChatAdCampaigns().then(setCampaigns).catch(() => {});
  }, []);
  const [tagLoading, setTagLoading] = useState(false);
  const [textLoading, setTextLoading] = useState(false);
  const [textSearched, setTextSearched] = useState(false);

  // Loaded rows + DB rows, de-duplicated by id
  const pool = useMemo(() => {
    if (tagResults.length === 0 && textResults.length === 0 && pendingResults.length === 0 && funnelResults.length === 0) return conversations;
    const seen = new Set(conversations.map((c) => c.id));
    const extra: ChatConversation[] = [];
    for (const c of [...tagResults, ...textResults, ...pendingResults, ...funnelResults]) {
      if (!seen.has(c.id)) { seen.add(c.id); extra.push(c); }
    }
    return [...conversations, ...extra];
  }, [conversations, tagResults, textResults, pendingResults, funnelResults]);

  // Collect all unique tags for the filter UI (from everything we know about)
  const availableTags = useMemo(() => {
    const tagSet = new Set<string>();
    pool.forEach((c) => c.contact?.tags?.forEach((t) => tagSet.add(t)));
    return Array.from(tagSet).sort();
  }, [pool]);

  // Final list = pool through all filters + search + sort
  useEffect(() => {
    if (!onNeedFunnel || pool === conversations) return;
    const missing = pool.filter((c) => !funnelMap[c.id]).map((c) => c.id);
    if (missing.length) onNeedFunnel(missing);
  }, [pool, conversations, funnelMap, onNeedFunnel]);

  const funnelDbIds = useMemo(
    () => (filters.funnelStage || filters.adCampaign ? new Set(funnelResults.map((c) => c.id)) : null),
    [filters.funnelStage, filters.adCampaign, funnelResults]
  );
  const filtered = useMemo(
    () => filterAndSort(pool, filters, search, funnelMap, funnelDbIds, topBranchId),
    [pool, filters, search, funnelMap, funnelDbIds, topBranchId]
  );

  // Tag filter → fetch matching conversations from the whole DB automatically
  const tagKey = filters.tags.join('|');
  useEffect(() => {
    if (!tagKey) { setTagResults([]); return; }
    let cancelled = false;
    setTagLoading(true);
    getConversationsByTags(tagKey.split('|'), 200)
      .then((res) => { if (!cancelled) setTagResults(res); })
      .catch(() => { if (!cancelled) setTagResults([]); })
      .finally(() => { if (!cancelled) setTagLoading(false); });
    return () => { cancelled = true; };
  }, [tagKey]);

  // "รอคำตอบ" filter → every waiting conversation in the DB (not just loaded pages)
  useEffect(() => {
    if (!filters.pendingOnly) { setPendingResults([]); return; }
    let cancelled = false;
    setPendingLoading(true);
    getConversationsWithPending(200)
      .then((res) => { if (!cancelled) setPendingResults(res); })
      .catch(() => { if (!cancelled) setPendingResults([]); })
      .finally(() => { if (!cancelled) setPendingLoading(false); });
    return () => { cancelled = true; };
  }, [filters.pendingOnly]);

  // Funnel stage / ad campaign filter → matching chats across the whole DB
  useEffect(() => {
    if (!filters.funnelStage && !filters.adCampaign) { setFunnelResults([]); return; }
    let cancelled = false;
    setFunnelLoading(true);
    getConversationsByFunnel({ stage: filters.funnelStage, campaign: filters.adCampaign }, 300)
      .then((res) => { if (!cancelled) setFunnelResults(res); })
      .catch(() => { if (!cancelled) setFunnelResults([]); })
      .finally(() => { if (!cancelled) setFunnelLoading(false); });
    return () => { cancelled = true; };
  }, [filters.funnelStage, filters.adCampaign]);

  // Reset on-demand text results whenever the query changes
  useEffect(() => {
    setTextResults([]);
    setTextSearched(false);
  }, [search]);

  const handleSearchDb = async () => {
    if (!search.trim() || textLoading) return;
    setTextLoading(true);
    try {
      const results = await searchConversations(search.trim(), 50);
      setTextResults(results);
    } catch {
      setTextResults([]);
    } finally {
      setTextLoading(false);
      setTextSearched(true);
    }
  };

  const dbLoading = tagLoading || textLoading || pendingLoading || funnelLoading;
  // The text-DB button only makes sense for free-text queries that haven't been run yet
  const showDbButton = !!search.trim() && !textSearched && !textLoading;

  return (
    <div className="flex flex-col h-full lg:bg-white lg:dark:bg-slate-800">
      {/* Phone app look: search · filter sheet · chips */}
      <ConversationFiltersPhone
        search={search}
        onSearchChange={setSearch}
        filters={filters}
        onFiltersChange={setFilters}
        branches={branches}
        availableTags={availableTags}
        campaigns={campaigns}
      />

      {/* Search */}
      <div className="hidden lg:block p-3 border-b dark:border-slate-700">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
          <Input
            placeholder="ค้นหาชื่อ, เบอร์, แท็ก..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="pl-9 text-base"
          />
        </div>
      </div>

      {/* Filters */}
      <div className="hidden lg:block">
        <ConversationFilters
          filters={filters}
          onFiltersChange={setFilters}
          branches={branches}
          availableTags={availableTags}
          campaigns={campaigns}
        />
      </div>

      {/* Conversation list */}
      <div
        className="flex-1 overflow-y-auto"
        onScroll={(e) => {
          if (!onLoadMore || !hasMore || loadingMore) return;
          const el = e.currentTarget;
          if (el.scrollHeight - el.scrollTop - el.clientHeight < 200) {
            onLoadMore();
          }
        }}
      >
        {loading ? (
          <SectionLoading />
        ) : filtered.length === 0 && !dbLoading ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 text-gray-400">
            <Search className="w-10 h-10 mb-3" />
            <p className="text-base text-center">
              {search.trim()
                ? (textSearched ? 'ไม่พบแชทที่ค้นหา' : 'ไม่พบในแชทที่โหลดมา')
                : filters.funnelStage || filters.adCampaign
                  ? 'ไม่มีแชทที่ตรงกับขั้น/แหล่งที่เลือก'
                : filters.pendingOnly
                  ? 'ไม่มีแชทที่รอคำตอบจากผู้ปกครอง'
                : filters.tags.length > 0
                  ? 'ไม่พบแชทที่มีแท็กนี้'
                  : 'ยังไม่มีแชท'}
            </p>
            {showDbButton && <DbSearchButton onClick={handleSearchDb} className="mt-4" />}
          </div>
        ) : (
          <div>
            {filtered.map((conversation) => (
              <ConversationItem
                key={conversation.id}
                conversation={conversation}
                isActive={conversation.id === activeId}
                onClick={() => onSelect(conversation.id)}
                onHover={onPrefetch ? () => onPrefetch(conversation.id) : undefined}
                branches={branches}
                funnel={funnelMap[conversation.id]}
              />
            ))}

            {dbLoading && (
              <div className="flex items-center justify-center gap-2 py-3 text-sm text-gray-400">
                <Loader2 className="w-4 h-4 animate-spin" />
                กำลังค้นหาในฐานข้อมูล...
              </div>
            )}
            {loadingMore && (
              <div className="flex justify-center py-3">
                <Loader2 className="w-5 h-5 animate-spin text-gray-400" />
              </div>
            )}

            {/* Free-text: button to search the whole database (tags search the DB automatically) */}
            {showDbButton && !loadingMore && (
              <div className="px-3 py-3 border-t dark:border-slate-700">
                <DbSearchButton onClick={handleSearchDb} className="w-full" />
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

function DbSearchButton({
  onClick,
  loading,
  className,
}: {
  onClick: () => void;
  loading?: boolean;
  className?: string;
}) {
  return (
    <button
      onClick={onClick}
      disabled={loading}
      className={cn(
        'flex items-center justify-center gap-2 min-h-11 px-3 py-2 rounded-lg text-base font-medium lg:min-h-0 lg:text-sm',
        'border border-dashed border-gray-300 dark:border-slate-600 text-gray-600 dark:text-gray-300',
        'hover:border-solid hover:border-orange-400 hover:text-orange-600 transition-colors disabled:opacity-50',
        className
      )}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Database className="w-4 h-4" />}
      ค้นหาเพิ่มเติมในฐานข้อมูล
    </button>
  );
}
