import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach, beforeEach } from "vitest";
import { mockReducedMotion } from "./match-media";

// Re-stubbed before every test so a test that calls vi.unstubAllGlobals() cannot break the next one.
beforeEach(() => mockReducedMotion(false));

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.className = "";
});
