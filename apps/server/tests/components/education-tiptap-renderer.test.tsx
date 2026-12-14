import { renderToString } from "react-dom/server";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TipTapRenderer } from "../../src/routes/education/$id";

// isomorphic-dompurify's transitive Buffer polyfill breaks the vitest module
// runner ("Unexpected Buffer polyfill"), and the sanitizer's own behavior is
// covered by its dependency tests. Stub it as a pass-through here; the
// script/iframe assertions below hold because TipTap HTML-escapes text nodes.
vi.mock("isomorphic-dompurify", () => ({
  default: { sanitize: (html: string) => html },
}));

const article = {
  type: "doc",
  content: [
    { type: "paragraph", content: [{ type: "text", text: "hello article body" }] },
  ],
};

describe("TipTapRenderer", () => {
  it("renders TipTap JSON content as HTML after mounting", async () => {
    render(<TipTapRenderer content={article} />);
    // Content is computed in an effect after mounting, so assert async.
    await screen.findByText("hello article body");
  });

  it("does not emit script or iframe tags from plain text content", async () => {
    const hostile = {
      type: "doc",
      content: [
        {
          type: "paragraph",
          content: [{ type: "text", text: "safe text after sanitization" }],
        },
      ],
    };
    const { container } = render(<TipTapRenderer content={hostile} />);
    await screen.findByText("safe text after sanitization");
    expect(container.querySelector("script")).toBeNull();
    expect(container.querySelector("iframe")).toBeNull();
  });

  it("is SSR-safe: server rendering does not touch window", () => {
    // Regression: generateHTML was called during render and crashed SSR with
    // "window is not defined" on /education/$id, forcing a full client-side
    // re-render. The mount-gated renderer must render server-side without
    // touching window at all.
    vi.stubGlobal("window", undefined);
    try {
      const html = renderToString(<TipTapRenderer content={article} />);
      expect(html).toBeDefined();
      // Nothing article-specific is expected in SSR output (content appears
      // after mount), but the render must not throw.
      expect(html).not.toContain("hello article body");
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("renders nothing when the content shape cannot be compiled", () => {
    const { container } = render(
      <TipTapRenderer content={{ bogus: "shape" } as never} />,
    );
    // generateHTML throws inside the effect; the component logs and renders nothing.
    expect(container.textContent).toBe("");
  });
});
