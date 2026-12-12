import React from "react";
import ListSection from "../ui/ListSection";

type Props = {
  title?: string;
  footer?: string;
  children: React.ReactNode;
};

/** A grouped settings section — wrapper over `ListSection`. */
export default function SettingsGroup({ title, footer, children }: Props) {
  return (
    <ListSection title={title} footer={footer}>
      {children}
    </ListSection>
  );
}
