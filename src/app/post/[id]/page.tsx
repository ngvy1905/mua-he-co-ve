import React, { Suspense } from 'react';
import { SinglePostView } from '@/components/public/SinglePostView';

export default function SinglePostPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-sm text-[#65676B] dark:text-[#B0B3B8]">
          Đang tải bài viết...
        </div>
      }
    >
      <SinglePostView />
    </Suspense>
  );
}
