import { Heading, Link, Section, Text } from "@react-email/components";
import EmailLayout from "./EmailLayout";
import * as s from "./styles";

export interface ConfirmSubscriptionEmailProps {
  confirmUrl: string;
}

export default function ConfirmSubscriptionEmail({
  confirmUrl,
}: ConfirmSubscriptionEmailProps) {
  return (
    <EmailLayout
      preview="Confirm your subscription to Tim goes to Japan"
      footer="If you didn't ask for this, you can ignore this email. Nothing happens until you click the button."
    >
      <Text style={s.eyebrow}>One quick step</Text>
      <Heading style={s.heading}>Confirm your subscription</Heading>
      <Text style={s.body}>
        Click below to start getting new posts from Tim goes to Japan by
        email.
      </Text>
      <Section style={s.buttonSection}>
        <Link href={confirmUrl} style={s.button}>
          Confirm subscription
        </Link>
      </Section>
    </EmailLayout>
  );
}

ConfirmSubscriptionEmail.PreviewProps = {
  confirmUrl: "https://example.com/subscriptions/confirm?token=preview",
} satisfies ConfirmSubscriptionEmailProps;
