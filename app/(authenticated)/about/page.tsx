import type { Metadata } from "next";
import SanitizedMarkdown from "@/lib/sanitize";
import { CameraIcon } from "@/components/icons";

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
    <main className="mx-auto max-w-2xl w-full px-4 md:px-6 py-8 md:py-12">
      {/* Placeholder for a real profile photo, picked later. */}
      <div className="size-28 md:size-32 rounded-full mb-6 bg-gradient-to-br from-[#cfe4fb] to-[#6fa8dc] flex items-center justify-center text-white/80">
        <CameraIcon className="size-9" />
      </div>
      <SanitizedMarkdown body={aboutContent} />
    </main>
  );
}
