'use client';

import React from 'react';
import dynamic from 'next/dynamic';

const LiveOperationsMap = dynamic(
  () => import('@/components/map/LiveOperationsMap').then((m) => m.LiveOperationsMap),
  { ssr: false, loading: () => <div className="h-[720px] bg-slate-100 rounded-xl animate-pulse" /> }
);

export default function LiveTrackingPage() {
  return (
    <div className="space-y-4">
      <LiveOperationsMap heightClass="h-[calc(100vh-11rem)]" />
    </div>
  );
}

