import { httpClient } from '../client';
import type { RequestConfig } from '../types';

export const newsletterService = {
  subscribe(email: string, config: RequestConfig): Promise<null> {
    return httpClient.post<null>('/public/newsletter/subscriptions', {
      email,
      locale: config.locale,
    }, config);
  },

  confirm(token: string, config: RequestConfig): Promise<null> {
    return httpClient.post<null>('/public/newsletter/confirm', { token }, config);
  },

  unsubscribe(token: string, config: RequestConfig): Promise<null> {
    return httpClient.post<null>('/public/newsletter/unsubscribe', { token }, config);
  },
};
