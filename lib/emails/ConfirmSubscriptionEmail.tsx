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

export interface ConfirmSubscriptionEmailProps {
  confirmUrl: string;
}

export default function ConfirmSubscriptionEmail({
  confirmUrl,
}: ConfirmSubscriptionEmailProps) {
  return (
    <Html>
      <Head />
      <Preview>Confirm your subscription to Tim goes to Japan</Preview>
      <Body style={s.main}>
        <Container style={s.container}>
          <Text style={s.eyebrow}>One quick step</Text>
          <Heading style={s.heading}>Confirm your subscription</Heading>
          <Text style={s.body}>
            Click below to start receiving new post notifications from Tim
            goes to Japan.
          </Text>
          <Section style={s.buttonSection}>
            <Link href={confirmUrl} style={s.button}>
              Confirm subscription
            </Link>
          </Section>
          <Hr style={s.hr} />
          <Text style={s.footer}>
            If you didn&apos;t request this, you can safely ignore this
            email — nothing happens until you click the link above.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

ConfirmSubscriptionEmail.PreviewProps = {
  confirmUrl: "https://example.com/subscriptions/confirm?token=preview",
} satisfies ConfirmSubscriptionEmailProps;
