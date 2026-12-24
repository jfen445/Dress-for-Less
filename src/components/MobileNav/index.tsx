"use client";

import { useNavigationContext } from "@/context/NavigationContext";
import { useUserContext } from "@/context/UserContext";
import { useGlobalContext } from "@/context/GlobalContext";
import { useDressSearch } from "@/hooks/useDressSearch";
import SearchResultsList from "@/components/Search/SearchResultsList";
import { Dialog, Tab, Transition } from "@headlessui/react";
import { XMarkIcon, MagnifyingGlassIcon } from "@heroicons/react/16/solid";
import { Fragment } from "react";
import { signOut, useSession } from "next-auth/react";
import Button from "@/components/Button";

const navigation = {
  categories: [
    {
      id: "women",
      name: "Dress for Less",
      featured: [
        {
          name: "New Arrivals",
          href: "#",
          imageSrc:
            "https://tailwindui.com/img/ecommerce-images/mega-menu-category-01.jpg",
          imageAlt:
            "Models sitting back to back, wearing Basic Tee in black and bone.",
        },
        {
          name: "Basic Tees",
          href: "#",
          imageSrc:
            "https://tailwindui.com/img/ecommerce-images/mega-menu-category-02.jpg",
          imageAlt:
            "Close up of Basic Tee fall bundle with off-white, ochre, olive, and black tees.",
        },
      ],
      sections: [
        {
          id: "dresses",
          name: "Dresses",
          items: [
            {
              name: "Our favourites",
              href: "/dresses?filter=customer_faves&filter=trending_now",
            },
          ],
        },
      ],
    },
    {
      id: "filters",
      name: "Filters",
      featured: [],
      sections: [
        {
          id: "trends",
          name: "Our Favourites",
          items: [
            { name: "Trending Now", href: "/dresses?filter=trending_now" },
            { name: "New Arrivals", href: "/dresses?filter=new_arrivals" },
            { name: "Customer Faves", href: "/dresses?filter=customer_faves" },
          ],
        },
        {
          id: "style",
          name: "Styles",
          items: [
            { name: "Mini", href: "/dresses?filter=mini" },
            { name: "Midi", href: "/dresses?filter=midi" },
            { name: "Maxi", href: "/dresses?filter=maxi" },
            { name: "Sets", href: "/dresses?filter=sets" },
            {
              name: "Off-the-Shoulder",
              href: "/dresses?filter=off_the_shoulder",
            },
            { name: "Sleeveless", href: "/dresses?filter=sleeveless" },
            { name: "Long sleeve", href: "/dresses?filter=long_sleeve" },
            { name: "Strapless", href: "/dresses?filter=strapless" },
          ],
        },
        {
          id: "occasion",
          name: "Occasion",
          items: [
            { name: "Birthday", href: "/dresses?filter=birthday" },
            { name: "Wedding Guest", href: "/dresses?filter=wedding_guest" },
            { name: "Cocktail", href: "/dresses?filter=cocktail" },
            { name: "Day Events", href: "/dresses?filter=day_events" },
            { name: "Ball", href: "/dresses?filter=ball" },
            { name: "Graduation", href: "/dresses?filter=graduation" },
            { name: "Black Tie", href: "/dresses?filter=black_tie" },
            { name: "Festival", href: "/dresses?filter=festival" },
            { name: "Holiday", href: "/dresses?filter=holiday" },
            { name: "Race Day", href: "/dresses?filter=race_day" },
          ],
        },
        {
          id: "color",
          name: "Color",
          items: [
            { name: "Black", href: "/dresses?filter=black" },
            { name: "White", href: "/dresses?filter=white" },
            { name: "Red", href: "/dresses?filter=red" },
            { name: "Orange", href: "/dresses?filter=orange" },
            { name: "Yellow", href: "/dresses?filter=yellow" },
            { name: "Green", href: "/dresses?filter=green" },
            { name: "Blue", href: "/dresses?filter=blue" },
            { name: "Purple", href: "/dresses?filter=purple" },
            { name: "Pink", href: "/dresses?filter=pink" },
            { name: "Grey", href: "/dresses?filter=grey" },
            { name: "Brown", href: "/dresses?filter=brown" },
            { name: "Multicolour", href: "/dresses?filter=multicolour" },
          ],
        },
      ],
    },
  ],
  pages: [
    { name: "Buy to keep", href: "/sale" },
    { name: "Book a try on", href: "/try-on" },
    { name: "FAQ", href: "/faq" },
    { name: "Rental T&Cs", href: "/policies" },
    { name: "Sale T&Cs", href: "/policies/sale" },
    { name: "About", href: "/about" },
    { name: "Holiday", href: "/holiday" },
  ],
};

function classNames(...classes: string[]) {
  return classes.filter(Boolean).join(" ");
}

