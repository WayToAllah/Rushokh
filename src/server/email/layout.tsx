import { Body, Button, Container, Head, Heading, Hr, Html, Preview, Section, Text } from "@react-email/components";
import type { ReactNode } from "react";

const colors = {
  bg: "#F5F0E2",
  card: "#FFFDF7",
  ink: "#1B2C28",
  soft: "#55665F",
  teal: "#0E332F",
  gold: "#B9924F",
  line: "#E6DDC4",
};

const font = "Tahoma, 'Segoe UI', Arial, sans-serif";

export function EmailLayout({ preview, title, children }: { preview: string; title: string; children: ReactNode }) {
  return (
    <Html lang="ar" dir="rtl">
      <Head />
      <Preview>{preview}</Preview>
      <Body style={{ backgroundColor: colors.bg, fontFamily: font, margin: 0, padding: "32px 12px" }}>
        <Container style={{ maxWidth: 520, margin: "0 auto" }}>
          <Section style={{ textAlign: "center", paddingBottom: 18 }}>
            <Text style={{ margin: 0, fontSize: 26, fontWeight: 700, color: colors.teal, letterSpacing: 1 }}>رسوخ</Text>
            <Text style={{ margin: "4px 0 0", fontSize: 12, color: colors.soft }}>أكاديمية العلم الشرعي</Text>
          </Section>
          <Section
            style={{
              backgroundColor: colors.card,
              borderRadius: 14,
              borderTop: `4px solid ${colors.gold}`,
              padding: "28px 28px 24px",
              direction: "rtl",
              textAlign: "right",
            }}
          >
            <Heading as="h1" style={{ margin: "0 0 16px", fontSize: 20, color: colors.teal }}>
              {title}
            </Heading>
            {children}
          </Section>
          <Text style={{ textAlign: "center", fontSize: 11, color: colors.soft, marginTop: 18, lineHeight: "18px" }}>
            هذه رسالة آلية من منصة رسوخ، يُرجى عدم الرد عليها.
          </Text>
        </Container>
      </Body>
    </Html>
  );
}

export function P({ children, muted }: { children: ReactNode; muted?: boolean }) {
  return (
    <Text style={{ margin: "0 0 12px", fontSize: 15, lineHeight: "26px", color: muted ? colors.soft : colors.ink }}>
      {children}
    </Text>
  );
}

export function Cta({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Section style={{ textAlign: "center", margin: "22px 0" }}>
      <Button
        href={href}
        style={{
          backgroundColor: colors.teal,
          color: "#FFFFFF",
          padding: "13px 28px",
          borderRadius: 10,
          fontSize: 15,
          fontWeight: 700,
          textDecoration: "none",
        }}
      >
        {children}
      </Button>
    </Section>
  );
}

/** The link as text too, in case the button doesn't work in the mail app */
export function FallbackLink({ href }: { href: string }) {
  return (
    <>
      <Hr style={{ borderColor: colors.line, margin: "20px 0 14px" }} />
      <Text style={{ margin: 0, fontSize: 12, color: colors.soft, lineHeight: "20px" }}>
        إن لم يعمل الزر، انسخ الرابط التالي وافتحه في المتصفح:
      </Text>
      <Text style={{ margin: "6px 0 0", fontSize: 12, color: colors.teal, direction: "ltr", textAlign: "left", wordBreak: "break-all" }}>
        {href}
      </Text>
    </>
  );
}
