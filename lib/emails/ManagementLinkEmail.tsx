import { Heading, Link, Section, Text } from "@react-email/components";
import EmailLayout from "./EmailLayout";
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
    <EmailLayout
      preview="Your subscription link for Tim goes to Japan"
      footer="If you didn't ask for this link, you can ignore this email."
    >
      <Text style={s.eyebrow}>Your subscription</Text>
      <Heading style={s.heading}>Manage your subscription</Heading>
      <Text style={s.body}>
        Use the button below to change how often you hear from us, or to
        unsubscribe.
      </Text>
      <Section style={s.buttonSection}>
        <Link href={manageUrl} style={s.button}>
          Manage your subscription
        </Link>
      </Section>
    </EmailLayout>
  );
}

ManagementLinkEmail.PreviewProps = {
  manageUrl: "https://example.com/subscriptions/manage?token=preview",
} satisfies ManagementLinkEmailProps;
