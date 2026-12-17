/**
 * Single source of truth for the DEMO dataset:
 * which accounts are demo accounts and which category slugs belong to the demo seed.
 *
 * Both `seed.js` (create) and `demo-cleanup.js` (remove) import this file, so the
 * reserved demo emails always match between seeding and clearing.
 *
 * The primary demo accounts can be overridden through backend/.env
 * (ADMIN_EMAIL, DEMO_MANAGER_EMAIL, DEMO_CUSTOMER_EMAIL ...). The secondary
 * accounts (second manager, reviewers, applicant) are fixed and documented below.
 */
import { env } from "../src/config/env.js";

const email = (value) => String(value).trim().toLowerCase();

export const DEMO_ACCOUNTS = {
  /** Platform administrator — lands on the Admin dashboard. */
  admin: {
    role: "admin",
    name: "CaterPro Admin",
    email: email(env.seed.adminEmail || "admin@caterpro.com"),
    password: env.seed.adminPassword || "Admin@12345",
    phone: "01700000001",
  },
  /** Catering Manager #1 — "Royal Spice Caterers" (the main demo organization). */
  manager: {
    role: "manager",
    name: "Tanvir Rahman",
    email: email(env.seed.demoManagerEmail || "manager@caterpro.com"),
    password: env.seed.demoManagerPassword || "Manager@12345",
    phone: "01700000002",
  },
  /** Catering Manager #2 — "Shahi Dawat Catering" (gives the admin dashboard a second organization). */
  manager2: {
    role: "manager",
    name: "Farzana Akter",
    email: email(process.env.DEMO_MANAGER2_EMAIL || "manager2@caterpro.com"),
    password: process.env.DEMO_MANAGER2_PASSWORD || "Manager@12345",
    phone: "01812345678",
  },
  /** Main demo customer — has bookings in every status, payments, a review and a wishlist. */
  customer: {
    role: "customer",
    name: "Ayesha Siddika",
    email: email(env.seed.demoCustomerEmail || "customer@caterpro.com"),
    password: env.seed.demoCustomerPassword || "Customer@12345",
    phone: "01700000003",
  },
  /** Additional demo customers who wrote reviews / have their own bookings. */
  rafiq: {
    role: "customer",
    name: "Rafiq Hasan",
    email: "rafiq@caterpro.com",
    password: "Reviewer@12345",
    phone: "01700000004",
  },
  nusrat: {
    role: "customer",
    name: "Nusrat Jahan",
    email: "nusrat@caterpro.com",
    password: "Reviewer@12345",
    phone: "01700000005",
  },
  /** Demo customer with a pending Catering Partner application (Admin → Partner Requests). */
  karim: {
    role: "customer",
    name: "Karim Uddin",
    email: "karim@caterpro.com",
    password: "Reviewer@12345",
    phone: "01700000006",
  },
};

/** Every email that belongs to the demo dataset. `seed:clear` removes these accounts. */
export const DEMO_EMAILS = Object.values(DEMO_ACCOUNTS).map((account) => account.email);

/** Category slugs created by the demo seed (removed by `seed:clear`). */
export const DEMO_CATEGORY_SLUGS = [
  "wedding-catering",
  "corporate-catering",
  "birthday-party-catering",
  "outdoor-event-catering",
  "family-gathering-catering",
];
