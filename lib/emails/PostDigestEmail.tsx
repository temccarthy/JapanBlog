import {
  Column,
  Heading,
  Img,
  Link,
  Row,
  Section,
  Text,
} from "@react-email/components";
import EmailLayout from "./EmailLayout";
import * as s from "./styles";

export interface PostDigestEntry {
  title: string;
  excerpt: string;
  url: string;
  photoUrl?: string;
}

export interface PostDigestEmailProps {
  posts: PostDigestEntry[];
  manageUrl: string;
}

// Each post is a row: a square thumbnail beside its title and excerpt,
// like the site's timeline cards, so a busy week stays a short email.
const THUMB = 104;

export default function PostDigestEmail({
  posts,
  manageUrl,
}: PostDigestEmailProps) {
  const postWord = posts.length === 1 ? "post" : "posts";
  return (
    <EmailLayout
      preview={`${posts.length} new ${postWord} this week from Tim goes to Japan`}
      footer={
        <>
          You&apos;re getting this because you subscribed to the weekly
          digest.{" "}
          <Link href={manageUrl} style={s.footerLink}>
            Manage your subscription
          </Link>
        </>
      }
    >
      <Text style={s.eyebrow}>Weekly digest</Text>
      <Heading style={s.heading}>
        {posts.length} new {postWord} this week
      </Heading>
      {posts.map((post, index) => (
        <Section
          key={post.url}
          style={index === 0 ? firstEntry : { ...entry, ...s.entryDivider }}
        >
          <Row>
            {post.photoUrl && (
              <Column
                width={THUMB + 16}
                style={{ verticalAlign: "top", width: `${THUMB + 16}px` }}
              >
                <Img
                  src={post.photoUrl}
                  alt=""
                  width={THUMB}
                  height={THUMB}
                  style={thumb}
                />
              </Column>
            )}
            <Column style={{ verticalAlign: "top" }}>
              <Heading as="h2" style={s.entryHeading}>
                {post.title}
              </Heading>
              <Text style={entryExcerpt}>{post.excerpt}</Text>
              <Link href={post.url} style={s.entryLink}>
                Read the post →
              </Link>
            </Column>
          </Row>
        </Section>
      ))}
    </EmailLayout>
  );
}

PostDigestEmail.PreviewProps = {
  posts: [
    {
      title: "A rainy weekend in Nagasaki",
      excerpt:
        "The typhoon rolled through on Saturday, so we spent most of the " +
        "weekend indoors watching the harbor from the apartment window.",
      url: "https://example.com/posts/ab12cd34",
      photoUrl: "https://example.com/harbor-photo.jpg",
    },
    {
      title: "First day back at school",
      excerpt:
        "The kids were far more curious about my lunch than my lesson plan, " +
        "which felt like a fair trade.",
      url: "https://example.com/posts/ef56gh78",
    },
  ],
  manageUrl: "https://example.com/subscriptions/manage?token=preview",
} satisfies PostDigestEmailProps;

const firstEntry = {
  padding: "4px 0 18px",
};

const entry = {
  padding: "18px 0",
};

const thumb = {
  borderRadius: "10px",
  display: "block",
  height: `${THUMB}px`,
  objectFit: "cover" as const,
  width: `${THUMB}px`,
};

const entryExcerpt = {
  color: s.colors.ink,
  fontSize: "15px",
  lineHeight: "1.65",
  margin: "0 0 6px",
};
