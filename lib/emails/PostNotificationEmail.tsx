import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Img,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";

export interface PostNotificationEmailProps {
  postTitle: string;
  excerpt: string;
  postUrl: string;
  manageUrl: string;
  // The post's representative (lowest-position) photo, same one used as
  // its thumbnail on the timeline/admin list (lib/posts.ts's
  // getRepresentativePhotosByPost) — undefined for a post with no photos.
  photoUrl?: string;
}

export default function PostNotificationEmail({
  postTitle,
  excerpt,
  postUrl,
  manageUrl,
  photoUrl,
}: PostNotificationEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>{postTitle} — a new post from Tim goes to Japan</Preview>
      <Body style={main}>
        <Container style={container}>
          <Text style={eyebrow}>New post</Text>
          {photoUrl && (
            <Img
              src={photoUrl}
              alt=""
              width={416}
              height={240}
              style={photo}
            />
          )}
          <Heading style={heading}>{postTitle}</Heading>
          <Text style={body}>{excerpt}</Text>
          <Section style={buttonSection}>
            <Link href={postUrl} style={button}>
              Read the full post
            </Link>
          </Section>
          <Hr style={hr} />
          <Text style={footer}>
            You&apos;re getting this because you subscribed to new post
            notifications.{" "}
            <Link href={manageUrl} style={footerLink}>
              Manage your subscription
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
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

const main = {
  backgroundColor: "#f4f7fb",
  fontFamily:
    '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
  padding: "32px 0",
};

const container = {
  backgroundColor: "#ffffff",
  borderRadius: "16px",
  margin: "0 auto",
  maxWidth: "480px",
  padding: "32px",
};

const eyebrow = {
  color: "#2e6fde",
  fontSize: "13px",
  fontWeight: 700,
  letterSpacing: "0.04em",
  margin: "0 0 8px",
  textTransform: "uppercase" as const,
};

const photo = {
  borderRadius: "12px",
  margin: "0 0 20px",
  objectFit: "cover" as const,
  width: "100%",
};

const heading = {
  color: "#1b2430",
  fontSize: "24px",
  fontWeight: 800,
  lineHeight: "1.3",
  margin: "0 0 16px",
};

const body = {
  color: "#1b2430",
  fontSize: "16px",
  lineHeight: "1.6",
  margin: "0 0 24px",
};

const buttonSection = {
  margin: "0 0 24px",
};

const button = {
  backgroundColor: "#2e6fde",
  borderRadius: "10px",
  color: "#ffffff",
  display: "inline-block",
  fontSize: "15px",
  fontWeight: 700,
  padding: "12px 20px",
  textDecoration: "none",
};

const hr = {
  borderColor: "#e1e8f0",
  margin: "24px 0",
};

const footer = {
  color: "#5b6b7c",
  fontSize: "13px",
  lineHeight: "1.6",
  margin: 0,
};

const footerLink = {
  color: "#5b6b7c",
  textDecoration: "underline",
};
