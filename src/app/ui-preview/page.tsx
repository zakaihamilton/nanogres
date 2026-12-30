import { notFound } from "next/navigation";
import PreviewClient from "./preview-client";

export const metadata = {
  title: "UI preview · Nanogres",
};

export default async function UiPreviewPage({
  searchParams,
}: {
  searchParams: Promise<{ screen?: string; scenario?: string }>;
}) {
  if (
    process.env.NODE_ENV !== "development" &&
    process.env.VERCEL_ENV !== "preview"
  ) {
    notFound();
  }
  return <PreviewClient initial={await searchParams} />;
}
