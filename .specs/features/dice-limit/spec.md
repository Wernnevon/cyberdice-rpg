# Dice Limit Specification

Scope approved in chat, 2026-11-29. User: "aprovo 40, para o ajuste dos dados eu sugiro q ao invés de escrever "crítico" ou "falha" o dado em questão tenha um background no resultado, tipo um selo igual ao da logo. creio q resolve uma parte de problema, se n resolver vc fica com a decisão, só pare quando a tiver tudo em ponto de fazer commit"

This text was written after that approval, which covers the scope, not each line. Layout choices are delegated.

## Why

Tabletop RPG use: the largest roll confirmed is D&D 5e Meteor Swarm, 40d6. The old limit (30) was hidden: the tray stopped each type at 10 without notice, and a total above 30 left ROLL enabled but doing nothing.

## Acceptance Criteria

1. The app SHALL accept up to 40 physical dice in one roll, of one type or mixed, a d100 counting as 2.
2. The tray SHALL have no per-type limit and SHALL show how many of the 40 are in use.
3. WHEN a die no longer fits THEN the tray SHALL disable its button and say why.
4. IF a typed formula needs more than 40 dice THEN the formula screen SHALL say how many it needs and that the maximum is 40.
5. WHILE more than 15 dice are on the table the camera SHALL show a table 25% wider; with 15 or fewer it SHALL frame as before.
6. WHEN a result has more than 12 dice THEN the result line SHALL show one subtotal per die type instead of every value.
7. A maximum or a 1 SHALL be marked by a logo-style seal behind the die instead of a text sticker, keeping the text for screen readers.
8. The dice list of a 40 dice result SHALL fit in rows that do not overlap, scrolling if the panel is short.

## Out of Scope

- Spreading the throw across the table.
- History screen layout.
- Benchmark runs for the new limit (done after this change, for 40 dice only).
