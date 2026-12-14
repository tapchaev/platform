import { PublishedLesson, publishedLessonMetadata } from "../../../../../lib/content/published-course";

export const dynamic = "force-dynamic";

type LessonParams = { params: Promise<{ branchId: string; lessonId: string }> };

export async function generateMetadata({ params }: LessonParams) {
  const { branchId, lessonId } = await params;
  return publishedLessonMetadata(branchId, lessonId);
}

export default async function LessonPage({ params }: LessonParams) {
  const { branchId, lessonId } = await params;
  return <PublishedLesson branchId={branchId} lessonId={lessonId} />;
}
