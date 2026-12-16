import { z } from "zod";

/** Body for POST /api/partner-requests — a customer applying to become a Catering Manager. */
export const partnerApplicationSchema = z.object({
  businessName: z
    .string()
    .trim()
    .min(2, "Business name must be at least 2 characters")
    .max(80, "Business name must be at most 80 characters"),
  description: z
    .string()
    .trim()
    .min(20, "Tell us a little about your business (at least 20 characters)")
    .max(1000, "Description must be at most 1000 characters"),
  contactNumber: z
    .string()
    .trim()
    .min(5, "Enter a contact number we can reach you on")
    .max(30, "Contact number must be at most 30 characters"),
  address: z
    .string()
    .trim()
    .min(5, "Enter your business address or service area")
    .max(250, "Address must be at most 250 characters"),
});
