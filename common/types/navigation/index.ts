export type NavigationItem = {
  name: string;
  href: string;
};

export type NavigationSection = {
  id: string;
  name: string;
  items: NavigationItem[];
};

export type NavigationCategory = {
  id: string;
  name: string;
  href: string;
  featured: {
    name: string;
    href: string;
    imageSrc: string;
    imageAlt: string;
  }[];
  sections: NavigationSection[][];
  // A short dropdown of pages, in place of the full-width sections panel.
  links?: NavigationItem[];
};

export type Navigation = {
  categories: NavigationCategory[];
  pages: NavigationItem[];
};
