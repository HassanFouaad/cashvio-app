'use client';

import { usePathname } from 'next/navigation';
import { AnalyticsProvider, AttributionTracker, EngagementTracker, MetaPixelProvider } from '@/lib/analytics';
import { NEWSLETTER_ACTION_PATH } from './newsletter-action-path';

export function MarketingAnalytics() {
  const path = usePathname();
  // Email action links contain a private token in the fragment; no tracker
  // should record the full URL on these pages.
  if (NEWSLETTER_ACTION_PATH.test(path)) return null;
  return (
    <>
      <AnalyticsProvider />
      <MetaPixelProvider />
      <AttributionTracker />
      <EngagementTracker />
    </>
  );
}
