import { Notification } from "../models/Notification.js";
import { User } from "../models/User.js";

/**
 * Create an in-app notification (shown in the dashboard bell).
 * Notifications are non-critical: failures are logged and never break the request.
 */
export async function createNotification({ userId, type, title, message = "", link = "" }) {
  try {
    await Notification.create({ userId, type, title, message, link });
  } catch (error) {
    console.error("[notifications] Failed to create notification:", error.message);
  }
}

/** Send the same notification to every active admin (e.g. a booking issue was reported). */
export async function notifyAllAdmins({ type, title, message = "", link = "" }) {
  try {
    const admins = await User.find({ role: "admin", isActive: true }).select("_id").lean();
    if (admins.length === 0) return;
    await Notification.insertMany(
      admins.map((admin) => ({ userId: admin._id, type, title, message, link }))
    );
  } catch (error) {
    console.error("[notifications] Failed to notify admins:", error.message);
  }
}
