import { MAX_WITHDRAWAL, NOTES } from "@/lib/network";
import { dispense } from "@/lib/server/engine";
import { body, handler } from "@/lib/server/http";
import { UserError } from "@/lib/server/service";

const MAX_COUNT = 400;
const LAB_LIMIT = MAX_WITHDRAWAL * 2; // the largest size measured in the slides
const whole = (n: unknown, max: number): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= max;

// Runs the dispenser on any stock. Nothing is saved.
export const POST = handler(async (request) => {
  const { amount, stock } = await body(request);
  if (!whole(amount, LAB_LIMIT)) throw new UserError(`Enter an amount from 0 to ${LAB_LIMIT}.`);
  if (!Array.isArray(stock) || stock.length !== NOTES.length || !stock.every((n) => whole(n, MAX_COUNT))) {
    throw new UserError(`Each stock count must be from 0 to ${MAX_COUNT}.`);
  }
  return dispense(amount, NOTES, stock);
});
