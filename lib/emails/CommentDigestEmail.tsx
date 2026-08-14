import {
  Body,
  Container,
  Head,
  Heading,
  Hr,
  Html,
  Link,
  Preview,
  Section,
  Text,
} from "@react-email/components";
import * as s from "./styles";

export interface CommentDigestEntry {
  postTitle: string;
  authorName: string;
  body: string;
  url: string;
}

export interface CommentDigestEmailProps {
  comments: CommentDigestEntry[];
}

export default function CommentDigestEmail({
  comments,
}: CommentDigestEmailProps) {
  const commentWord = comments.length === 1 ? "comment" : "comments";
  return (
    <Html>
      <Head />
      <Preview>{`${comments.length} new ${commentWord} on Tim goes to Japan`}</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Text style={s.eyebrow}>Comment digest</Text>
          <Heading style={s.heading}>
            {comments.length} new {commentWord}
          </Heading>
          {comments.map((comment, index) => (
            <Section key={comment.url} style={entrySection}>
              <Text style={entryMeta}>
                {comment.authorName} on &quot;{comment.postTitle}&quot;
              </Text>
              <Section style={quoteBlock}>
                <Text style={quoteText}>{comment.body}</Text>
              </Section>
              <Link href={comment.url} style={entryLink}>
                View &amp; reply →
              </Link>
              {index < comments.length - 1 && <Hr style={s.hr} />}
            </Section>
          ))}
          <Hr style={s.hr} />
          <Text style={s.footer}>
            You&apos;re getting this because comment notifications are set to
            a digest. Change this anytime in the admin panel.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

CommentDigestEmail.PreviewProps = {
  comments: [
    {
      postTitle: "A rainy weekend in Nagasaki",
      authorName: "Mom",
      body: "Glad you stayed dry! Send more harbor photos when it clears up.",
      url: "https://example.com/posts/ab12cd34#comment-1",
    },
    {
      postTitle: "First day back at school",
      authorName: "Dave",
      body: "Sounds like the lunch was the real lesson plan.",
      url: "https://example.com/posts/ef56gh78#comment-2",
    },
  ],
} satisfies CommentDigestEmailProps;

const entrySection = {
  margin: "0 0 8px",
};

const entryMeta = {
  color: "#5b6b7c",
  fontSize: "13px",
  fontWeight: 700,
  margin: "0 0 8px",
};

const quoteBlock = {
  backgroundColor: "#f4f7fb",
  borderLeft: "3px solid #2e6fde",
  borderRadius: "8px",
  margin: "0 0 8px",
  padding: "16px 20px",
};

const quoteText = {
  color: "#1b2430",
  fontSize: "15px",
  fontStyle: "italic" as const,
  lineHeight: "1.6",
  margin: 0,
};

const entryLink = {
  color: "#2e6fde",
  fontSize: "14px",
  fontWeight: 700,
  textDecoration: "none",
};
