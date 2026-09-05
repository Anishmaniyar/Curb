import type { ErrorRequestHandler } from "express";
import { ApiError } from "../errors/api-error.js";

export const errorMiddleware: ErrorRequestHandler = (err, req, res, next) => {
  console.error(err);

  if (err instanceof ApiError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
      },
    });

    return;
  }

  res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_SERVER_ERROR",
      message: "Internal server error",
    },
  });
};
