import * as React from "react";
import { GetStaticProps } from "next";
import DressGrid from "@/components/DressPage/DressGrid";
import Filters from "@/components/DressPage/Filters";
import DressContextProvider, {
  type DressPageResult,
} from "@/context/DressContext";
import Seo from "@/components/Seo";
import { getDressPage } from "../../sanity/sanity.query";
import { parseDressQuery } from "../../lib/dresses/dressQuery";
import { DressType } from "../../common/types";
import { OrderKind } from "../../common/enums/OrderKind";

interface SalePageProps {
  initialPage: DressPageResult;
}

// /dresses with the sale base: same filters, sort, paging and URL rules, over
// the dresses that can be bought (Rent & Sell, or Sell only).
const SalePage = ({ initialPage }: SalePageProps) => (
  <>
    <Seo
      title="Dresses to Buy | Dress for Less"
      description="Buy pre-loved designer dresses to keep. Delivered across New Zealand."
      path="/sale"
    />
    <div className="bg-white">
      <main>
        <DressContextProvider
          initialPage={initialPage}
          kind={OrderKind.Sale}
          pathname="/sale"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6 lg:max-w-7xl lg:px-8">
            <Filters />
            <section aria-labelledby="products-heading" className="my-8">
              <h2 id="products-heading" className="sr-only">
                Products
              </h2>
              <DressGrid />
            </section>
          </div>
        </DressContextProvider>
      </main>
    </div>
  </>
);

export default SalePage;

export const getStaticProps: GetStaticProps<SalePageProps> = async () => {
  const page = await getDressPage(parseDressQuery({}), OrderKind.Sale);

  return {
    props: {
      initialPage: {
        items: (page.items ?? []) as DressType[],
        total: page.total ?? 0,
      },
    },
    revalidate: 1800,
  };
};
