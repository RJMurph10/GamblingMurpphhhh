import { createFileRoute } from "@tanstack/react-router";
import { BracketPage } from "@/components/shared/Bracket";

export const Route = createFileRoute("/cbb/bracket")({
  head: () => ({
    meta: [
      { title: "Bracket — GamblingCBB" },
      {
        name: "description",
        content:
          "The model's men's March Madness brackets: safe, balanced and upsets, with past years graded.",
      },
    ],
  }),
  component: () => <BracketPage league="cbb" />,
});
