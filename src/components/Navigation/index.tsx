"use client";

import { useNavigationContext } from "@/context/NavigationContext";
import { useUserContext } from "@/context/UserContext";
import { useGlobalContext } from "@/context/GlobalContext";
import {
  Menu,
  MenuButton,
  MenuItem,
  MenuItems,
  Popover,
  Transition,
} from "@headlessui/react";
import {
  Bars3Icon,
  MagnifyingGlassIcon,
  ShoppingCartIcon,
  UserIcon,
  ChevronDownIcon,
} from "@heroicons/react/16/solid";
import AboutImage from "../../../public/aboutimg.jpg";
import { signOut, useSession } from "next-auth/react";
import Link from "next/link";
import DFLLogo from "../../../public/dfl-logo-transparent.jpeg";
import { Fragment, useState, useRef, useEffect, useCallback } from "react";
import { navigationSections } from "@/model/navigation";
import { Navigation } from "../../../common/types/navigation";
import { useCartContext } from "@/context/CartContext";
import { useDressSearch } from "@/hooks/useDressSearch";
import SearchResultsList from "@/components/Search/SearchResultsList";
import { usePathname } from "next/navigation";
import Button from "@/components/Button";

const navigation: Navigation = {
  categories: [
    {
      id: "dresses",
      name: "Dresses",
      href: "/dresses",
      featured: [
        {
          name: "Shop the collection",
          href: "/dresses",
          imageSrc: AboutImage.src,
          imageAlt: "Dress for Less collection",
        },
      ],
      sections: navigationSections,
    },
    {
      id: "sale",
      name: "Buy a Dress",
      href: "/sale",
      featured: [],
      sections: [],
    },
    {
      id: "try-on",
      name: "Book a Try-On",
      href: "/try-on",
      featured: [],
      sections: [],
    },
    {
      id: "faq",
      name: "FAQ",
      href: "/faq",
      featured: [],
      sections: [],
    },

    {
      id: "policies",
      name: "T&Cs",
      href: "/policies",
      featured: [],
      sections: [],
      links: [
        { name: "Rental T&Cs", href: "/policies" },
        { name: "Sale T&Cs", href: "/policies/sale" },
      ],
    },
    {
      id: "about",
      name: "About",
      href: "/about",
      featured: [],
      sections: [],
    },
    {
      id: "holiday",
      name: "Holiday",
      href: "/holiday",
      featured: [],
      sections: [],
    },
  ],
  pages: [
    { name: "Company", href: "#" },
    { name: "Stores", href: "#" },
  ],
};

function classNames(...classes: string[]) {
  return classes.filter(Boolean).join(" ");
}

