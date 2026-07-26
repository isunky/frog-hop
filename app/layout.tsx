import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "青蛙跳跳跳｜小呱的荷叶旅行",
  description:
    "一个为小朋友设计的温柔点击游戏：跟着星星点荷叶，帮小青蛙跳回家。",
};

export const viewport: Viewport = {
  themeColor: "#ddf8ef",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
