import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TeamLogo } from "@/components/shared/booth";
import { TeamIcon } from "@/components/shared/TeamText";
import { teams } from "@/data/shared/teams";

describe("a team's logo beside text", () => {
  const big = "size-12 object-contain sm:size-16";
  it("takes the line's size, not the size it was drawn at for the donut", () => {
    for (const logo of [
      <img key="img" src="/x.png" alt="DET" className={big} />,
      <TeamLogo key="team" team={teams[0]} className={big} />,
    ]) {
      const html = renderToStaticMarkup(<TeamIcon team={{ abbr: "DET", logo }} />);
      expect(html).toContain("size-5");
      expect(html).not.toContain("size-12");
      expect(html).not.toContain("size-16");
      expect(
        renderToStaticMarkup(<TeamIcon team={{ abbr: "DET", logo }} className="size-8" />),
      ).toContain("size-8");
    }
  });
});
