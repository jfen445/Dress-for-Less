import React from "react";
import Tabs from "@/components/Tabs";
import AdminUsers from "@/components/Admin/Users";
import AdminBookings from "@/components/Admin/Bookings";
import AdminDresses from "@/components/Admin/Dresses";
import AdminBlockOuts from "@/components/Admin/BlockOuts";
import AdminTryOns from "@/components/Admin/TryOns";
import AdminCoupons from "@/components/Admin/Coupons";
import AdminSales from "@/components/Admin/Sales";
import { useUserContext } from "@/context/UserContext";
import ErrorPage from "@/components/ErrorPage";
import AdminBookingContextProvider from "@/context/AdminBookingContext";
import { AdminTabs } from "../../common/enums/AdminTabs";
import {
  DELIVERY_TAB_TYPES,
  PICKUP_TAB_TYPES,
} from "../../common/enums/DeliveryType";
import { useSession } from "next-auth/react";
import Spinner from "@/components/Spinner";
import Seo from "@/components/Seo";
import BackToTop from "@/components/BackToTop";

const AdminPage = () => {
  const { userInfo } = useUserContext();
  const { status } = useSession();
  const [selectedTab, setSelectedTab] = React.useState<String>(
    AdminTabs.DeliveryBookings
  );

  if (status === "loading" || (status === "authenticated" && !userInfo)) {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <Seo
          title="Admin | Dress for Less"
          description="Dress for Less admin dashboard."
          path="/admin"
          noindex
        />
        <Spinner />
      </div>
    );
  }

  return (
    <>
      <Seo
        title="Admin | Dress for Less"
        description="Dress for Less admin dashboard."
        path="/admin"
        noindex
      />
      {userInfo?.role == "admin" ? (
        <div className="bg-white">
          <div className="min-h-full">
            <div className="bg-rose-200 pb-32">
              <header className="py-10">
                <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
                  <h1 className="text-3xl font-bold tracking-tight text-white">
                    Dashboard
                  </h1>
                </div>
              </header>
            </div>

            <main className="-mt-32">
              <div className="mx-auto max-w-7xl px-4 pb-12 sm:px-6 lg:px-8">
                <div className="rounded-lg bg-white px-5 py-6 shadow sm:px-6">
                  {/* Your content */}
                  <Tabs
                    selected={selectedTab}
                    setSelectedTab={setSelectedTab}
                  />
                  <AdminBookingContextProvider>
                    {selectedTab == AdminTabs.DeliveryBookings && (
                      <AdminBookings
                        deliveryType={DELIVERY_TAB_TYPES}
                        otherTab={{
                          label: "Pickup",
                          deliveryType: PICKUP_TAB_TYPES,
                          show: () => setSelectedTab(AdminTabs.PickupBookings),
                        }}
                      />
                    )}
                    {selectedTab == AdminTabs.PickupBookings && (
                      <AdminBookings
                        deliveryType={PICKUP_TAB_TYPES}
                        otherTab={{
                          label: "Delivery",
                          deliveryType: DELIVERY_TAB_TYPES,
                          show: () => setSelectedTab(AdminTabs.DeliveryBookings),
                        }}
                      />
                    )}
                    {selectedTab == AdminTabs.Sales && <AdminSales />}
                    {selectedTab == AdminTabs.Users && <AdminUsers />}
                    {selectedTab == AdminTabs.Dresses && <AdminDresses />}
                    {selectedTab == AdminTabs.BlockOuts && <AdminBlockOuts />}
                    {selectedTab == AdminTabs.TryOns && <AdminTryOns />}
                    {selectedTab == AdminTabs.Coupons && <AdminCoupons />}
                  </AdminBookingContextProvider>
                </div>
              </div>
            </main>
          </div>
          <BackToTop />
        </div>
      ) : (
        <ErrorPage />
      )}
    </>
  );
};

export default AdminPage;
