import { PublishedLesson, publishedLessonMetadata } from "../../../../../lib/content/published-course";

export const dynamic = "force-dynamic";

type LessonParams = { params: Promise<{ lessonId: string }> };

export async function generateMetadata({ params }: LessonParams) {
  const { lessonId } = await params;
  return publishedLessonMetadata("linux", lessonId);
}

export default async function LinuxLessonPage({ params }: LessonParams) {
  const { lessonId } = await params;
  return <PublishedLesson branchId="linux" lessonId={lessonId} />;
}
