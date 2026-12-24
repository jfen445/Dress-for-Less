import React from "react";

import {
  AcademicCapIcon,
  UsersIcon,
  TruckIcon,
  NoSymbolIcon,
  CalendarIcon,
  TicketIcon,
  ShoppingBagIcon,
} from "@heroicons/react/20/solid";
import { AdminTabs } from "../../../common/enums/AdminTabs";

const initialTabList = [
  {
    name: AdminTabs.DeliveryBookings,
    href: "#",
    icon: TruckIcon,
    current: true,
  },
  {
    name: AdminTabs.PickupBookings,
    href: "#",
    icon: TruckIcon,
    current: false,
  },
  { name: AdminTabs.Sales, href: "#", icon: ShoppingBagIcon, current: false },
  { name: AdminTabs.Users, href: "#", icon: UsersIcon, current: false },
  { name: AdminTabs.Dresses, href: "#", icon: AcademicCapIcon, current: false },
  { name: AdminTabs.BlockOuts, href: "#", icon: NoSymbolIcon, current: false },
  { name: AdminTabs.TryOns, href: "#", icon: CalendarIcon, current: false },
  { name: AdminTabs.Coupons, href: "#", icon: TicketIcon, current: false },
];

function classNames(...classes: string[]) {
  return classes.filter(Boolean).join(" ");
}

interface ITabs {
  selected: String;
  setSelectedTab: React.Dispatch<React.SetStateAction<String>>;
}

const Tabs = ({ selected, setSelectedTab }: ITabs) => {
  const [tabList, setTabList] = React.useState(initialTabList);
  return (
    <div>
      <div className="sm:hidden">
        <label htmlFor="tabs" className="sr-only">
          Select a tab
        </label>
        <select
          id="tabs"
          name="tabs"
          value={selected as string}
          onChange={(e) => setSelectedTab(e.target.value)}
          className="block w-full rounded-md border-gray-300 focus:border-indigo-500 focus:ring-indigo-500"
        >
          {tabList.map((tab) => (
            <option key={tab.name} value={tab.name as string}>
              {tab.name}
            </option>
          ))}
        </select>
      </div>
      <div className="hidden sm:block">
        <div className="border-b border-gray-200">
          <nav
            aria-label="Tabs"
            className="-mb-px flex space-x-8 cursor-pointer"
          >
            {tabList.map((tab) => (
              <div
                key={tab.name}
                aria-current={tab.name == selected ? "page" : undefined}
                onClick={() => setSelectedTab(tab.name)}
                className={classNames(
                  tab.name == selected
                    ? "border-secondary-pink text-secondary-pink"
                    : "border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-700",
                  "group inline-flex items-center border-b-2 px-1 py-4 text-sm font-medium"
                )}
              >
                <tab.icon
                  aria-hidden="true"
                  className={classNames(
                    tab.name == selected
                      ? "text-secondary-pink"
                      : "text-gray-400 group-hover:text-gray-500",
                    "-ml-0.5 mr-2 h-5 w-5"
                  )}
                />
                <span>{tab.name}</span>
              </div>
            ))}
          </nav>
        </div>
      </div>
    </div>
  );
};

export default Tabs;
