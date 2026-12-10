import { Heading, Img, Link, Section, Text } from "@react-email/components";
import EmailLayout from "./EmailLayout";
import * as s from "./styles";

export interface PostNotificationEmailProps {
  postTitle: string;
  excerpt: string;
  postUrl: string;
  manageUrl: string;
  // The post's representative (lowest-position) photo, same one used as
  // its thumbnail on the timeline/admin list (lib/posts.ts's
  // getRepresentativeMediaByPost) — undefined for a post with no photos.
  photoUrl?: string;
  // Shared by notifyPostPublished and notifyGalleryPublished
  // (010-galleries/plan.md §9) — swaps the wording that differs between
  // the two ("New post" vs "New gallery", etc.) without a second, nearly
  // identical email template.
  kind?: "post" | "gallery";
}

export default function PostNotificationEmail({
  postTitle,
  excerpt,
  postUrl,
  manageUrl,
  photoUrl,
  kind = "post",
}: PostNotificationEmailProps) {
  const noun = kind === "gallery" ? "gallery" : "post";
  return (
    <EmailLayout
      preview={`${postTitle} — a new ${noun} from Tim goes to Japan`}
      footer={
        <>
          You&apos;re getting this because you subscribed to new posts.{" "}
          <Link href={manageUrl} style={s.footerLink}>
            Manage your subscription
          </Link>
        </>
      }
    >
      <Text style={s.eyebrow}>New {noun}</Text>
      {photoUrl && (
        <Img src={photoUrl} alt="" width={416} height={240} style={s.photo} />
      )}
      <Heading style={s.heading}>{postTitle}</Heading>
      <Text style={s.body}>{excerpt}</Text>
      <Section style={s.buttonSection}>
        <Link href={postUrl} style={s.button}>
          {kind === "gallery" ? "View the gallery" : "Read the full post"}
        </Link>
      </Section>
    </EmailLayout>
  );
}

PostNotificationEmail.PreviewProps = {
  postTitle: "A rainy weekend in Nagasaki",
  excerpt:
    "The typhoon rolled through on Saturday, so we spent most of the weekend " +
    "indoors watching the harbor from the apartment window.",
  postUrl: "https://example.com/posts/ab12cd34",
  manageUrl: "https://example.com/subscriptions/manage?token=preview",
  photoUrl: "https://example.com/harbor-photo.jpg",
} satisfies PostNotificationEmailProps;
