import React from "react";

// Shared by the rental and sale terms, so the two pages read alike.
export const Section = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <div className="mb-8">
    <h2 className="text-2xl font-semibold mb-3 border-b pb-2">{title}</h2>
    <div className="space-y-3 text-sm leading-relaxed text-gray-700">
      {children}
    </div>
  </div>
);

export const SubSection = ({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) => (
  <div>
    <h3 className="font-semibold text-base mt-4">{title}</h3>
    <div className="mt-1 space-y-2">{children}</div>
  </div>
);

export const List = ({ items }: { items: React.ReactNode[] }) => (
  <ul className="list-disc ml-5 space-y-1">
    {items.map((item, idx) => (
      <li key={idx}>{item}</li>
    ))}
  </ul>
);
