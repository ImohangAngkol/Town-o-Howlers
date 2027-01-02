import { render, screen } from "@testing-library/react";
import { afterEach, expect, test, vi } from "vitest";

afterEach(() => vi.unstubAllGlobals());

test("starts animated scenery off when the device asks for less motion", async () => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: true, addEventListener: () => {} })),
  );
  vi.resetModules();
  const { MOTION, WATCHER, usePreference } = await import("./ui/preferences.js");

  function Switches() {
    return <p>{`${usePreference(MOTION)} ${usePreference(WATCHER)}`}</p>;
  }
  render(<Switches />);

  expect(screen.getByText("false true")).toBeTruthy();
});
