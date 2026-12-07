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

export default function PostDigestEmail({
  posts,
  manageUrl,
}: PostDigestEmailProps) {
  const postWord = posts.length === 1 ? "post" : "posts";
  return (
    <Html>
      <Head />
      <Preview>{`${posts.length} new ${postWord} this week from Tim goes to Japan`}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Text style={s.eyebrow}>Weekly digest</Text>
          <Heading style={s.heading}>
            {posts.length} new {postWord} this week
          </Heading>
          {posts.map((post, index) => (
            <Section key={post.url} style={entrySection}>
              {post.photoUrl && (
                <Img
                  src={post.photoUrl}
                  alt=""
                  width={416}
                  height={200}
                  style={s.photo}
                />
              )}
              <Heading as="h2" style={entryHeading}>
                {post.title}
              </Heading>
              <Text style={entryExcerpt}>{post.excerpt}</Text>
              <Link href={post.url} style={entryLink}>
                Read the full post →
              </Link>
              {index < posts.length - 1 && <Hr style={s.hr} />}
            </Section>
          ))}
          <Hr style={s.hr} />
          <Text style={s.footer}>
            You&apos;re getting this because you subscribed to the weekly
            digest.{" "}
            <Link href={manageUrl} style={s.footerLink}>
              Manage your subscription
            </Link>
          </Text>
        </Container>
      </Body>
    </Html>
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

const entrySection = {
  margin: "0 0 8px",
};

const entryHeading = {
  color: "#1f2328",
  fontSize: "18px",
  fontWeight: 700,
  lineHeight: "1.3",
  margin: "0 0 8px",
};

const entryExcerpt = {
  color: "#1f2328",
  fontSize: "15px",
  lineHeight: "1.6",
  margin: "0 0 8px",
};

const entryLink = {
  color: "#2b4a78",
  fontSize: "14px",
  fontWeight: 700,
  textDecoration: "none",
};
