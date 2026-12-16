import { z } from "zod";
import { objectIdSchema } from "./common.js";

/** POST /api/payments/initiate — only the booking id is accepted, never an amount. */
export const initiatePaymentSchema = z.object({
  bookingId: objectIdSchema,
});
