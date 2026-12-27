import Link from "next/link";
import { StudioWordmark } from "@/components/studio/brand";
import { pillDark } from "@/components/studio/styles";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-3xl items-center px-4 py-12 sm:px-8">
      <section className="w-full rounded-hero bg-sage p-6 sm:p-10">
        <StudioWordmark />
        <h1 className="mt-8 text-display-sm sm:text-display">Page not found</h1>
        <p className="mt-2 max-w-md text-body-lg">This page may have moved. Head back to Manabi to continue.</p>
        <Link href="/" className={pillDark + " mt-6"}>
          Back to Manabi
        </Link>
      </section>
    </main>
  );
}
