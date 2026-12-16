import Stripe from "stripe";
import { env } from "./env.js";

let stripeClient = null;

export const isStripeConfigured = () => Boolean(env.stripe.secretKey);

/** Lazily create the Stripe client so the server can boot without Stripe keys in dev. */
export function getStripe() {
  if (!env.stripe.secretKey) {
    throw new Error("STRIPE_SECRET_KEY is not configured");
  }
  if (!stripeClient) {
    stripeClient = new Stripe(env.stripe.secretKey);
  }
  return stripeClient;
}
