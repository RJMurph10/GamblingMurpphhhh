# Every book, and being there first (December 28, 2026)

Owner: "how can we sync it up instantaneously, also our model should look at every book not just DraftKings".

## Every book: for the number, not for the pick
NBA 2023-24, the one season ESPN kept several books' opening totals (1,243 games: DraftKings, BetMGM, theScore Bet, Caesars, some Fanatics). ★ = 8+ points off. `every_book.py`.

| | Record | Return |
|---|---|---|
| DraftKings' opener is 8+ off, bet at DraftKings | 84-51 | +18.8% |
| **Same picks at the best book's opener** (0.7 points better on average) | 86-48 | **+22.5%** |
| Only another book's opener is 8+ off | 29-28 | -2.9% |

So DraftKings' opener keeps choosing the picks, and every big book decides where to bet them. One season, small samples. Openers are not all posted at the same
moment, so part of the gain may be a later book. FanDuel and Hard Rock are not in that season's data.

## Being first
- NBA totals first show up in our saves mostly from 8 to 10 PM Central (24 games, December 26 to 28). On ★ picks they were already 2.8 points past the opener at our first save.
- **Our number comes first.** It doesn't need a line. The NBA and men's college model pages list the coming games with "over X or lower, under Y or higher", and an
  evening alert has tomorrow's NBA list from 5 PM Central. `picks/nba/targets.json` keeps the time it was made.
- **A new line is seen within about a minute** of ESPN showing it (`opener-watch.mjs`), and the picks are worked out right then: about 2 to 3 minutes to the alert.
  ESPN itself can lag the book, and GitHub can leave a gap between runs. Truly instant needs a paid odds stream.
- NBA openers also set off one pull of six books from The Rundown's free plan: about 200 points, 12 at most a run. 155,000 of the month's 200,000 were left on December 28.
- Men's college prices stay at one pull a day: a slate costs 1,500 to 3,300 points.
