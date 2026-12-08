import { ReactNode } from "react";

export default function MessagesLayout({ children }: { children: ReactNode }) {
  return (
    <div className="@container -m-6 lg:-m-10 flex h-screen shrink-0 flex-col overflow-hidden bg-white">
      {children}
    </div>
  );
}