const MobileNav = () => {
  const { mobileNavOpen, setMobileNavOpen } = useNavigationContext();
  const { holidayEnabled } = useGlobalContext();
  const { userInfo } = useUserContext();
  const { data: session } = useSession();
  const { searchQuery, setSearchQuery, searchResults } = useDressSearch();

  return (
    <Transition.Root show={mobileNavOpen} as={Fragment}>
      <Dialog
        as="div"
        className="relative z-40 lg:hidden"
        onClose={setMobileNavOpen}
      >
        <Transition.Child
          as={Fragment}
          enter="transition-opacity ease-linear duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="transition-opacity ease-linear duration-300"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div className="fixed inset-0 bg-black bg-opacity-25" />
        </Transition.Child>

        <div className="fixed inset-0 z-40 flex">
          <Transition.Child
            as={Fragment}
            enter="transition ease-in-out duration-300 transform"
            enterFrom="-translate-x-full"
            enterTo="translate-x-0"
            leave="transition ease-in-out duration-300 transform"
            leaveFrom="translate-x-0"
            leaveTo="-translate-x-full"
          >
            <Dialog.Panel className="relative flex w-full max-w-xs flex-col overflow-y-auto bg-white pb-12 shadow-xl">
              <div className="flex px-4 pb-2 pt-5">
                <Button
                  type="button"
                  variant="ghost"
                  className="relative -m-2 inline-flex items-center justify-center rounded-md p-2 text-gray-400"
                  onClick={() => setMobileNavOpen(false)}
                >
                  <span className="absolute -inset-0.5" />
                  <span className="sr-only">Close menu</span>
                  <XMarkIcon className="h-6 w-6" aria-hidden="true" />
                </Button>
              </div>

              {/* Search */}
              <div className="px-4 pt-4 pb-2">
                <div className="flex items-center border-b border-gray-300 focus-within:border-gray-500">
                  <MagnifyingGlassIcon
                    className="h-5 w-5 flex-shrink-0 text-gray-400"
                    aria-hidden="true"
                  />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search dresses..."
                    className="flex-1 py-2 pl-2 text-sm text-gray-700 placeholder-gray-400 focus:outline-none"
                  />
                  {searchQuery && (
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => setSearchQuery("")}
                      className="p-1 text-gray-400 hover:text-gray-600"
                    >
                      <XMarkIcon className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              </div>

              {/* Links */}
              {searchQuery.trim() ? (
                <div className="mt-2">
                  <SearchResultsList
                    results={searchResults}
                    onSelect={() => {
                      setSearchQuery("");
                      setMobileNavOpen(false);
                    }}
                  />
                </div>
              ) : (
                <Tab.Group as="div" className="mt-2">
                  <div className="border-b border-gray-200">
                    <Tab.List className="-mb-px flex space-x-8 px-4">
                      {navigation.categories.map((category) => (
                        <Tab
                          key={category.name}
                          className={({ selected }) =>
                            classNames(
                              selected
                                ? "border-secondary-pink text-secondary-pink"
                                : "border-transparent text-gray-900",
                              "flex-1 whitespace-nowrap border-b-2 px-1 py-4 text-base font-medium",
                            )
                          }
                        >
                          {category.name}
                        </Tab>
                      ))}
                    </Tab.List>
                  </div>
                  <Tab.Panels as={Fragment}>
                    {navigation.categories.map((category) => (
                      <Tab.Panel
                        key={category.name}
                        className="space-y-10 px-4 pb-8 pt-10"
                      >
                        {category.sections.map((section) => (
                          <div key={section.name}>
                            <a
                              href={"/dresses"}
                              id={`${category.id}-${section.id}-heading-mobile`}
                              className="font-medium text-gray-900"
                            >
                              {section.name}
                            </a>
                            <ul
                              role="list"
                              aria-labelledby={`${category.id}-${section.id}-heading-mobile`}
                              className="mt-6 flex flex-col space-y-6"
                            >
                              {section.items.map((item) => (
                                <li key={item.name} className="flow-root">
                                  <a
                                    href={item.href}
                                    className="-m-2 block p-2 text-gray-500"
                                  >
                                    {item.name}
                                  </a>
                                </li>
                              ))}
                            </ul>
                          </div>
                        ))}
                      </Tab.Panel>
                    ))}
                  </Tab.Panels>
                </Tab.Group>
              )}

              <div className="space-y-6 border-t border-gray-200 px-4 py-6">
                {navigation.pages
                  .filter((page) => holidayEnabled || page.href !== "/holiday")
                  .map((page) => (
                    <div key={page.name} className="flow-root">
                      <a
                        href={page.href}
                        className="-m-2 block p-2 font-medium text-gray-900"
                      >
                        {page.name}
                      </a>
                    </div>
                  ))}
              </div>

              <div className="space-y-6 border-t border-gray-200 px-4 py-6">
                {!session ? (
                  <div className="flow-root">
                    <a
                      href={"/login"}
                      className="-m-2 block p-2 font-medium text-gray-900"
                    >
                      Sign in
                    </a>
                  </div>
                ) : (
                  <>
                    {userInfo?.role === "admin" && (
                      <div className="flow-root">
                        <a
                          href={"/admin"}
                          className="-m-2 block p-2 font-medium text-gray-900"
                        >
                          Admin
                        </a>
                      </div>
                    )}
                    <div className="flow-root">
                      <a
                        href={"/account"}
                        className="-m-2 block p-2 font-medium text-gray-900"
                      >
                        Account
                      </a>
                    </div>
                    {userInfo && (
                      <div className="flow-root">
                        <a
                          href={"/order-history"}
                          className="-m-2 block p-2 font-medium text-gray-900"
                        >
                          Order History
                        </a>
                      </div>
                    )}
                    <div className="flow-root">
                      <a
                        onClick={() => signOut()}
                        className="-m-2 block cursor-pointer p-2 font-medium text-gray-900"
                      >
                        Sign out
                      </a>
                    </div>
                  </>
                )}
              </div>
            </Dialog.Panel>
          </Transition.Child>
        </div>
      </Dialog>
    </Transition.Root>
  );
};

export default MobileNav;
