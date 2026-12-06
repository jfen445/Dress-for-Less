import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import BackToTop, { SHOW_AFTER_PX } from "@/components/BackToTop";

const scrollTo = vi.fn();

const scrollPageTo = (y: number) =>
  act(() => {
    Object.defineProperty(window, "scrollY", { value: y, configurable: true });
    fireEvent.scroll(window);
  });

beforeEach(() => {
  scrollTo.mockClear();
  window.scrollTo = scrollTo as never;
  Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
});

describe("BackToTop", () => {
  it("stays hidden until the page has been scrolled", () => {
    render(<BackToTop />);
    expect(screen.queryByRole("button", { name: "Back to top" })).toBeNull();

    scrollPageTo(SHOW_AFTER_PX + 1);
    expect(screen.getByRole("button", { name: "Back to top" })).toBeInTheDocument();

    scrollPageTo(0);
    expect(screen.queryByRole("button", { name: "Back to top" })).toBeNull();
  });

  it("scrolls the page back to the top", async () => {
    render(<BackToTop />);
    scrollPageTo(2000);

    await userEvent.click(screen.getByRole("button", { name: "Back to top" }));

    expect(scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0 }));
  });
});
