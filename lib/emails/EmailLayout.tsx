import type { ReactNode } from "react";
import {
  Body,
  Column,
  Container,
  Head,
  Html,
  Img,
  Preview,
  Row,
  Section,
  Text,
} from "@react-email/components";
import * as s from "./styles";

// The torii is a hosted PNG (scripts/generate-email-torii.mjs) because
// Gmail strips inline SVG. It's served from the production site, the same
// origin email links use (lib/request-origin.ts), and is exempt from the
// password gate in proxy.ts since a mail client has no session. With no
// production URL (local dev) the mark is left out rather than pointing a
// reader's mail client at localhost.
function toriiUrl(): string | undefined {
  const host = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  return host ? `https://${host}/email-torii.png` : undefined;
}

// Every email's frame: the "Tim goes to Japan" masthead on the shell, the
// white card holding the message, the torii sign-off that also closes a
// post on the site (components/SignOff.tsx), and a footer under the card.
export default function EmailLayout({
  preview,
  footer,
  children,
}: {
  preview: string;
  footer: ReactNode;
  children: ReactNode;
}) {
  const torii = toriiUrl();
  return (
    <Html>
      <Head />
      <Preview>{preview}</Preview>
      <Body style={s.main}>
        <Section style={s.frame}>
          <Text style={s.masthead}>
            {torii && (
              <Img
                src={torii}
                alt=""
                width={22}
                height={22}
                style={s.mastheadMark}
              />
            )}
            Tim goes to Japan
          </Text>
        </Section>
        <Container style={s.container}>
          {children}
          {torii && (
            <Section style={{ margin: "30px 0 0" }}>
              <Row>
                <Column style={{ verticalAlign: "middle" }}>
                  <div style={s.signOffLine}>&nbsp;</div>
                </Column>
                <Column
                  width={48}
                  align="center"
                  style={{ verticalAlign: "middle", width: "48px" }}
                >
                  <Img
                    src={torii}
                    alt=""
                    width={20}
                    height={20}
                    style={{ display: "inline-block" }}
                  />
                </Column>
                <Column style={{ verticalAlign: "middle" }}>
                  <div style={s.signOffLine}>&nbsp;</div>
                </Column>
              </Row>
            </Section>
          )}
        </Container>
        <Section style={s.frame}>
          <Text style={s.footer}>{footer}</Text>
        </Section>
      </Body>
    </Html>
  );
}
