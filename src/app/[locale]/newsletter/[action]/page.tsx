import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { NewsletterActionForm } from '@/components/forms/newsletter-action-form';
import { Card, CardContent } from '@/components/ui/card';

interface NewsletterPageProps {
  params: Promise<{ locale: string; action: string }>;
}

export function generateStaticParams(): { action: string }[] {
  return [{ action: 'confirm' }, { action: 'unsubscribe' }];
}

export async function generateMetadata({ params }: NewsletterPageProps): Promise<Metadata> {
  const { action, locale } = await params;
  const t = await getTranslations({ locale, namespace: 'newsletterPreferences' });
  if (action !== 'confirm' && action !== 'unsubscribe') notFound();
  return { title: t(`${action}.title`), robots: { index: false, follow: false }, referrer: 'no-referrer' };
}

export default async function NewsletterPage({ params }: NewsletterPageProps) {
  const { action, locale } = await params;
  setRequestLocale(locale);
  if (action !== 'confirm' && action !== 'unsubscribe') notFound();
  const t = await getTranslations('newsletterPreferences');
  return (
    <section className="container-wide py-16">
      <Card className="mx-auto max-w-xl">
        <CardContent className="space-y-4 p-6">
          <h1 className="text-2xl font-bold">{t(`${action}.title`)}</h1>
          <NewsletterActionForm action={action} />
        </CardContent>
      </Card>
    </section>
  );
}
