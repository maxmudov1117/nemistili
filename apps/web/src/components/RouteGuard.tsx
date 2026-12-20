'use client';

import React, { useEffect } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth/context';

const PUBLIC_ROUTES = new Set(['/', '/auth']);

export function RouteGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading } = useAuth();

  const isPublic = PUBLIC_ROUTES.has(pathname);

  useEffect(() => {
    if (loading || isPublic || user) return;
    const nextParam = encodeURIComponent(pathname || '/');
    router.replace(`/auth?next=${nextParam}`);
  }, [loading, isPublic, user, pathname, router]);

  if (!isPublic && (loading || !user)) {
    return (
      <div className="container" style={{ paddingTop: '3rem', paddingBottom: '3rem' }}>
        <div className="stack-md" style={{ maxWidth: '480px', marginInline: 'auto' }}>
          <div className="skeleton" style={{ height: '16px', width: '140px' }} />
          <div className="skeleton" style={{ height: '40px', width: '100%' }} />
          <div className="skeleton" style={{ height: '20px', width: '75%' }} />
        </div>
      </div>
    );
  }

  return <>{children}</>;
}
