import { defineField } from "sanity";

// The announcement modal on the home page. Only the most recently edited
// document is used, so keep one and toggle it rather than creating new ones.
const homePopup = {
  name: "homePopup",
  title: "Home Page Popup",
  type: "document",
  fields: [
    defineField({
      name: "enabled",
      title: "Show popup",
      type: "boolean",
      initialValue: false,
    }),
    defineField({
      name: "heading",
      title: "Heading",
      type: "string",
      description: 'Large heading, e.g. "Holiday Season".',
      validation: (rule) => rule.required(),
    }),
    defineField({
      name: "title",
      title: "Title",
      type: "string",
      description: "Shown in the secondary colour below the divider.",
    }),
    defineField({
      name: "description",
      title: "Description",
      type: "text",
      rows: 5,
      description: "Each line is shown as its own centred line.",
    }),
    defineField({
      name: "buttonText",
      title: "Button text",
      type: "string",
      description: "Leave blank to hide the button.",
    }),
    defineField({
      name: "buttonLink",
      title: "Button link",
      type: "string",
      description:
        'Where the button goes, e.g. "/faq" or a full URL. Leave blank to have the button just close the popup.',
    }),
  ],
  preview: {
    select: { title: "heading", enabled: "enabled" },
    prepare: ({ title, enabled }: { title?: string; enabled?: boolean }) => ({
      title: title || "Home page popup",
      subtitle: enabled ? "Showing" : "Hidden",
    }),
  },
};

export default homePopup;
