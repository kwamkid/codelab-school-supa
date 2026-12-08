// lib/chat/platform-brand.ts — ONE table of chat platform names + brand colours (aoocommerce
// lib/platform-brand.ts values). Room header background, future list accents: read from here.
import type { ChatChannelType } from '@/types/models';

export const CHAT_PLATFORM_BRAND: Record<string, { label: string; color: string }> = {
  line: { label: 'LINE', color: '#06C755' },
  facebook: { label: 'Facebook', color: '#1877F2' },
  instagram: { label: 'Instagram', color: '#E4405F' },
};

const FALLBACK = { label: 'แชท', color: '#6b7280' };

export function chatPlatformBrand(type?: ChatChannelType | string | null) {
  return (type && CHAT_PLATFORM_BRAND[type]) || FALLBACK;
}
