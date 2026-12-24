import { useEffect, useState } from 'react';
import type { AuthConfig } from '../../shared/types';
import { api } from './api';

const DEFAULT_CONFIG: AuthConfig = {
  googleClientId: '',
  googleConfigured: false,
  uploadsConfigured: false,
  upiId: '',
  demoSeeded: false,
  termsVersion: 'v1',
};

let cached: AuthConfig | null = null;

export function useAuthConfig() {
  const [config, setConfig] = useState<AuthConfig>(cached ?? DEFAULT_CONFIG);
  const [loading, setLoading] = useState(!cached);

  useEffect(() => {
    if (cached) {
      setConfig(cached);
      setLoading(false);
      return;
    }
    let active = true;
    api<AuthConfig>('/api/auth/config')
      .then((next) => {
        cached = next;
        if (active) setConfig(next);
      })
      .catch(() => {
        if (active) setConfig(DEFAULT_CONFIG);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  return { config, loading };
}
