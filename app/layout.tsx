import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SDL Order Desk · Quản lý đơn hàng",
  description: "Web demo UAT cho danh mục, đơn bán, hóa đơn và kho hàng của SDL.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="vi"><body>{children}</body></html>;
}
