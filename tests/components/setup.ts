import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { mockReducedMotion } from "./match-media";

mockReducedMotion(false);

afterEach(() => {
  cleanup();
  localStorage.clear();
  document.documentElement.className = "";
});
