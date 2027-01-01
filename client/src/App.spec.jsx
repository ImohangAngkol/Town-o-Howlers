import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, expect, test } from "vitest";
import App from "./App.jsx";

afterEach(cleanup);

test("shows the title and the five menu buttons over the painting", () => {
  const { container } = render(<App />);
  expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Town o Howlers");
  const labels = screen.getAllByRole("button").map((button) => button.textContent);
  expect(labels).toEqual(["Create Room", "Join Room", "How to Play", "Role Cards", "Settings"]);
  expect(container.querySelector("img").getAttribute("src")).toBe("/images/menu.png");
});

test("says so when a screen is not built yet", () => {
  render(<App />);
  expect(screen.getByRole("status").textContent).toBe("");
  fireEvent.click(screen.getByRole("button", { name: "Role Cards" }));
  expect(screen.getByRole("status").textContent).toBe("Role Cards is not built yet.");
});
