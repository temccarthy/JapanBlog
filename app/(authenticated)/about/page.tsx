import type { Metadata } from "next";
import SanitizedMarkdown from "@/lib/sanitize";
import { CameraIcon } from "@/components/icons";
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

Email: ${email}

US phone number (still works): ${usPhone}

or by WhatsApp under my US phone number.
`;

  return (
    <main className="mx-auto max-w-3xl w-full px-4 md:px-6 py-8 md:py-12">
      <div className="flex flex-col md:flex-row-reverse md:items-start gap-6 md:gap-10">
        {/* Placeholder for a real profile photo, picked later. */}
        <div className="size-28 md:size-40 rounded-full mx-auto md:mx-0 shrink-0 bg-gradient-to-br from-[#cfe4fb] to-[#6fa8dc] flex items-center justify-center text-white/80">
          <CameraIcon className="size-9 md:size-11" />
        </div>
        <div className="min-w-0 flex-1">
          <SanitizedMarkdown body={aboutContent} />
        </div>
      </div>
      <p className="mt-10 text-center text-xs text-[color:var(--color-subtle)]">
        v{packageJson.version}
      </p>
    </main>
  );
}
