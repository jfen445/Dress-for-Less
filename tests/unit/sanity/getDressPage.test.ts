import { beforeEach, describe, expect, it, vi } from "vitest";

// The Sanity client throws on construction without a projectId, and these
// assert what GROQ gets built rather than what Sanity returns, so the client is
// replaced with a spy that records the query text.
const fetchSpy = vi.fn(
  async (_query: string, _params?: Record<string, unknown>) => ({
    items: [],
    total: 0,
  }),
);

vi.mock("../../../sanity/sanity.client", () => ({
  default: { fetch: fetchSpy },
}));

const { getDressPage, getHeroPool, searchDresses, getDressPricing, getDress, getCatalogue } = await import(
  "../../../sanity/sanity.query"
);
const { parseDressQuery } = await import("../../../lib/dresses/dressQuery");
const { OrderKind } = await import("../../../common/enums/OrderKind");

const lastQuery = () => fetchSpy.mock.calls.at(-1)![0];
const lastParams = () => fetchSpy.mock.calls.at(-1)![1];

beforeEach(() => {
  fetchSpy.mockClear();
});

describe("getDressPage", () => {
  it("slices the requested page", async () => {
    await getDressPage(parseDressQuery({ page: "3" }));

    expect(lastQuery()).toContain("[60...90]");
  });

  it("orders by the requested sort", async () => {
    await getDressPage(parseDressQuery({ sort: "price-desc" }));

    expect(lastQuery()).toContain("order(price desc, _id asc)");
  });

  // The slice and the count are two separate array expressions in one fetch. A
  // filter applied to only one of them yields a pager sized for the whole
  // catalogue over a page of filtered results — pages that render empty.
  it("applies the filter to the count as well as the slice", async () => {
    await getDressPage(parseDressQuery({ filter: ["ball"] }));

    const query = lastQuery();
    const filtered = query.match(/count\(tags\[@ in \$categories\]\) > 0/g);

    expect(filtered).toHaveLength(2);
    expect(query).toContain("count(*[");
    expect(lastParams()).toEqual({ categories: ["ball"] });
  });

  it("asks for the listing projection, not description or every image", async () => {
    await getDressPage(parseDressQuery({}));

    const query = lastQuery();
    expect(query).toContain('"images": [images[0].asset->url]');
    expect(query).not.toContain("description");
    expect(query).not.toContain("images[].asset->url");
  });

  // /dresses must not offer a dress that can't be rented, nor /sale one that
  // can't be bought — and the count has to agree with the slice either way.
  it("defaults to rentable dresses only", async () => {
    await getDressPage(parseDressQuery({}));

    const query = lastQuery();
    expect(query.match(/coalesce\(listingType, "rent"\) != "sell"/g)).toHaveLength(2);
    expect(query).not.toContain('listingType in ["rentSell", "sell"]');
  });

  it("asks for sellable dresses only when the kind is sale", async () => {
    await getDressPage(parseDressQuery({}), OrderKind.Sale);

    const query = lastQuery();
    expect(query.match(/listingType in \["rentSell", "sell"\] && salePrice > 0/g)).toHaveLength(2);
    expect(query).not.toContain('!= "sell"');
  });

  // On /sale the price shown is the sale price, so that is what sorts.
  it("sorts /sale by sale price", async () => {
    await getDressPage(parseDressQuery({ sort: "price-asc" }), OrderKind.Sale);

    expect(lastQuery()).toContain("order(salePrice asc, _id asc)");
  });

  it("binds tag filters rather than interpolating them into the query", async () => {
    await getDressPage(parseDressQuery({ filter: ["ball"] }));

    // Tags can never inject, because they never reach the query text at all.
    expect(lastQuery()).not.toContain("ball");
    expect(lastParams()).toEqual({ categories: ["ball"] });
  });
});

describe("getHeroPool", () => {
  it("windows from the offset it is given", async () => {
    await getHeroPool(60, 120);

    expect(lastQuery()).toContain("[120...180]");
  });

  // A moving offset is the entire point: a fixed window shows every visitor
  // the same handful of dresses forever.
  it("orders the window so a given offset is stable", async () => {
    await getHeroPool(10, 0);

    expect(lastQuery()).toContain("order(_createdAt desc, _id asc)");
  });
});

describe("searchDresses", () => {
  it("makes each token a prefix pattern and binds it", async () => {
    await searchDresses("long gown");

    expect(lastParams()).toEqual({ pattern: "long* gown*" });
    expect(lastQuery()).toContain("name match $pattern");
    expect(lastQuery()).toContain("description match $pattern");
  });

  it("does not query at all for an empty term", async () => {
    await expect(searchDresses("   ")).resolves.toEqual([]);

    expect(fetchSpy).not.toHaveBeenCalled();
  });
});

// Every purchase rule reads these two fields. Dropped from a projection, the
// fallbacks read every dress as rent-only and every purchase is refused, while
// the route tests (whose fake always returns them) stay green.
describe("the projections purchases depend on", () => {
  it("prices with the sale fields", async () => {
    await getDressPricing("d1");

    expect(lastQuery()).toContain("salePrice");
    expect(lastQuery()).toContain("listingType");
  });

  it("fetches a whole dress with them", async () => {
    await getDress("d1");

    expect(lastQuery()).toContain("salePrice");
    expect(lastQuery()).toContain("listingType");
  });

  it("lists dresses with them", async () => {
    await getDressPage(parseDressQuery({}), OrderKind.Sale);

    expect(lastQuery()).toContain("salePrice");
    expect(lastQuery()).toContain("listingType");
  });

  it("keeps sell-only dresses out of the hero", async () => {
    await getHeroPool(0, 10);

    expect(lastQuery()).toContain('coalesce(listingType, "rent") != "sell"');
  });
});

// The quantity is the cap on how many of each size are sold. If a projection
// drops it, every dress reads as having nothing for sale.
describe("the sale quantity in queries", () => {
  it("is fetched for pricing and for the whole dress", async () => {
    await getDressPricing("d1");
    expect(lastQuery()).toContain("saleQuantity");

    await getDress("d1");
    expect(lastQuery()).toContain("saleQuantity");
  });

  it("keeps a dress with nothing for sale off /sale", async () => {
    await getDressPage(parseDressQuery({}), OrderKind.Sale);

    // Every size, or a dress selling only one of the others vanishes from /sale.
    for (const size of ["xs", "s", "m", "l", "xl"]) {
      expect(lastQuery()).toContain(`saleQuantity.${size} > 0`);
    }
  });

  it("on /sale, filters a size by what is for sale, not what is owned", async () => {
    await getDressPage(parseDressQuery({ filter: ["L"] }), OrderKind.Sale);

    expect(lastQuery()).toContain("(saleQuantity.l > 0)");
    expect(lastQuery()).not.toContain("l >= 1");
  });

  // The admin Sales tab reads the quantity off the catalogue (the sold banner
  // and the record-sale note); dropped from the listing projection, both break.
  it("is fetched with the admin catalogue", async () => {
    await getCatalogue();

    expect(lastQuery()).toMatch(/]{[^}]*saleQuantity/);
  });
});
