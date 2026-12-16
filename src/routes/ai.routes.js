import { Router } from "express";
import { z } from "zod";
import { aiLimiter } from "../middleware/rateLimiters.js";
import { validate } from "../middleware/validate.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { chat } from "../controllers/ai.controller.js";

/** Body for POST /api/ai/chat — last message must be from the user. */
export const aiChatSchema = z
  .object({
    messages: z
      .array(
        z.object({
          role: z.enum(["user", "assistant"]),
          content: z.string().trim().min(1, "Message cannot be empty").max(1000, "Message is too long (max 1000 characters)"),
        })
      )
      .min(1, "At least one message is required")
      .max(20, "Conversation is too long — please start a new chat"),
  })
  .refine((data) => data.messages[data.messages.length - 1]?.role === "user", {
    message: "The last message must come from the user",
    path: ["messages"],
  });

const router = Router();

// Public AI Catering Assistant (rate limited per IP).
router.post("/chat", aiLimiter, validate({ body: aiChatSchema }), asyncHandler(chat));

export default router;
