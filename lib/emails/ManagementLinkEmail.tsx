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

// Doubles as the "resend my link" email (003-subscriptions/plan.md §4) —
// the same link works whether the reader just asked for it again or is
// seeing it for the first time since confirming.
export interface ManagementLinkEmailProps {
  manageUrl: string;
}

export default function ManagementLinkEmail({
  manageUrl,
}: ManagementLinkEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Your subscription link for Tim goes to Japan</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Text style={s.eyebrow}>Your subscription</Text>
          <Heading style={s.heading}>Manage your subscription</Heading>
          <Text style={s.body}>
            Use the link below to change how often you hear from us, or
            unsubscribe entirely.
          </Text>
          <Section style={s.buttonSection}>
            <Link href={manageUrl} style={s.button}>
              Manage your subscription
            </Link>
          </Section>
          <Hr style={s.hr} />
          <Text style={s.footer}>
            If you didn&apos;t request this link, you can safely ignore this
            email.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

ManagementLinkEmail.PreviewProps = {
  manageUrl: "https://example.com/subscriptions/manage?token=preview",
} satisfies ManagementLinkEmailProps;
