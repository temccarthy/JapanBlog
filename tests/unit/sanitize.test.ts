import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SanitizedMarkdown from "@/lib/sanitize";

function render(body: string) {
  return renderToStaticMarkup(createElement(SanitizedMarkdown, { body }));
}

describe("SanitizedMarkdown", () => {
  it("strips <script> tags entirely", () => {
    const html = render("before\n\n<script>alert(1)</script>\n\nafter");
    expect(html).not.toContain("<script");
    expect(html).not.toContain("alert(1)");
    expect(html).toContain("before");
    expect(html).toContain("after");
  });

  it("strips event-handler attributes but keeps the element", () => {
    const html = render('<img src="x.jpg" onerror="alert(1)">');
    expect(html).not.toContain("onerror");
    expect(html).toContain("x.jpg");
  });

  it("strips onclick from inline HTML while keeping its content", () => {
    const html = render('<b onclick="alert(2)">bold html</b>');
    expect(html).not.toContain("onclick");
    expect(html).toContain("<b>bold html</b>");
  });

  it("renders normal Markdown output untouched", () => {
    const html = render(
      "# Title\n\nSome **bold** and _italic_ text, and a [link](https://example.com).",
    );
    expect(html).toContain("<h1>Title</h1>");
    expect(html).toContain("<strong>bold</strong>");
    expect(html).toContain("<em>italic</em>");
    expect(html).toContain('<a href="https://example.com">link</a>');
  });
});
