import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import fs from "fs";
import path from "path";

const appPath = path.resolve("./dist/src/app.js");

describe("API Integration Tests", () => {
  let app: any;

  beforeAll(async () => {
    // Import the Express app directly
    const module = await import(appPath);
    app = module.default;
  });

  beforeEach(() => {
    // Small delay for server stability
    return new Promise(resolve => setTimeout(resolve, 100));
  });

  describe("Health Endpoint", () => {
    it("should return healthy status", async () => {
      const result = await request(app).get("/health");
      expect(result.status).toBe(200);
      expect(result.text).toContain("healthy");
    });
  });

  describe("Status Codes", () => {
    it("should return appropriate status codes", async () => {
      // Test health endpoint
      const healthResult = await request(app).get("/health");
      expect(healthResult.status).toBe(200);

      // Test protected routes return valid statuses
      const authResult = await request(app).get("/products");
      expect([200, 401, 429]).toContain(authResult.status);

      const cartResult = await request(app).get("/cart");
      expect([200, 401, 429]).toContain(cartResult.status);

      const orderResult = await request(app).get("/orders");
      expect([200, 401, 429]).toContain(orderResult.status);
    });
  });
});