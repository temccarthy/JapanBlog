import {
  Column,
  Heading,
  Img,
  Link,
  Row,
  Section,
  Text,
} from "@react-email/components";
import { countNewContent, type ContentSummary } from "@/lib/content-emails";
import EmailLayout from "./EmailLayout";
import * as s from "./styles";

export interface PostDigestEmailProps {
  items: Omit<ContentSummary, "id">[];
  manageUrl: string;
}

// Each post or gallery is a row: a square thumbnail beside its title and excerpt,
// like the site's timeline cards, so a busy week stays a short email.
const THUMB = 104;

export default function PostDigestEmail({
  items,
  manageUrl,
}: PostDigestEmailProps) {
  const thisWeek = `${countNewContent(items)} this week`;
  return (
    <EmailLayout
      preview={`${thisWeek} from Tim goes to Japan`}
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
        {thisWeek}
      </Heading>
      {items.map((item, index) => (
        <Section
          key={item.url}
          style={index === 0 ? firstEntry : { ...entry, ...s.entryDivider }}
        >
          <Row>
            {item.photoUrl && (
              <Column
                width={THUMB + 16}
                style={{ verticalAlign: "top", width: `${THUMB + 16}px` }}
              >
                <Img
                  src={item.photoUrl}
                  alt=""
                  width={THUMB}
                  height={THUMB}
                  style={thumb}
                />
              </Column>
            )}
            <Column style={{ verticalAlign: "top" }}>
              <Heading as="h2" style={s.entryHeading}>
                {item.title}
              </Heading>
              <Text style={entryExcerpt}>{item.excerpt}</Text>
              <Link href={item.url} style={s.entryLink}>
                {item.kind === "gallery" ? "View the gallery →" : "Read the post →"}
              </Link>
            </Column>
          </Row>
        </Section>
      ))}
    </EmailLayout>
  );
}

PostDigestEmail.PreviewProps = {
  items: [
    {
      kind: "post",
      title: "A rainy weekend in Nagasaki",
      excerpt:
        "The typhoon rolled through on Saturday, so we spent most of the " +
        "weekend indoors watching the harbor from the apartment window.",
      url: "https://example.com/posts/ab12cd34",
      photoUrl: "https://example.com/harbor-photo.jpg",
    },
    {
      kind: "gallery",
      title: "Harbor lights",
      excerpt: "An evening walk along the water.",
      url: "https://example.com/galleries/ef56gh78",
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
