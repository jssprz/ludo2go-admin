'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import type { SocialPostStatus } from '@/lib/social-posts';

type SocialPostRow = {
  id: string;
  caption: string;
  image: string | null;
  moderationStatus: SocialPostStatus;
  moderationNote: string | null;
  moderatedAt: Date | null;
  createdAt: Date;
  customer: { id: string; email: string; firstName: string | null; lastName: string | null };
  itemTags: { id: string; product: { id: string; name: string; slug: string } | null }[];
  moderatedByAdminUser: { id: string; firstName: string | null; lastName: string | null; email: string } | null;
};

type SocialPostsData = {
  posts: SocialPostRow[];
  total: number;
  page: number;
  pageSize: number;
  counts: Record<SocialPostStatus | 'all', number>;
};

const STATUS_LABELS: Record<SocialPostStatus, string> = {
  pending: 'Pending',
  approved: 'Approved',
  rejected: 'Rejected',
};

const TAB_VALUES = ['all', 'pending', 'approved', 'rejected'] as const;

async function readErrorMessage(response: Response, fallback: string) {
  const body = await response.json().catch(() => null);
  return body?.error ?? fallback;
}

function customerName(customer: SocialPostRow['customer']) {
  const name = [customer.firstName, customer.lastName].filter(Boolean).join(' ');
  return name || customer.email;
}

export function SocialPostsManager({ data, status }: { data: SocialPostsData; status?: SocialPostStatus }) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectNote, setRejectNote] = useState('');

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize));

  const navigate = (nextStatus: string, page = 1) => {
    const query = new URLSearchParams();
    if (nextStatus !== 'all') query.set('status', nextStatus);
    if (page > 1) query.set('page', String(page));
    const qs = query.toString();
    router.push(qs ? `/social-posts?${qs}` : '/social-posts');
  };

  const moderate = async (post: SocialPostRow, nextStatus: SocialPostStatus, note?: string) => {
    setBusyId(post.id);
    setError(null);
    const response = await fetch(`/api/social-posts/${post.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status: nextStatus, note }),
    });
    setBusyId(null);
    if (!response.ok) {
      setError(await readErrorMessage(response, 'Failed to update social post'));
      return;
    }
    setRejectingId(null);
    setRejectNote('');
    router.refresh();
  };

  return (
    <div className="space-y-4">
      <Tabs value={status ?? 'all'} onValueChange={(value) => navigate(value)}>
        <TabsList>
          {TAB_VALUES.map((value) => (
            <TabsTrigger key={value} value={value}>
              {value === 'all' ? 'All' : STATUS_LABELS[value]} ({data.counts[value]})
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      {error && <p className="text-sm text-destructive">{error}</p>}

      {data.posts.length === 0 ? (
        <p className="text-sm text-muted-foreground">No social posts found.</p>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {data.posts.map((post) => {
            const busy = busyId === post.id;
            const approved = post.moderationStatus === 'approved';
            return (
              <Card key={post.id}>
                <CardHeader className="flex flex-row items-start justify-between gap-2 space-y-0">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{customerName(post.customer)}</p>
                    <p className="truncate text-xs text-muted-foreground">{post.customer.email}</p>
                  </div>
                  <Badge variant={post.moderationStatus === 'pending' ? 'secondary' : 'outline'}>
                    {STATUS_LABELS[post.moderationStatus]}
                  </Badge>
                </CardHeader>
                <CardContent className="space-y-3">
                  {post.image && (
                    <img src={post.image} alt="" className="aspect-square w-full rounded-md object-cover" />
                  )}
                  <p className="whitespace-pre-line text-sm">{post.caption}</p>

                  {post.itemTags.length > 0 && (
                    <div className="flex flex-wrap gap-1">
                      {post.itemTags.map((tag) =>
                        tag.product ? (
                          <Badge key={tag.id} variant="outline">
                            {tag.product.name}
                          </Badge>
                        ) : null
                      )}
                    </div>
                  )}

                  <p className="text-xs text-muted-foreground">
                    Submitted {new Date(post.createdAt).toLocaleString()}
                    {post.moderatedAt && ` · Moderated ${new Date(post.moderatedAt).toLocaleString()}`}
                    {post.moderatedByAdminUser &&
                      ` by ${[post.moderatedByAdminUser.firstName, post.moderatedByAdminUser.lastName]
                        .filter(Boolean)
                        .join(' ') || post.moderatedByAdminUser.email}`}
                  </p>
                  {post.moderationNote && <p className="text-xs italic text-muted-foreground">“{post.moderationNote}”</p>}

                  {post.moderationStatus !== 'approved' && (
                    <div className="flex gap-2">
                      <Button size="sm" disabled={busy} onClick={() => moderate(post, 'approved')}>
                        Approve
                      </Button>
                      {post.moderationStatus === 'pending' && (
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={busy}
                          onClick={() => {
                            setRejectingId(post.id);
                            setRejectNote('');
                          }}
                        >
                          Reject
                        </Button>
                      )}
                    </div>
                  )}

                  {approved && <p className="text-xs text-muted-foreground">Approved posts keep their awarded points.</p>}

                  {rejectingId === post.id && (
                    <div className="space-y-2">
                      <Textarea
                        placeholder="Reason for rejection (optional)"
                        value={rejectNote}
                        onChange={(event) => setRejectNote(event.target.value)}
                      />
                      <div className="flex gap-2">
                        <Button size="sm" variant="destructive" disabled={busy} onClick={() => moderate(post, 'rejected', rejectNote)}>
                          Confirm reject
                        </Button>
                        <Button size="sm" variant="ghost" disabled={busy} onClick={() => setRejectingId(null)}>
                          Cancel
                        </Button>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {data.total > data.pageSize && (
        <div className="flex items-center justify-end gap-2">
          <Button size="sm" variant="outline" disabled={data.page <= 1} onClick={() => navigate(status ?? 'all', data.page - 1)}>
            Previous
          </Button>
          <span className="text-sm text-muted-foreground">
            Page {data.page} of {totalPages}
          </span>
          <Button size="sm" variant="outline" disabled={data.page >= totalPages} onClick={() => navigate(status ?? 'all', data.page + 1)}>
            Next
          </Button>
        </div>
      )}
    </div>
  );
}
