"use client";

import { OrderKind } from "../../../../common/enums/OrderKind";
import * as React from "react";
import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  Disclosure,
  DisclosureButton,
  DisclosurePanel,
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  Popover,
  PopoverButton,
  PopoverGroup,
  PopoverPanel,
} from "@headlessui/react";
import { XMarkIcon } from "@heroicons/react/24/outline";
import { ChevronDownIcon } from "@heroicons/react/20/solid";
import { useDressContext } from "@/context/DressContext";
import {
  SORT_LABELS,
  activeFilterValues,
  type DressSort,
} from "../../../../lib/dresses/dressQuery";
import Button from "@/components/Button";

// This component no longer filters or sorts anything — it reads the URL and
// writes the URL, and DressContext turns that into a GROQ query. The list is
// too long to filter in the browser, and doing it here was also how the chosen
// sort came to be silently dropped every time a filter changed.

const SORT_OPTIONS = Object.entries(SORT_LABELS) as [DressSort, string][];

// Fixed lists rather than facets derived from the catalogue: the tag vocabulary
// is closed (see common/schemas/dress.ts), and deriving them would need the
// whole catalogue, which is the thing this page no longer loads.
const FILTER_GROUPS = [
  {
    id: "category",
    name: "Category",
    options: [
      { value: "birthday", label: "Birthday" },
      { value: "wedding_guest", label: "Wedding Guest" },
      { value: "cocktail", label: "Cocktail" },
      { value: "day_events", label: "Day Events" },
      { value: "ball", label: "Ball" },
      { value: "graduation", label: "Graduation" },
      { value: "black_tie", label: "Black Tie" },
      { value: "festival", label: "Festival" },
      { value: "mini", label: "Mini" },
      { value: "midi", label: "Midi" },
      { value: "maxi", label: "Maxi" },
      { value: "sets", label: "Sets" },
      { value: "off_the_shoulder", label: "Off-the-Shoulder" },
      { value: "sleeveless", label: "Sleeveless" },
      { value: "long_sleeve", label: "Long Sleeve" },
      { value: "trending_now", label: "Trending Now" },
      { value: "new_arrivals", label: "New Arrivals" },
      { value: "customer_faves", label: "Customer Faves" },
      { value: "holiday", label: "Holiday" },
      { value: "race_day", label: "Race Day" },
      { value: "strapless", label: "Strapless" },
    ],
  },
  {
    id: "color",
    name: "Color",
    options: [
      { value: "black", label: "Black" },
      { value: "white", label: "White" },
      { value: "red", label: "Red" },
      { value: "orange", label: "Orange" },
      { value: "yellow", label: "Yellow" },
      { value: "green", label: "Green" },
      { value: "blue", label: "Blue" },
      { value: "purple", label: "Purple" },
      { value: "pink", label: "Pink" },
      { value: "grey", label: "Grey" },
      { value: "brown", label: "Brown" },
      { value: "multicolour", label: "Multicolour" },
    ],
  },
  {
    id: "sizes",
    name: "Sizes",
    options: [
      { value: "XL", label: "XL" },
      { value: "L", label: "L" },
      { value: "M", label: "M" },
      { value: "S", label: "S" },
      { value: "XS", label: "XS" },
    ],
  },
];

const LABELS_BY_VALUE = new Map(
  FILTER_GROUPS.flatMap((group) =>
    group.options.map((option) => [option.value, option.label] as const),
  ),
);

function classNames(...classes: string[]) {
  return classes.filter(Boolean).join(" ");
}

