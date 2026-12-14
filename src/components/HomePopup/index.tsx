"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/router";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import Button from "@/components/Button";
import type { HomePopup as HomePopupContent } from "../../../sanity/sanity.query";

const DISMISSED_KEY = "homePopupDismissed";

interface HomePopupProps {
  popup: HomePopupContent | null;
}

const HomePopup = ({ popup }: HomePopupProps) => {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);

  // sessionStorage only exists in the browser, so the open decision waits for
  // mount; opening during render would mismatch the server HTML.
  useEffect(() => {
    if (!popup) return;
    try {
      if (sessionStorage.getItem(DISMISSED_KEY)) return;
    } catch {
      // Storage blocked (e.g. some private modes): show it anyway.
    }
    setIsOpen(true);
  }, [popup]);

  if (!popup) return null;

  const dismiss = () => {
    setIsOpen(false);
    try {
      sessionStorage.setItem(DISMISSED_KEY, "1");
    } catch {
      // Nothing to remember it in; it reappears next visit.
    }
  };

  const onButtonClick = () => {
    dismiss();
    const link = popup.buttonLink?.trim();
    if (!link) return;
    if (/^https?:\/\//i.test(link)) window.location.href = link;
    else router.push(link);
  };

  const lines = (popup.description ?? "")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  return (
    // Headless UI calls onClose on Escape and on a click outside the panel.
    <Dialog open={isOpen} onClose={dismiss} className="relative z-50">
      <DialogBackdrop
        transition
        className="fixed inset-0 bg-gray-500/75 transition-opacity data-[closed]:opacity-0 data-[enter]:duration-300 data-[leave]:duration-200 data-[enter]:ease-out data-[leave]:ease-in"
      />

      <div className="fixed inset-0 z-50 w-screen overflow-y-auto">
        <div className="flex min-h-full items-center justify-center p-4">
          <DialogPanel
            transition
            className="relative w-full max-w-2xl transform rounded-xl bg-[#fffaf7] px-6 pb-6 pt-12 text-center shadow-xl transition-all data-[closed]:scale-95 data-[closed]:opacity-0 data-[enter]:duration-300 data-[leave]:duration-200 data-[enter]:ease-out data-[leave]:ease-in sm:px-8"
          >
            <Button
              variant="ghost"
              onClick={dismiss}
              aria-label="Close"
              className="absolute right-4 top-4 rounded-md p-1 text-gray-500 hover:text-gray-700"
            >
              <XMarkIcon className="h-6 w-6" aria-hidden="true" />
            </Button>

            <DialogTitle
              as="h2"
              className="text-3xl font-semibold uppercase tracking-wide text-secondary-pink sm:text-4xl"
            >
              {popup.heading}
            </DialogTitle>
            <p className="mt-4 text-xl italic text-secondary-pink sm:text-2xl">
              at Dress for Less
            </p>

            <hr className="my-6 border-primary-pink/60" />

            {popup.title && (
              <p className="text-xl font-medium text-secondary-pink sm:text-2xl">
                {popup.title}
              </p>
            )}

            {lines.length > 0 && (
              <div className="mt-4 space-y-3 text-base text-gray-900 sm:text-lg">
                {lines.map((line, i) => (
                  <p key={i}>{line}</p>
                ))}
              </div>
            )}

            {popup.buttonText?.trim() && (
              <Button
                variant="ghost"
                onClick={onButtonClick}
                className="mt-6 w-full rounded-lg bg-secondary-pink px-4 py-4 text-lg font-medium uppercase tracking-wide text-white hover:bg-secondary-pink/90"
              >
                {popup.buttonText}
              </Button>
            )}

            <Button
              variant="ghost"
              onClick={dismiss}
              className="mt-4 text-base text-gray-500 hover:text-gray-700"
            >
              Continue shopping
            </Button>
          </DialogPanel>
        </div>
      </div>
    </Dialog>
  );
};

export default HomePopup;