const NavigationBar = () => {
  const { userInfo, getUserProfileImage } = useUserContext();
  const { cartCount } = useCartContext();
  const { data: session } = useSession();
  const { setMobileNavOpen } = useNavigationContext();
  const { holidayEnabled } = useGlobalContext();
  const pathname = usePathname();

  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const { searchQuery, setSearchQuery, searchResults } = useDressSearch();

  const closeSearch = useCallback(() => {
    setIsSearchOpen(false);
    setSearchQuery("");
  }, [setSearchQuery]);

  useEffect(() => {
    if (isSearchOpen) searchInputRef.current?.focus();
  }, [isSearchOpen]);

  useEffect(() => {
    if (!isSearchOpen) return;
    const handler = (e: MouseEvent) => {
      if (!searchContainerRef.current?.contains(e.target as Node)) {
        closeSearch();
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [isSearchOpen, closeSearch]);

  return (
    <header className="sticky top-0 z-50 bg-white">
      <nav aria-label="Top" className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="border-b border-gray-200">
          <div className="flex h-16 items-center justify-between">
            <div className="flex flex-1 items-center lg:hidden">
              <Button
                type="button"
                variant="ghost"
                className="-ml-2 rounded-md bg-white p-2 text-gray-400"
                onClick={() => setMobileNavOpen((prev) => !prev)}
              >
                <span className="sr-only">Open menu</span>
                <Bars3Icon className="h-6 w-6" aria-hidden="true" />
              </Button>
              {/* <a
                href="#"
                className="ml-2 p-2 text-gray-400 hover:text-gray-500"
              >
                <span className="sr-only">Search</span>
                <MagnifyingGlassIcon className="h-6 w-6" aria-hidden="true" />
              </a> */}
            </div>

            {/* Flyout menus */}
            <Popover.Group className="hidden lg:block lg:flex-1 lg:self-stretch">
              {/* Labels never wrap, so below xl the gaps and the search box give
                  way instead, or open search covers the last links at 1024px.
                  There is no web font: sized for Linux's wider fallback, not
                  just Segoe UI (nav-layout.spec.ts runs on both). */}
              <div className="flex h-full space-x-3 xl:space-x-8">
                <Link href="/" className="flex flex-shrink-0 items-center">
                  <img
                    className="h-4 w-auto"
                    src={DFLLogo.src}
                    alt="Dress for Less"
                  />
                </Link>
                {navigation.categories
                  .filter(
                    (category) => holidayEnabled || category.id !== "holiday",
                  )
                  .map((category) => {
                    const links = category.links ?? [];
                    const isCurrentPath =
                      pathname === category.href ||
                      links.some((link) => link.href === pathname);
                    const hasMenu = category.sections.length > 0 || links.length > 0;

                    return (
                      <Popover
                        key={category.name}
                        className={classNames("flex shrink-0", links.length > 0 ? "relative" : "")}
                      >
                        {({ open, close }) => {
                          const isSelected = isCurrentPath;

                          return (
                            <>
                              <div className="relative flex">
                                <Popover.Button
                                  className={classNames(
                                    isSelected
                                      ? "text-secondary-pink"
                                      : "text-gray-700 hover:text-gray-800",
                                    "relative z-10 flex items-center justify-center whitespace-nowrap text-sm font-medium transition-colors duration-200 ease-out",
                                  )}
                                >
                                  {hasMenu ? (
                                    <>
                                      <span
                                        className={classNames(
                                          "relative pb-0.25 flex items-center after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 after:ease-in-out",
                                          isSelected
                                            ? "after:scale-x-100"
                                            : "hover:after:scale-x-100",
                                        )}
                                      >
                                        {category.name}
                                      </span>
                                      <ChevronDownIcon
                                        className={classNames(
                                          open
                                            ? "transform rotate-180 text-secondary-pink"
                                            : "text-gray-400",
                                          "ml-1 xl:ml-1.5 mt-1 h-4 w-4 transition-transform duration-200",
                                        )}
                                        aria-hidden="true"
                                      />
                                    </>
                                  ) : (
                                    <Link
                                      href={category.href}
                                      className={classNames(
                                        "relative flex flex-shrink-0 items-center pb-0.25 after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-left after:scale-x-0 after:bg-current after:transition-transform after:duration-300 after:ease-in-out",
                                        isSelected
                                          ? "after:scale-x-100"
                                          : "hover:after:scale-x-100",
                                      )}
                                    >
                                      {category.name}
                                    </Link>
                                  )}
                                </Popover.Button>
                              </div>

                              {links.length > 0 && (
                                <Transition
                                  as={Fragment}
                                  enter="transition ease-out duration-150"
                                  enterFrom="opacity-0 translate-y-1"
                                  enterTo="opacity-100 translate-y-0"
                                  leave="transition ease-in duration-100"
                                  leaveFrom="opacity-100"
                                  leaveTo="opacity-0"
                                >
                                  <Popover.Panel className="absolute left-0 top-full z-20 w-44 rounded-md bg-white py-1 shadow-lg ring-1 ring-black/5">
                                    {links.map((link) => (
                                      <Link
                                        key={link.href}
                                        href={link.href}
                                        onClick={() => close()}
                                        aria-current={pathname === link.href ? "page" : undefined}
                                        className={classNames(
                                          pathname === link.href
                                            ? "text-secondary-pink"
                                            : "text-gray-700 hover:bg-gray-50 hover:text-gray-900",
                                          "block px-4 py-2 text-sm",
                                        )}
                                      >
                                        {link.name}
                                      </Link>
                                    ))}
                                  </Popover.Panel>
                                </Transition>
                              )}

                              {category.sections.length > 0 && (
                                <Transition
                                  as={Fragment}
                                  enter="transition ease-out duration-200"
                                  enterFrom="opacity-0"
                                  enterTo="opacity-100"
                                  leave="transition ease-in duration-150"
                                  leaveFrom="opacity-100"
                                  leaveTo="opacity-0"
                                >
                                  <Popover.Panel className="absolute inset-x-0 top-full z-20">
                                    <div
                                      className="absolute inset-0 top-1/2 bg-white shadow"
                                      aria-hidden="true"
                                    />
                                    <div className="relative bg-white">
                                      <div className="mx-auto max-w-7xl px-8">
                                        <div className="grid grid-cols-2 gap-x-8 gap-y-10 py-16">
                                          {category.featured.length > 0 && (
                                            <div className="grid grid-cols-2 grid-rows-1 gap-8 text-sm">
                                              {category.featured.map(
                                                (item, itemIdx) => (
                                                  <div
                                                    key={item.name}
                                                    className={classNames(
                                                      itemIdx === 0
                                                        ? "aspect-w-2 col-span-2"
                                                        : "",
                                                      "group aspect-w-1 aspect-h-1 relative overflow-hidden rounded-md bg-gray-100",
                                                    )}
                                                  >
                                                    <img
                                                      src={item.imageSrc}
                                                      alt={item.imageAlt}
                                                      className="object-cover object-center group-hover:opacity-75"
                                                    />
                                                    <div className="flex flex-col justify-end">
                                                      <div className="bg-white bg-opacity-60 p-4 text-sm">
                                                        <a
                                                          href={item.href}
                                                          className="font-medium text-gray-900"
                                                        >
                                                          <span
                                                            className="absolute inset-0"
                                                            aria-hidden="true"
                                                          />
                                                          {item.name}
                                                        </a>
                                                        <p
                                                          aria-hidden="true"
                                                          className="mt-0.5 text-gray-700 sm:mt-1"
                                                        >
                                                          Shop now
                                                        </p>
                                                      </div>
                                                    </div>
                                                  </div>
                                                ),
                                              )}
                                            </div>
                                          )}

                                          {category.sections.length > 0 && (
                                            <div className="grid grid-cols-3 gap-x-8 gap-y-10 text-sm text-gray-500">
                                              {category.sections.map(
                                                (column, columnIdx) => (
                                                  <div
                                                    key={columnIdx}
                                                    className="space-y-10"
                                                  >
                                                    {column.map((section) => (
                                                      <div key={section.name}>
                                                        <p
                                                          id={`${category.id}-${section.id}-heading`}
                                                          className="font-medium text-gray-900"
                                                        >
                                                          {section.name}
                                                        </p>
                                                        <ul
                                                          role="list"
                                                          aria-labelledby={`${category.id}-${section.id}-heading`}
                                                          className="mt-4 space-y-4"
                                                        >
                                                          {section.items.map(
                                                            (item) => (
                                                              <li
                                                                key={item.name}
                                                                className="flex"
                                                              >
                                                                <a
                                                                  href={`${category.href}?filter=${item.href}`}
                                                                  className="hover:text-gray-800"
                                                                >
                                                                  {item.name}
                                                                </a>
                                                              </li>
                                                            ),
                                                          )}
                                                        </ul>
                                                      </div>
                                                    ))}
                                                  </div>
                                                ),
                                              )}
                                            </div>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  </Popover.Panel>
                                </Transition>
                              )}
                            </>
                          );
                        }}
                      </Popover>
                    );
                  })}
              </div>
            </Popover.Group>
            <Link
              href="/"
              className="flex flex-shrink-0 items-center lg:hidden"
            >
              <img
                className="h-4 w-auto"
                src={DFLLogo.src}
                alt="Dress for Less"
              />
            </Link>

            <div className="flex flex-1 items-center justify-end">
              {/* Search */}
              <div
                ref={searchContainerRef}
                className="ml-6 hidden lg:block relative"
              >
                <div className="flex items-center">
                  <div
                    className={classNames(
                      "overflow-hidden transition-all duration-300 ease-in-out",
                      isSearchOpen ? "w-32 xl:w-56 opacity-100" : "w-0 opacity-0",
                    )}
                  >
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      onKeyDown={(e) => e.key === "Escape" && closeSearch()}
                      placeholder="Search dresses..."
                      className="w-full border-b border-gray-300 py-1 px-2 text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-gray-500"
                    />
                  </div>
                  <Button
                    type="button"
                    variant="ghost"
                    className="p-2 text-gray-400 hover:text-gray-500"
                    onClick={() =>
                      isSearchOpen ? closeSearch() : setIsSearchOpen(true)
                    }
                  >
                    <span className="sr-only">Search</span>
                    <MagnifyingGlassIcon
                      className="h-6 w-6"
                      aria-hidden="true"
                    />
                  </Button>
                </div>

                {isSearchOpen && searchQuery.trim().length > 0 && (
                  <div className="absolute right-0 top-full z-20 w-96">
                    <div
                      className="absolute inset-0 top-1/2 bg-white shadow"
                      aria-hidden="true"
                    />
                    <div className="relative bg-white shadow-lg border-t border-gray-100">
                      <SearchResultsList
                        results={searchResults}
                        onSelect={closeSearch}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Cart */}

              <div className="ml-4 flow-root lg:ml-6">
                <Link href="/cart" className="group -m-2 flex items-center p-2">
                  <ShoppingCartIcon
                    className="h-6 w-6 flex-shrink-0 text-gray-400 group-hover:text-gray-500"
                    aria-hidden="true"
                  />
                  {cartCount > 0 && (
                    <span className="ml-1 text-sm font-medium text-gray-700 group-hover:text-gray-800">
                      {cartCount}
                    </span>
                  )}
                  <span className="sr-only">items in cart, view bag</span>
                </Link>
              </div>

              {!session ? (
                <Link
                  href={"/login"}
                  className="p-2 text-gray-400 hover:text-gray-500 lg:ml-4"
                >
                  <span className="sr-only">Account</span>
                  <UserIcon className="h-6 w-6" aria-hidden="true" />
                </Link>
              ) : (
                <Menu as="div" className="relative ml-3">
                  <div>
                    <MenuButton className="relative flex rounded-full bg-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-white focus:ring-offset-2 focus:ring-offset-gray-800">
                      <span className="absolute -inset-1.5" />
                      <span className="sr-only">Open user menu</span>
                      <img
                        alt="Profile image"
                        src={getUserProfileImage()}
                        className="h-8 w-8 rounded-full border-2 border-secondary-pink"
                        referrerPolicy="no-referrer"
                      />
                    </MenuButton>
                  </div>
                  <MenuItems
                    transition
                    className="absolute right-0 z-10 mt-2 w-48 origin-top-right rounded-md bg-white py-1 shadow-lg ring-1 ring-black ring-opacity-5 transition focus:outline-none data-[closed]:scale-95 data-[closed]:transform data-[closed]:opacity-0 data-[enter]:duration-200 data-[leave]:duration-75 data-[enter]:ease-out data-[leave]:ease-in"
                  >
                    {userInfo?.role == "admin" && (
                      <MenuItem>
                        <a
                          href={
                            pathname?.includes("/admin")
                              ? "javascript:void(0)"
                              : "/admin"
                          }
                          className="block px-4 py-2 text-sm text-gray-700"
                        >
                          Admin
                        </a>
                      </MenuItem>
                    )}
                    <MenuItem>
                      <a
                        href={
                          pathname?.includes("/account")
                            ? "javascript:void(0)"
                            : "/account"
                        }
                        className="block px-4 py-2 text-sm text-gray-700"
                      >
                        Account
                      </a>
                    </MenuItem>
                    {userInfo && (
                      <MenuItem>
                        <a
                          href={
                            pathname?.includes("order")
                              ? "javascript:void(0)"
                              : "/order-history"
                          }
                          className="block px-4 py-2 text-sm text-gray-700"
                        >
                          Order History
                        </a>
                      </MenuItem>
                    )}
                    <MenuItem>
                      <a
                        onClick={() => signOut()}
                        className="block px-4 py-2 text-sm text-gray-700 cursor-pointer"
                      >
                        Sign out
                      </a>
                    </MenuItem>
                  </MenuItems>
                </Menu>
              )}
            </div>
          </div>
        </div>
      </nav>
    </header>
  );
};

export default NavigationBar;
