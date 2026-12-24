import { defineArrayMember, defineField } from "sanity";

const dresssize = {
  name: "dresssize",
  title: "Dress Size",
  type: "document",
  fields: [
    {
      name: "XS",
      title: "XS",
      type: "number",
    },
    {
      name: "S",
      title: "S",
      type: "number",
    },
  ],
};

const dress = {
  name: "dress",
  title: "Dress",
  type: "document",
  fields: [
    defineField({
      name: "name",
      title: "Name",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "description",
      title: "Description",
      type: "string",
      description: "Give a description for the dress",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "listingType",
      title: "Listing",
      type: "string",
      description: "Whether customers can rent this dress, buy it, or both",
      initialValue: "rent",
      options: {
        list: [
          { title: "Rent", value: "rent" },
          { title: "Rent & Sell", value: "rentSell" },
          { title: "Sell only", value: "sell" },
        ],
        layout: "radio",
        direction: "horizontal",
      },
    }),
    defineField({
      name: "price",
      title: "Price",
      type: "number",
      description: "Rental price for the dress",
      hidden: ({ document }) => document?.listingType === "sell",
      validation: (rule) =>
        rule.custom((value, context) =>
          context.document?.listingType === "sell" || typeof value === "number"
            ? true
            : "Required unless the dress is Sell only",
        ),
    }),
    defineField({
      name: "salePrice",
      title: "Sale price",
      type: "number",
      description: "Price to buy one copy outright, any size",
      hidden: ({ document }) =>
        document?.listingType !== "rentSell" &&
        document?.listingType !== "sell",
      validation: (rule) =>
        rule.custom((value, context) => {
          const listing = context.document?.listingType;
          if (listing !== "rentSell" && listing !== "sell") return true;
          return typeof value === "number" && value > 0
            ? true
            : "Required when the dress is for sale";
        }),
    }),
    defineField({
      name: "saleQuantity",
      title: "For sale",
      type: "object",
      description:
        "Total of each size you're willing to sell, including any already sold. Blank or 0 means that size isn't for sale. The site subtracts sales itself; this number doesn't change.",
      hidden: ({ document }) =>
        document?.listingType !== "rentSell" &&
        document?.listingType !== "sell",
      options: { columns: 5 },
      fields: (["xs", "s", "m", "l", "xl"] as const).map((key) => ({
        name: key,
        title: key.toUpperCase(),
        type: "number",
        validation: (rule: any) =>
          rule
            .integer()
            .min(0)
            .custom((value: unknown, context: any) => {
              // Hidden once the dress is back to Rent: an error there would
              // block publishing on a field the editor can't see.
              const listing = context.document?.listingType;
              if (listing !== "rentSell" && listing !== "sell") return true;
              const owned = Number(context.document?.[key] ?? 0);
              return typeof value === "number" && value > owned
                ? `Only ${owned} owned`
                : true;
            }),
      })),
      validation: (rule) =>
        rule.custom((value: Record<string, unknown> | undefined, context) => {
          const listing = context.document?.listingType;
          if (listing !== "rentSell" && listing !== "sell") return true;
          return Object.values(value ?? {}).some(
            (count) => typeof count === "number" && count > 0,
          )
            ? true
            : "Set at least one size for sale";
        }),
    }),
    defineField({
      name: "rrp",
      title: "RRP",
      type: "number",
      description: "Retail price for the dress (optional; hidden on the site when blank)",
      validation: (rule) => rule.positive(),
    }),
    defineField({
      name: "brand",
      title: "Brand",
      type: "string",
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "images",
      title: "Images",
      type: "array",
      of: [{ type: "image" }],
      options: {
        layout: "grid",
      },
      validation: (rule) => rule.required().min(1),
    }),
    {
      name: "xs",
      title: "XS",
      type: "number",
      description: "Quantity of XS sized dresses",
      defaultValue: 0,
    },
    {
      name: "s",
      title: "S",
      type: "number",
      description: "Quantity of S sized dresses",
      defaultValue: 0,
    },
    {
      name: "m",
      title: "M",
      type: "number",
      description: "Quantity of M sized dresses",
      defaultValue: 0,
    },
    {
      name: "l",
      title: "L",
      type: "number",
      description: "Quantity of L sized dresses",
      defaultValue: 0,
    },
    {
      name: "xl",
      title: "XL",
      type: "number",
      description: "Quantity of XL sized dresses",
      defaultValue: 0,
    },
    {
      name: "recommendedSize",
      title: "Recommended Size",
      type: "array",
      of: [
        {
          type: "string",
        },
      ],
      options: {
        list: [
          { title: "XL", value: "XL" },
          { title: "L", value: "L" },
          { title: "M", value: "M" },
          { title: "S", value: "S" },
          { title: "XS", value: "XS" },
        ],
        layout: "grid",
      },
    },
    defineField({
      name: "length",
      title: "Length",
      type: "string",
      initialValue: "",
      options: {
        list: [
          { title: "Maxi", value: "Maxi" },
          { title: "Mini", value: "Mini" },
          { title: "Midi", value: "Midi" },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "stretch",
      title: "Stretch",
      type: "string",
      initialValue: "",
      options: {
        list: [
          { title: "1", value: "1" },
          { title: "2", value: "2" },
          { title: "3", value: "3" },
        ],
      },
      validation: (rule) => rule.required(),
    }),
    {
      name: "condition",
      title: "Condition",
      type: "string",
    },
    {
      name: "notes",
      title: "Notes",
      type: "string",
    },
    defineField({
      name: "tags",
      type: "array",
      title: "Tags for item",
      of: [
        {
          type: "string",
        },
      ],
      options: {
        list: [
          { title: "Birthday", value: "birthday" },
          { title: "Wedding Guest", value: "wedding_guest" },
          { title: "Cocktail", value: "cocktail" },
          { title: "Day Events", value: "day_events" },
          { title: "Ball", value: "ball" },
          { title: "Graduation", value: "graduation" },
          { title: "Black Tie", value: "black_tie" },
          { title: "Festival", value: "festival" },
          { title: "Black", value: "black" },
          { title: "White", value: "white" },
          { title: "Red", value: "red" },
          { title: "Orange", value: "orange" },
          { title: "Yellow", value: "yellow" },
          { title: "Green", value: "green" },
          { title: "Blue", value: "blue" },
          { title: "Purple", value: "purple" },
          { title: "Pink", value: "pink" },
          { title: "Grey", value: "grey" },
          { title: "Brown", value: "brown" },
          { title: "Multicolour", value: "multicolour" },
          { title: "Mini", value: "mini" },
          { title: "Midi", value: "midi" },
          { title: "Maxi", value: "maxi" },
          { title: "Sets", value: "sets" },
          { title: "Off-the-Shoulder", value: "off_the_shoulder" },
          { title: "Sleeveless", value: "sleeveless" },
          { title: "Short sleeve", value: "short_sleeve" },
          { title: "Long sleeve", value: "long_sleeve" },
          { title: "Trending Now", value: "trending_now" },
          { title: "New Arrivals", value: "new_arrivals" },
          { title: "Customer Faves", value: "customer_faves" },
          { title: "Holiday", value: "holiday" },
          { title: "Race Day", value: "race_day" },
          { title: "Strapless", value: "strapless" },
        ],
        layout: "grid",
      },
      validation: (rule) => rule.required().min(1),
    }),
  ],
};

export default dress;
