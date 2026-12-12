import { Suspense } from "react";
import MySubject from "./MySubject";

export const metadata = { title: "My subjects · ExamRadar" };

export default function MyPage() {
  return (
    <Suspense fallback={<p className="mx-auto max-w-6xl px-5 py-10 text-muted">Loading…</p>}>
      <MySubject />
    </Suspense>
  );
}
