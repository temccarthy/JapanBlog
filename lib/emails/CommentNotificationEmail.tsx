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

export interface CommentNotificationEmailProps {
  postTitle: string;
  commentAuthorName: string;
  commentBody: string;
  commentUrl: string;
}

export default function CommentNotificationEmail({
  postTitle,
  commentAuthorName,
  commentBody,
  commentUrl,
}: CommentNotificationEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>
        {commentAuthorName} commented on &quot;{postTitle}&quot;
      </Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Text style={s.eyebrow}>New comment</Text>
          <Heading style={s.heading}>
            {commentAuthorName} commented on &quot;{postTitle}&quot;
          </Heading>
          <Section style={quoteBlock}>
            <Text style={quoteText}>{commentBody}</Text>
          </Section>
          <Section style={s.buttonSection}>
            <Link href={commentUrl} style={s.button}>
              View &amp; reply
            </Link>
          </Section>
          <Hr style={s.hr} />
          <Text style={s.footer}>
            You&apos;re getting this because comment notifications are set to
            instant. Change this anytime in the admin panel.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

CommentNotificationEmail.PreviewProps = {
  postTitle: "A rainy weekend in Nagasaki",
  commentAuthorName: "Mom",
  commentBody:
    "Glad you stayed dry! Send more photos of the harbor when the weather " +
    "clears up.",
  commentUrl: "https://example.com/posts/ab12cd34#comment-1",
} satisfies CommentNotificationEmailProps;

const quoteBlock = {
  backgroundColor: "#f3f3f1",
  borderLeft: "3px solid #2b4a78",
  borderRadius: "8px",
  margin: "0 0 24px",
  padding: "16px 20px",
};

const quoteText = {
  color: "#1f2328",
  fontSize: "15px",
  fontStyle: "italic" as const,
  lineHeight: "1.6",
  margin: 0,
};
