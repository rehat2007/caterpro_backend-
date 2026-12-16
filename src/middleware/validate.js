/**
 * Request validation middleware using Zod.
 *
 * Usage:
 *   router.post("/", validate({ body: createSchema }), asyncHandler(controller));
 *
 * Parsed (and coerced / defaulted) values are stored on `req.validated.body`,
 * `req.validated.query` and `req.validated.params`. Invalid input throws a
 * ZodError which the central error handler turns into a 400 with field errors.
 */
export function validate(schemas = {}) {
  return (req, _res, next) => {
    const validated = {};

    for (const source of ["params", "query", "body"]) {
      const schema = schemas[source];
      if (!schema) {
        validated[source] = req[source] ?? {};
        continue;
      }
      const result = schema.safeParse(req[source] ?? {});
      if (!result.success) return next(result.error);
      validated[source] = result.data;
    }

    req.validated = validated;
    next();
  };
}
