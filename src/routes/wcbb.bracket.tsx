import { createFileRoute } from "@tanstack/react-router";
import { BracketPage } from "@/components/shared/Bracket";

export const Route = createFileRoute("/wcbb/bracket")({
  head: () => ({
    meta: [
      { title: "Bracket — GamblingWCBB" },
      {
        name: "description",
        content:
          "The model's women's March Madness brackets: safe, balanced and upsets, with past years graded.",
      },
    ],
  }),
  component: () => <BracketPage league="wcbb" />,
});
