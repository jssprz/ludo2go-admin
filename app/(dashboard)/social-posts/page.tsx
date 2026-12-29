import { isSocialPostStatus, listSocialPosts } from '@/lib/social-posts';
import { SocialPostsManager } from './social-posts-manager';

export const metadata = {
  title: 'Social Posts',
  description: 'Review and approve customer social posts',
};

type SocialPostsPageProps = {
  searchParams: Promise<{ status?: string; page?: string }>;
};

export default async function SocialPostsPage({ searchParams }: SocialPostsPageProps) {
  const params = await searchParams;
  const status = isSocialPostStatus(params.status) ? params.status : undefined;
  const page = Number(params.page);

  const data = await listSocialPosts({ status, page: Number.isInteger(page) && page > 0 ? page : 1 });

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Social Posts</h1>
        <p className="text-sm text-muted-foreground">
          Review customer posts. Approving a post awards its loyalty points.
        </p>
      </div>

      <SocialPostsManager data={data} status={status} />
    </div>
  );
}
