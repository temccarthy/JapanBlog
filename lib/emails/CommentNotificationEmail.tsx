import { Heading, Link, Section, Text } from "@react-email/components";
import EmailLayout from "./EmailLayout";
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
    <EmailLayout
      preview={`${commentAuthorName} commented on "${postTitle}"`}
      footer="You're getting this because comment notifications are set to instant. Change this anytime in the admin panel."
    >
      <Text style={s.eyebrow}>New comment</Text>
      <Heading style={s.heading}>
        {commentAuthorName} commented on {postTitle}
      </Heading>
      <Section style={{ ...s.quoteBlock, margin: "0 0 24px" }}>
        <Text style={s.quoteText}>{commentBody}</Text>
      </Section>
      <Section style={s.buttonSection}>
        <Link href={commentUrl} style={s.button}>
          View and reply
        </Link>
      </Section>
    </EmailLayout>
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
