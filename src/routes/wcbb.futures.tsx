import { createFileRoute } from "@tanstack/react-router";
import { CollegeFutures } from "@/components/shared/CollegeFutures";

export const Route = createFileRoute("/wcbb/futures")({
  head: () => ({
    meta: [
      { title: "Futures — GamblingWCBB" },
      {
        name: "description",
        content:
          "Women's college basketball futures from 20,000 simulated seasons: every team's chance to make the tournament, the Final Four and win it all, plus our March Madness brackets.",
      },
    ],
  }),
  component: () => <CollegeFutures league="wcbb" />,
});
