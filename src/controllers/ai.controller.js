import { chatWithAssistant } from "../services/ai.service.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import { sendSuccess } from "../utils/response.js";

/**
 * POST /api/ai/chat (public, rate limited)
 * Body: { messages: [{ role: "user" | "assistant", content: string }] }
 * The conversation is stateless — the frontend sends the recent history each time.
 */
export const chat = asyncHandler(async (req, res) => {
  const { messages } = req.validated.body;
  const reply = await chatWithAssistant(messages);
  return sendSuccess(res, { reply });
});
