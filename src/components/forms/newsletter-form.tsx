'use client';

import * as React from 'react';
import { useTranslations } from 'next-intl';

import { newsletterService, useLocaleConfig } from '@/lib/http';
import { cn } from '@/lib/utils';

const EMAIL_MAX = 254;
const EMAIL_PATTERN = /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/;

export function NewsletterForm() {
  const t = useTranslations('footer.newsletter');
  const localeConfig = useLocaleConfig();

  const [email, setEmail] = React.useState('');
  const [status, setStatus] = React.useState<'idle' | 'submitting' | 'pending' | 'invalid' | 'error'>('idle');
  const submitting = React.useRef(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current) return;

    const trimmed = email.trim();
    if (!trimmed || !EMAIL_PATTERN.test(trimmed) || trimmed.length > EMAIL_MAX) {
      setStatus('invalid');
      return;
    }

    submitting.current = true;
    setStatus('submitting');

    try {
      await newsletterService.subscribe(trimmed, localeConfig);
      setStatus('pending');
      setEmail('');
    } catch {
      setStatus('error');
    } finally {
      submitting.current = false;
    }
  };

  if (status === 'pending') {
    return (
      <p className="font-receipt text-xs text-primary" role="status">
        {t('pending')}
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2" aria-label={t('title')} noValidate>
      <div className="flex gap-2">
        <input
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (status === 'error' || status === 'invalid') setStatus('idle');
          }}
          placeholder={t('placeholder')}
          aria-label={t('placeholder')}
          autoComplete="email"
          maxLength={EMAIL_MAX}
          disabled={status === 'submitting'}
          aria-invalid={status === 'invalid'}
          className={cn(
            'flex-1 min-w-0 h-10 px-3 rounded-lg bg-background border text-sm text-foreground',
            'placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/30',
            status === 'invalid' ? 'border-destructive/60' : 'border-border'
          )}
        />
        <button
          type="submit"
          disabled={status === 'submitting'}
          className={cn(
            'h-10 px-4 rounded-lg brand-action touch-control text-sm font-medium',
            'transition-colors duration-200 shrink-0',
            'focus:outline-none focus:ring-2 focus:ring-primary/30',
            'disabled:opacity-60 disabled:cursor-not-allowed'
          )}
        >
          {status === 'submitting' ? t('submitting') : t('submit')}
        </button>
      </div>
      {(status === 'error' || status === 'invalid') && (
        <p className="font-receipt text-xs text-destructive" role="alert">
          {t(status === 'invalid' ? 'invalid' : 'error')}
        </p>
      )}
    </form>
  );
}
