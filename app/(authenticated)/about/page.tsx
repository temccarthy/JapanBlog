import type { Metadata } from "next";
import Image from "next/image";
import SanitizedMarkdown from "@/lib/sanitize";
import packageJson from "@/package.json";
import { buttonClasses } from "@/components/Button";
import { MailIcon, MessageIcon, PhoneIcon } from "@/components/icons";

export const metadata: Metadata = {
  title: "About",
};

export default function AboutPage() {
  const email = process.env.AUTHOR_EMAIL ?? "";
  const usPhone = process.env.AUTHOR_PHONE_US ?? "";

  // Contact details are env vars, not hardcoded — this repo is public.
  // Location is kept to prefecture level for the same reason.
  // Digits only, for tel: and wa.me. A bare 10-digit US number gets its
  // country code; anything else is assumed to already carry one.
  const phoneDigits = usPhone.replace(/\D/g, "");
  const internationalDigits = phoneDigits.length === 10 ? `1${phoneDigits}` : phoneDigits;

  const aboutContent = `
I'm Tim, currently an Assistant Language Teacher (ALT) on the JET Programme living in rural Nagasaki, Japan.
This website is meant to serve as a blog of my time here, while also allowing me to continue working on my development skills.
If you have any questions or comments, site feedback, or just wanna chat, you can reach out:
`;

  // One row at every width: equal-width on phones, natural width from sm up.
  const contactButton = buttonClasses({
    variant: "ghost",
    size: "sm",
    className: "flex-1 min-w-0 px-2 gap-1.5 sm:flex-none sm:px-4 sm:gap-2",
  });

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
          <h1 className="text-2xl mb-3">About me</h1>
          <SanitizedMarkdown body={aboutContent} />
          {/* A row is only shown when its value is configured, so a missing
              env var never leaves an empty "Email:" line. */}
          <div className="mt-4 flex gap-2">
            {email && (
              <a href={`mailto:${email}`} className={contactButton}>
                <MailIcon className="size-[18px]" />
                Email
              </a>
            )}
            {internationalDigits && (
              <>
                <a
                  href={`tel:+${internationalDigits}`}
                  className={contactButton}
                >
                  <PhoneIcon className="size-[18px]" />
                  Call
                </a>
                <a
                  href={`https://wa.me/${internationalDigits}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={contactButton}
                >
                  <MessageIcon className="size-[18px]" />
                  WhatsApp
                </a>
              </>
            )}
          </div>
          <p className="mt-4 text-sm text-[color:var(--color-subtle)]">
            Some posts include YouTube videos. Watching one is visible to
            YouTube, but I am trying to keep this site as private as possible.
          </p>
        </div>
      </div>
      <p className="mt-10 text-center text-xs text-[color:var(--color-subtle)]">
        Site version v{packageJson.version} ·{" "}
        <a
          href="https://github.com/temccarthy/JapanBlog"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-2 hover:text-[color:var(--color-ink)]"
        >
          Source on GitHub
        </a>
      </p>
    </main>
  );
}
