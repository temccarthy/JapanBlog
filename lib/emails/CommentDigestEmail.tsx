import { Heading, Link, Section, Text } from "@react-email/components";
import EmailLayout from "./EmailLayout";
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
    <EmailLayout
      preview={`${comments.length} new ${commentWord} on Tim goes to Japan`}
      footer="You're getting this because comment notifications are set to a digest. Change this anytime in the admin panel."
    >
      <Text style={s.eyebrow}>Comment digest</Text>
      <Heading style={s.heading}>
        {comments.length} new {commentWord}
      </Heading>
      {comments.map((comment, index) => (
        <Section
          key={comment.url}
          style={index === 0 ? firstEntry : { ...entry, ...s.entryDivider }}
        >
          <Text style={entryMeta}>
            <strong style={{ color: s.colors.ink }}>
              {comment.authorName}
            </strong>{" "}
            on {comment.postTitle}
          </Text>
          <Section style={{ ...s.quoteBlock, margin: "0 0 10px" }}>
            <Text style={s.quoteText}>{comment.body}</Text>
          </Section>
          <Link href={comment.url} style={s.entryLink}>
            View and reply →
          </Link>
        </Section>
      ))}
    </EmailLayout>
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

const firstEntry = {
  padding: "4px 0 18px",
};

const entry = {
  padding: "18px 0",
};

const entryMeta = {
  color: s.colors.subtle,
  fontSize: "14px",
  lineHeight: "1.5",
  margin: "0 0 8px",
};
