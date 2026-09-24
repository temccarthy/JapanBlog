import type { Metadata } from "next";
import Image from "next/image";
import SanitizedMarkdown from "@/lib/sanitize";
import packageJson from "@/package.json";

export const metadata: Metadata = {
  title: "About",
};

export default function AboutPage() {
  const email = process.env.AUTHOR_EMAIL ?? "";
  const usPhone = process.env.AUTHOR_PHONE_US ?? "";

  // Contact details are env vars, not hardcoded — this repo is public.
  // Location is kept to prefecture level for the same reason.
  const aboutContent = `
I'm Tim, currently an Assistant Language Teacher (ALT) on the JET Programme living in rural Nagasaki, Japan.
This website is meant to serve as a blog of my time here, while also allowing me to continue working on my development skills.
If you have any questions or comments, site feedback, or just wanna chat, you can reach out via:

Email: [${email}](mailto:${email})

US phone number (still works): ${usPhone}

or by WhatsApp under my US phone number.
`;

  return (
    <main className="page-fade-in mx-auto max-w-3xl w-full px-4 md:px-6 py-8 md:py-12">
      <div className="flex flex-col md:flex-row-reverse md:items-start gap-6 md:gap-10">
        <div className="relative size-28 md:size-40 rounded-full mx-auto md:mx-0 shrink-0 overflow-hidden">
          <Image
            src="/self.jpg"
            alt="Tim"
            fill
            sizes="(max-width: 768px) 112px, 160px"
            className="object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <SanitizedMarkdown body={aboutContent} />
          <p className="mt-4 text-sm text-[color:var(--color-subtle)]">
            Some posts include YouTube videos. Watching one is visible to
            YouTube — I use their privacy-enhanced embed and don&apos;t load
            the player until you actually tap play, but it&apos;s still
            YouTube&apos;s video once it starts.
          </p>
        </div>
      </div>
      <p className="mt-10 text-center text-xs text-[color:var(--color-subtle)]">
        Site version v{packageJson.version}
      </p>
    </main>
  );
}
