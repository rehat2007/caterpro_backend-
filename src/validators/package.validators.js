import { z } from "zod";
import { FOOD_CATEGORIES } from "../models/Package.js";
import { objectIdSchema } from "./common.js";

const imageUrl = z.url("Image must be a valid URL");

const menuItemSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Menu item name must be at least 2 characters")
    .max(80, "Menu item name must be at most 80 characters"),
  description: z.string().trim().max(300).optional().default(""),
  foodCategory: z.enum(FOOD_CATEGORIES).optional().default("Other"),
  image: z.url("Menu item image must be a valid URL").or(z.literal("")).optional().default(""),
});

/** Body for POST /api/manager/packages */
export const createPackageSchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Package name must be at least 3 characters")
    .max(80, "Package name must be at most 80 characters"),
  description: z
    .string()
    .trim()
    .min(20, "Description must be at least 20 characters")
    .max(2000, "Description must be at most 2000 characters"),
  categoryId: objectIdSchema,
  image: imageUrl,
  gallery: z.array(imageUrl).max(6).optional().default([]),
  pricePerPerson: z.coerce
    .number()
    .min(1, "Price per person must be greater than 0")
    .max(100000, "Price per person looks too high"),
  minGuests: z.coerce
    .number()
    .int("Minimum guests must be a whole number")
    .min(1, "Minimum guests must be at least 1")
    .max(5000),
  menuItems: z
    .array(menuItemSchema)
    .min(1, "Add at least one menu item")
    .max(60, "A package can have at most 60 menu items"),
  additionalInfo: z.string().trim().max(1000).optional().default(""),
  isPublished: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
});

/** Body for PATCH /api/manager/packages/:id and /api/admin/packages/:id */
export const updatePackageSchema = z.object({
  name: z.string().trim().min(3).max(80).optional(),
  description: z.string().trim().min(20).max(2000).optional(),
  categoryId: objectIdSchema.optional(),
  image: imageUrl.optional(),
  gallery: z.array(imageUrl).max(6).optional(),
  pricePerPerson: z.coerce.number().min(1).max(100000).optional(),
  minGuests: z.coerce.number().int().min(1).max(5000).optional(),
  menuItems: z.array(menuItemSchema).min(1).max(60).optional(),
  additionalInfo: z.string().trim().max(1000).optional(),
  isPublished: z.boolean().optional(),
  isFeatured: z.boolean().optional(),
});

export const publishPackageSchema = z.object({ isPublished: z.boolean() });