const Filters = () => {
  const [open, setOpen] = React.useState(false);
  const { query, toggleFilter, setSort, kind } = useDressContext();
  const forSale = kind === OrderKind.Sale;

  const active = activeFilterValues(query);
  const isChecked = (value: string) => active.includes(value);

  const onFilterClicked = (
    e: React.MouseEvent<HTMLInputElement, MouseEvent>,
  ) => {
    const input = e.target as HTMLInputElement;
    toggleFilter(input.value, input.checked);
  };

  return (
    <div className="bg-white">
      {/* Mobile filter dialog */}
      <Dialog open={open} onClose={setOpen} className="relative z-40 sm:hidden">
        <DialogBackdrop
          transition
          className="fixed inset-0 bg-black/25 transition-opacity duration-300 ease-linear data-[closed]:opacity-0"
        />

        <div className="fixed inset-0 z-40 flex">
          <DialogPanel
            transition
            className="relative ml-auto flex size-full max-w-xs transform flex-col overflow-y-auto bg-white py-4 pb-12 shadow-xl transition duration-300 ease-in-out data-[closed]:translate-x-full"
          >
            <div className="flex items-center justify-between px-4 mt-16">
              <h2 className="text-lg font-medium text-gray-900">Filters</h2>
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOpen(false)}
                className="-mr-2 flex size-10 items-center justify-center rounded-md bg-white p-2 text-gray-400"
              >
                <span className="sr-only">Close menu</span>
                <XMarkIcon aria-hidden="true" className="size-6" />
              </Button>
            </div>

            {/* Filters */}
            <form className="mt-4">
              {FILTER_GROUPS.map((section) => (
                <Disclosure
                  key={section.name}
                  as="div"
                  className="border-t border-gray-200 px-4 py-6"
                >
                  <h3 className="-mx-2 -my-3 flow-root">
                    <DisclosureButton className="group flex w-full items-center justify-between bg-white px-2 py-3 text-sm text-gray-400">
                      <span className="font-medium text-gray-900">
                        {section.name}
                      </span>
                      <span className="ml-6 flex items-center">
                        <ChevronDownIcon
                          aria-hidden="true"
                          className="size-5 rotate-0 transform group-data-[open]:-rotate-180"
                        />
                      </span>
                    </DisclosureButton>
                  </h3>

                  <DisclosurePanel className="pt-6">
                    <div className="space-y-6">
                      {section.options.map((option, optionIdx) => (
                        <div key={option.value} className="flex gap-3">
                          <div className="flex h-5 shrink-0 items-center">
                            <div className="group grid size-4 grid-cols-1">
                              <input
                                value={option.value}
                                checked={isChecked(option.value)}
                                readOnly
                                id={`filter-mobile-${section.id}-${optionIdx}`}
                                name={`${section.id}[]`}
                                type="checkbox"
                                onClick={(e) => onFilterClicked(e)}
                                className="col-start-1 row-start-1 appearance-none rounded border border-gray-300 bg-white checked:border-indigo-600 checked:bg-indigo-600 indeterminate:border-indigo-600 indeterminate:bg-indigo-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:border-gray-300 disabled:bg-gray-100 disabled:checked:bg-gray-100 forced-colors:appearance-auto"
                              />
                              <svg
                                fill="none"
                                viewBox="0 0 14 14"
                                className="pointer-events-none col-start-1 row-start-1 size-3.5 self-center justify-self-center stroke-white group-has-[:disabled]:stroke-gray-950/25"
                              >
                                <path
                                  d="M3 8L6 11L11 3.5"
                                  strokeWidth={2}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="opacity-0 group-has-[:checked]:opacity-100"
                                />
                                <path
                                  d="M3 7H11"
                                  strokeWidth={2}
                                  strokeLinecap="round"
                                  strokeLinejoin="round"
                                  className="opacity-0 group-has-[:indeterminate]:opacity-100"
                                />
                              </svg>
                            </div>
                          </div>
                          <label
                            htmlFor={`filter-mobile-${section.id}-${optionIdx}`}
                            className="text-sm text-gray-500"
                          >
                            {option.label}
                          </label>
                        </div>
                      ))}
                    </div>
                  </DisclosurePanel>
                </Disclosure>
              ))}
            </form>
          </DialogPanel>
        </div>
      </Dialog>

      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        {/* One header per listing, so /sale lines up exactly as /dresses does. */}
        {forSale ? (
          <>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              Shop Our Ex-Rental Wardrobe
            </h1>
            <p className="mt-4 max-w-xl text-sm text-gray-700">
              Give our pre-loved pieces a second life! Shop designer dresses at a
              fraction of their original retail price, with free NZ postage on all
              ex-rental purchases.
            </p>
            <p className="mt-2 max-w-xl text-sm text-gray-700">
              All sales are final for change-of-mind and sizing-related reasons.
              Please check garment condition and sizing before purchasing.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-bold tracking-tight text-gray-900">
              A dress for any occassion
            </h1>
            <p className="mt-4 max-w-xl text-sm text-gray-700">
              Find the perfect dress for any occasion! Whether you are attending a
              wedding, celebrating a special event, or simply looking to elevate
              your everyday look, our collection offers a range of stylish dresses
              designed to fit every moment. From elegant evening gowns to casual
              chic options, we have something for every occasion and every style.
            </p>
          </>
        )}
      </div>

      {/* Filters */}
      <section aria-labelledby="filter-heading">
        <h2 id="filter-heading" className="sr-only">
          Filters
        </h2>

        <div className="border-b border-gray-200 bg-white pb-4">
          <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
            <Menu as="div" className="relative inline-block text-left">
              <div>
                <MenuButton className="group inline-flex justify-center text-sm font-medium text-gray-700 hover:text-gray-900">
                  Sort
                  <ChevronDownIcon
                    aria-hidden="true"
                    className="-mr-1 ml-1 size-5 shrink-0 text-gray-400 group-hover:text-gray-500"
                  />
                </MenuButton>
              </div>

              <MenuItems
                transition
                className="absolute left-0 z-10 mt-2 w-40 origin-top-left rounded-md bg-white shadow-2xl ring-1 ring-black/5 transition focus:outline-none data-[closed]:scale-95 data-[closed]:transform data-[closed]:opacity-0 data-[enter]:duration-100 data-[leave]:duration-75 data-[enter]:ease-out data-[leave]:ease-in"
              >
                <div className="py-1">
                  {SORT_OPTIONS.map(([value, label]) => (
                    <MenuItem key={value}>
                      <div
                        onClick={() => setSort(value)}
                        className={classNames(
                          value === query.sort
                            ? "font-medium text-gray-900"
                            : "text-gray-500",
                          "cursor-pointer block px-4 py-2 text-sm data-[focus]:bg-gray-100 data-[focus]:outline-none",
                        )}
                      >
                        {label}
                      </div>
                    </MenuItem>
                  ))}
                </div>
              </MenuItems>
            </Menu>

            <Button
              type="button"
              variant="ghost"
              onClick={() => setOpen(true)}
              className="inline-block text-sm font-medium text-gray-700 hover:text-gray-900 sm:hidden"
            >
              Filters
            </Button>

            <div className="hidden sm:block">
              <div className="flow-root">
                <PopoverGroup className="-mx-4 flex items-center divide-x divide-gray-200">
                  {FILTER_GROUPS.map((section) => (
                    <Popover
                      key={section.name}
                      className="relative inline-block px-4 text-left"
                    >
                      <PopoverButton className="group inline-flex justify-center text-sm font-medium text-gray-700 hover:text-gray-900">
                        <span>{section.name}</span>
                        <ChevronDownIcon
                          aria-hidden="true"
                          className="-mr-1 ml-1 size-5 shrink-0 text-gray-400 group-hover:text-gray-500"
                        />
                      </PopoverButton>

                      <PopoverPanel
                        transition
                        className="absolute right-0 z-10 mt-2 origin-top-right rounded-md bg-white p-4 shadow-2xl ring-1 ring-black/5 transition focus:outline-none data-[closed]:scale-95 data-[closed]:transform data-[closed]:opacity-0 data-[enter]:duration-100 data-[leave]:duration-75 data-[enter]:ease-out data-[leave]:ease-in"
                      >
                        <form className="space-y-4">
                          {section.options.map((option, optionIdx) => (
                            <div key={option.value} className="flex gap-3">
                              <div className="flex h-5 shrink-0 items-center">
                                <div className="group grid size-4 grid-cols-1">
                                  <input
                                    value={option.value}
                                    checked={isChecked(option.value)}
                                    readOnly
                                    id={`filter-${section.id}-${optionIdx}`}
                                    name={`${section.id}[]`}
                                    type="checkbox"
                                    onClick={(e) => onFilterClicked(e)}
                                    className="col-start-1 row-start-1 appearance-none rounded border border-gray-300 bg-white checked:border-indigo-600 checked:bg-indigo-600 indeterminate:border-indigo-600 indeterminate:bg-indigo-600 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:border-gray-300 disabled:bg-gray-100 disabled:checked:bg-gray-100 forced-colors:appearance-auto"
                                  />
                                  <svg
                                    fill="none"
                                    viewBox="0 0 14 14"
                                    className="pointer-events-none col-start-1 row-start-1 size-3.5 self-center justify-self-center stroke-white group-has-[:disabled]:stroke-gray-950/25"
                                  >
                                    <path
                                      d="M3 8L6 11L11 3.5"
                                      strokeWidth={2}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      className="opacity-0 group-has-[:checked]:opacity-100"
                                    />
                                    <path
                                      d="M3 7H11"
                                      strokeWidth={2}
                                      strokeLinecap="round"
                                      strokeLinejoin="round"
                                      className="opacity-0 group-has-[:indeterminate]:opacity-100"
                                    />
                                  </svg>
                                </div>
                              </div>
                              <label
                                htmlFor={`filter-${section.id}-${optionIdx}`}
                                className="whitespace-nowrap pr-6 text-sm font-medium text-gray-900"
                              >
                                {option.label}
                              </label>
                            </div>
                          ))}
                        </form>
                      </PopoverPanel>
                    </Popover>
                  ))}
                </PopoverGroup>
              </div>
            </div>
          </div>
        </div>

        {/* Active filters */}
        {active.length > 0 && (
          <div className="bg-gray-100">
            <div className="mx-auto max-w-7xl px-4 py-3 sm:flex sm:items-center sm:px-6 lg:px-8">
              <h3 className="text-sm font-medium text-gray-500">
                Filters
                <span className="sr-only">, active</span>
              </h3>

              <div
                aria-hidden="true"
                className="hidden h-5 w-px bg-gray-300 sm:ml-4 sm:block"
              />

              <div className="mt-2 sm:ml-4 sm:mt-0">
                <div className="-m-1 flex flex-wrap items-center">
                  {active.map((value) => (
                    <span
                      key={value}
                      className="m-1 inline-flex items-center rounded-full border border-gray-200 bg-white py-1.5 pl-3 pr-2 text-sm font-medium text-gray-900"
                    >
                      <span>{LABELS_BY_VALUE.get(value) ?? value}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => toggleFilter(value, false)}
                        className="ml-1 inline-flex size-4 shrink-0 rounded-full p-1 text-gray-400 hover:bg-gray-200 hover:text-gray-500"
                      >
                        <span className="sr-only">
                          Remove filter for {LABELS_BY_VALUE.get(value) ?? value}
                        </span>
                        <svg
                          fill="none"
                          stroke="currentColor"
                          viewBox="0 0 8 8"
                          className="size-2"
                        >
                          <path
                            d="M1 1l6 6m0-6L1 7"
                            strokeWidth="1.5"
                            strokeLinecap="round"
                          />
                        </svg>
                      </Button>
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};

export default Filters;
