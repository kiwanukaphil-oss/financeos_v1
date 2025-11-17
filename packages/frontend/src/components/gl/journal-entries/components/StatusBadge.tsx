// FILE: packages/frontend/src/components/gl/journal-entries/components/StatusBadge.tsx
// Status badge component for journal entries

import React from "react";
import { getStatusConfig } from "../utils";

interface StatusBadgeProps {
  status: string;
}

export const StatusBadge: React.FC<StatusBadgeProps> = ({ status }) => {
  const config = getStatusConfig(status);

  return (
    <span
      className={`px-2 py-1 rounded-full text-xs font-medium ${config.bg} ${config.text}`}
    >
      {config.label}
    </span>
  );
};
