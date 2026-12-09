import {
  Router,
  type Request,
  type RequestHandler,
  type Response,
} from "express";
import { z } from "zod";
import {
  AuthError,
  login,
  logout,
  refreshAccessToken,
  signup,
} from "./auth.service.js";

const authRouter = Router();

const signupSchema = z.object({
  name: z.string().trim().min(1),
  email: z.email(),
  password: z.string().min(8),
});

const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(1),
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1),
});

const validationError = (res: Response, error: z.ZodError) => {
  res.status(400).json({
    error: "Validation failed",
    details: error.issues.map((issue) => ({
      path: issue.path.map(String).join("."),
      message: issue.message,
    })),
  });
};

const handle =
  (handler: (req: Request, res: Response) => Promise<void>): RequestHandler =>
  async (req, res, next) => {
    try {
      await handler(req, res);
    } catch (error) {
      if (error instanceof AuthError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }

      next(error);
    }
  };

authRouter.post(
  "/signup",
  handle(async (req, res) => {
    const parsed = signupSchema.safeParse(req.body);

    if (!parsed.success) {
      validationError(res, parsed.error);
      return;
    }

    const user = await signup(parsed.data);

    res.status(201).json({ user });
  }),
);

authRouter.post(
  "/login",
  handle(async (req, res) => {
    const parsed = loginSchema.safeParse(req.body);

    if (!parsed.success) {
      validationError(res, parsed.error);
      return;
    }

    const result = await login(parsed.data);

    res.status(200).json(result);
  }),
);

authRouter.post(
  "/refresh",
  handle(async (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);

    if (!parsed.success) {
      validationError(res, parsed.error);
      return;
    }

    const tokens = await refreshAccessToken(parsed.data.refreshToken);

    res.status(200).json(tokens);
  }),
);

authRouter.post(
  "/logout",
  handle(async (req, res) => {
    const parsed = refreshSchema.safeParse(req.body);

    if (!parsed.success) {
      validationError(res, parsed.error);
      return;
    }

    await logout(parsed.data.refreshToken);

    res.status(200).json({ message: "Logged out" });
  }),
);

export default authRouter;
