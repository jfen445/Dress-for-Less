import React from "react";
import { ArrowUpIcon } from "@heroicons/react/20/solid";
import Button from "@/components/Button";

// Scrolled further than this and the button appears.
export const SHOW_AFTER_PX = 400;

const prefersReducedMotion = () =>
  window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

// Floating bottom-right button that returns the page to the top. Hidden until
// the page has been scrolled, so it never covers anything on a short page.
const BackToTop = () => {
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    const update = () => setVisible(window.scrollY > SHOW_AFTER_PX);
    update();
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  return (
    <Button
      variant="ghost"
      type="button"
      aria-label="Back to top"
      aria-hidden={!visible}
      tabIndex={visible ? 0 : -1}
      onClick={() =>
        window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? "auto" : "smooth" })
      }
      className={`fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-secondary-pink text-white shadow-lg transition-[opacity,transform] duration-150 ease-out active:scale-[0.97] motion-reduce:transition-none [@media(hover:hover)]:hover:bg-primary-pink ${
        visible ? "opacity-100" : "pointer-events-none translate-y-2 scale-95 opacity-0"
      }`}
    >
      <ArrowUpIcon className="h-5 w-5" aria-hidden="true" />
    </Button>
  );
};

export default BackToTop;
