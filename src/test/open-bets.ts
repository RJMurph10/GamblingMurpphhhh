import { fireEvent, screen } from "@testing-library/react";

/** The game page's picks sit behind the Game Model Bets bar; opens it if it's closed. */
export function openBets() {
  const bar = screen.getByRole("button", { name: "Game Model Bets" });
  if (bar.getAttribute("aria-expanded") === "false") fireEvent.click(bar);
}
